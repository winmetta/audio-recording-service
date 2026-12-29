import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { accountId, opts, provider, settings } from "./settings";

const { name, production } = settings;

/** Alarms, email problems and the budget. Subscribers are added by hand. */
export const alerts = new aws.sns.Topic("alerts", { name }, opts);

export const alertsPolicy = new aws.sns.TopicPolicy(
  "alerts",
  {
    arn: alerts.arn,
    policy: pulumi.jsonStringify({
      Version: "2012-10-17",
      Statement: [
        "cloudwatch.amazonaws.com",
        "ses.amazonaws.com",
        "budgets.amazonaws.com",
      ].map((service) => ({
        Effect: "Allow",
        Principal: { Service: service },
        Action: "sns:Publish",
        Resource: alerts.arn,
        Condition: { StringEquals: { "aws:SourceAccount": accountId } },
      })),
    }),
  },
  opts,
);

if (production)
  new aws.budgets.Budget(
    "recording",
    {
      name,
      budgetType: "COST",
      timeUnit: "MONTHLY",
      limitAmount: "10",
      limitUnit: "USD",
      costFilters: [
        { name: "TagKeyValue", values: ["user:component$recording"] },
      ],
      notifications: [
        {
          notificationType: "ACTUAL",
          comparisonOperator: "GREATER_THAN",
          threshold: 80,
          thresholdType: "PERCENTAGE",
          subscriberSnsTopicArns: [alerts.arn],
        },
        {
          notificationType: "FORECASTED",
          comparisonOperator: "GREATER_THAN",
          threshold: 100,
          thresholdType: "PERCENTAGE",
          subscriberSnsTopicArns: [alerts.arn],
        },
      ],
    },
    // AWS Budgets checks that it may publish to the topic.
    { provider, dependsOn: [alertsPolicy] },
  );
