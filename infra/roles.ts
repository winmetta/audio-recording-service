import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { apiFunction } from "./api";
import { distribution } from "./edge";
import { accountId, opts, provider, settings } from "./settings";
import { web } from "./storage";

const config = new pulumi.Config();
// GitHub's immutable OIDC subject, with the numeric IDs of the organization and
// repository (public, not secrets). Read it with:
//   gh api repos/winmetta/audio-recording-service/actions/oidc/customization/sub
const subject =
  config.get("githubSubjectPrefix") ??
  "repo:winmetta@325823115/audio-recording-service@1483368713";
const stateBucket = config.get("stateBucketName") ?? "winmetta-pulumi-state";

/** A role that GitHub Actions assumes with its own token: no stored keys. */
function githubRole(
  key: string,
  roleName: string,
  claim: string,
  statements: unknown[],
) {
  const role = new aws.iam.Role(
    key,
    {
      name: roleName,
      maxSessionDuration: 3600,
      assumeRolePolicy: pulumi.jsonStringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: {
              Federated: pulumi.interpolate`arn:aws:iam::${accountId}:oidc-provider/token.actions.githubusercontent.com`,
            },
            Action: "sts:AssumeRoleWithWebIdentity",
            Condition: {
              StringEquals: {
                "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
                "token.actions.githubusercontent.com:sub": `${subject}:${claim}`,
              },
            },
          },
        ],
      }),
    },
    opts,
  );
  new aws.iam.RolePolicy(
    key,
    {
      role: role.id,
      policy: pulumi.jsonStringify({
        Version: "2012-10-17",
        Statement: statements,
      }),
    },
    opts,
  );
  return role;
}

/** Publishes the web app and the API code, from the `production` environment. */
function deployRole() {
  return githubRole(
    "deploy",
    "winmetta-recording-deploy",
    "environment:production",
    [
      {
        Effect: "Allow",
        Action: "s3:ListBucket",
        Resource: web.bucket.arn,
      },
      {
        Effect: "Allow",
        Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
        Resource: pulumi.interpolate`${web.bucket.arn}/*`,
      },
      {
        Effect: "Allow",
        Action: ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"],
        Resource: distribution.arn,
      },
      {
        Effect: "Allow",
        Action: ["lambda:GetFunction", "lambda:UpdateFunctionCode"],
        Resource: apiFunction.arn,
      },
    ],
  );
}

/** `pulumi preview` on pull requests: reads the state and the lookups only. */
function previewRole() {
  const stateKey = aws.kms.getKeyOutput(
    { keyId: "alias/winmetta-pulumi" },
    { provider },
  );
  return githubRole(
    "preview",
    "winmetta-recording-pulumi-preview",
    "pull_request",
    [
      {
        Effect: "Allow",
        Action: ["s3:ListBucket", "s3:GetBucketLocation"],
        Resource: `arn:aws:s3:::${stateBucket}`,
      },
      {
        // This project's state only, not the website's.
        Effect: "Allow",
        Action: "s3:GetObject",
        Resource: [
          `arn:aws:s3:::${stateBucket}/.pulumi/meta.yaml`,
          `arn:aws:s3:::${stateBucket}/.pulumi/*/audio-recording-service/*`,
        ],
      },
      {
        Effect: "Allow",
        Action: ["kms:Decrypt", "kms:DescribeKey"],
        Resource: stateKey.arn,
      },
      {
        Effect: "Allow",
        Action: [
          "route53:ListHostedZones",
          "route53:ListHostedZonesByName",
          "route53:GetHostedZone",
          "route53:ListTagsForResource",
          "cloudfront:GetCachePolicy",
          "cloudfront:ListCachePolicies",
        ],
        Resource: "*",
      },
    ],
  );
}

// Role names are fixed, so only one stack has them.
export const roles = settings.production
  ? { deploy: deployRole().arn, preview: previewRole().arn }
  : undefined;
