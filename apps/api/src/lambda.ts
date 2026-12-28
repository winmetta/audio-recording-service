import { S3Client } from "@aws-sdk/client-s3";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { Hono } from "hono";
import { handle } from "hono/aws-lambda";
import { dynamoAuthDatabase } from "./auth.js";
import { createDocumentClient } from "./aws-clients.js";
import { createDynamoStore } from "./dynamo-store.js";
import { createProductionApp } from "./production.js";
import { createS3BlobStore } from "./s3-blob-store.js";
import { createSesMailer } from "./ses-mailer.js";

/** The Lambda function, behind a function URL that only CloudFront may call. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Read at start-up, so the secret is never in the function's settings. */
async function readSecret(name: string): Promise<string> {
  const { Parameter } = await new SSMClient().send(
    new GetParameterCommand({ Name: name, WithDecryption: true }),
  );
  return Parameter?.Value ?? "";
}

const client = createDocumentClient();
const fetch = await createProductionApp(
  {
    publicOrigin: required("PUBLIC_ORIGIN"),
    secret: await readSecret(required("AUTH_SECRET_PARAMETER")),
    bootstrapAdminEmail: process.env.BOOTSTRAP_ADMIN_EMAIL,
  },
  {
    store: createDynamoStore(client, required("APP_TABLE")),
    blobs: createS3BlobStore(new S3Client(), required("RECORDINGS_BUCKET")),
    authDatabase: dynamoAuthDatabase(client, required("AUTH_TABLE")),
    expiresByTtl: true,
    mailer: createSesMailer(new SESv2Client(), {
      from: required("SES_FROM"),
      replyTo: required("SES_REPLY_TO"),
    }),
  },
);

export const handler = handle(new Hono().all("*", (c) => fetch(c.req.raw)));
