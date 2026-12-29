import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();
const stack = pulumi.getStack();
if (stack !== "production" && stack !== "test")
  throw new Error("The stack must be named production or test");

const concurrency = config.getNumber("concurrency") ?? 5;
if (!Number.isInteger(concurrency) || concurrency < 0 || concurrency > 20)
  throw new Error("concurrency must be an integer from 0 to 20");

export const settings = {
  stack,
  /** Real volunteers' data: protected from deletion. A test stack is not. */
  production: stack === "production",
  name: `winmetta-recording-${stack}`,
  /** The web app's host name, in the zone the website's stack owns. */
  domain:
    config.get("domain") ??
    (stack === "production"
      ? "record.app.winmetta.org"
      : "record-test.app.winmetta.org"),
  zoneName: config.get("zoneName") ?? "app.winmetta.org",
  replyTo: config.get("replyTo") ?? "recording@winmetta.org",
  /** Lambda instances at once. Zero stops the API. */
  concurrency,
};

export const region = "us-east-1";

export const provider = new aws.Provider("aws", {
  region,
  defaultTags: {
    tags: {
      project: "audio-recording-service",
      component: "recording",
      environment: stack,
      "managed-by": "pulumi",
    },
  },
});

export const opts: pulumi.CustomResourceOptions = { provider };

export const accountId = aws.getCallerIdentityOutput(
  {},
  { provider },
).accountId;
