// The recording service in AWS. See README.md. Nothing here is applied by CI.
import * as pulumi from "@pulumi/pulumi";
import { apiFunction, secretParameter } from "./api";
import { sender } from "./email";
import { distribution } from "./edge";
import { alerts } from "./ops";
import { roles } from "./roles";
import { settings } from "./settings";
import { web } from "./storage";

export const url = pulumi.interpolate`https://${settings.domain}/`;
export const webBucket = web.bucket.bucket;
export const distributionId = distribution.id;
export const functionName = apiFunction.name;
export const alertTopicArn = alerts.arn;
export const senderAddress = sender;
export const authSecretParameter = secretParameter;
export const roleArns = roles ?? "only in the production stack";
