import * as fs from "node:fs";
import * as path from "node:path";
import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { configurationSet, sender } from "./email";
import { alerts } from "./ops";
import { accountId, opts, provider, region, settings } from "./settings";
import { appTable, authTable, recordings } from "./storage";

const { name, domain } = settings;

/** Set by hand, so the value is never in code or Pulumi state. */
export const secretParameter = `/winmetta/recording/${settings.stack}/auth-secret`;

const bundle = path.join(__dirname, "../apps/api/dist/index.mjs");
if (!fs.existsSync(bundle))
  throw new Error("Build the API first: npm run build in apps/api");

const log = new aws.cloudwatch.LogGroup(
  "api",
  { name: `/aws/lambda/${name}-api`, retentionInDays: 30 },
  opts,
);
const role = new aws.iam.Role(
  "api",
  {
    name: `${name}-api`,
    assumeRolePolicy: aws.iam.assumeRolePolicyForPrincipal({
      Service: "lambda.amazonaws.com",
    }),
  },
  opts,
);
const sesArn = pulumi.interpolate`arn:aws:ses:${region}:${accountId}`;
const bucket = recordings.bucket;
const policy = new aws.iam.RolePolicy(
  "api",
  {
    role: role.id,
    policy: pulumi.jsonStringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["logs:CreateLogStream", "logs:PutLogEvents"],
          Resource: pulumi.interpolate`${log.arn}:*`,
        },
        {
          // No Scan: every read is by key.
          Effect: "Allow",
          Action: [
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:DeleteItem",
            "dynamodb:Query",
            "dynamodb:ConditionCheckItem",
          ],
          Resource: [appTable.arn, authTable.arn],
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
          Resource: pulumi.interpolate`${bucket.arn}/*`,
        },
        {
          // So a missing recording reads as "not found", not "denied".
          Effect: "Allow",
          Action: "s3:ListBucket",
          Resource: bucket.arn,
        },
        {
          // In the SES sandbox a verified recipient is checked too, hence
          // every identity, limited to our own sender address.
          Effect: "Allow",
          Action: "ses:SendEmail",
          Resource: [
            pulumi.interpolate`${sesArn}:identity/*`,
            pulumi.interpolate`${sesArn}:configuration-set/${configurationSet.configurationSetName}`,
          ],
          Condition: { StringEquals: { "ses:FromAddress": sender } },
        },
        {
          Effect: "Allow",
          Action: "ssm:GetParameter",
          Resource: pulumi.interpolate`arn:aws:ssm:${region}:${accountId}:parameter${secretParameter}`,
        },
      ],
    }),
  },
  opts,
);

// The first admin's address is personal, so it comes from the shell running
// `pulumi up`, never from a committed file. Leaving it out removes it.
const bootstrapAdmin = process.env.BOOTSTRAP_ADMIN_EMAIL;

export const apiFunction = new aws.lambda.Function(
  "api",
  {
    name: `${name}-api`,
    role: role.arn,
    runtime: "nodejs26.x",
    architectures: ["arm64"],
    handler: "index.handler",
    memorySize: 1024,
    timeout: 20,
    reservedConcurrentExecutions: settings.concurrency,
    code: new pulumi.asset.AssetArchive({
      "index.mjs": new pulumi.asset.FileAsset(bundle),
    }),
    environment: {
      variables: {
        PUBLIC_ORIGIN: `https://${domain}`,
        APP_TABLE: appTable.name,
        AUTH_TABLE: authTable.name,
        RECORDINGS_BUCKET: bucket.bucket,
        AUTH_SECRET_PARAMETER: secretParameter,
        SES_FROM: sender,
        SES_REPLY_TO: settings.replyTo,
        ...(bootstrapAdmin
          ? { BOOTSTRAP_ADMIN_EMAIL: pulumi.secret(bootstrapAdmin) }
          : {}),
      },
    },
  },
  { provider, dependsOn: [policy, log] },
);

/** Only CloudFront may call it: see the permissions in edge.ts. */
export const functionUrl = new aws.lambda.FunctionUrl(
  "api",
  { functionName: apiFunction.name, authorizationType: "AWS_IAM" },
  opts,
);

for (const metricName of ["Errors", "Throttles"])
  new aws.cloudwatch.MetricAlarm(
    `api-${metricName.toLowerCase()}`,
    {
      name: `${name}-api-${metricName.toLowerCase()}`,
      namespace: "AWS/Lambda",
      metricName,
      dimensions: { FunctionName: apiFunction.name },
      statistic: "Sum",
      period: 300,
      evaluationPeriods: 1,
      threshold: 1,
      comparisonOperator: "GreaterThanOrEqualToThreshold",
      treatMissingData: "notBreaching",
      alarmActions: [alerts.arn],
    },
    opts,
  );
