import {
  CreateTableCommand,
  DynamoDBClient,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";

/**
 * Local stand-ins only (DynamoDB Local, S3Mock). The credentials are fake and
 * anything but a loopback endpoint is refused, so this cannot reach AWS. Real
 * tables and buckets will be defined by infrastructure code.
 */
export function localAws(endpoint: string) {
  if (!["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname))
    throw new Error(`not a local endpoint: ${endpoint}`);
  return {
    endpoint,
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  };
}

/** A table with string keys `pk` and `sk`, with TTL on `ttl` if asked. */
export async function createLocalTable(
  endpoint: string,
  table: string,
  { ttl = false } = {},
): Promise<void> {
  const client = new DynamoDBClient(localAws(endpoint));
  try {
    await client.send(
      new CreateTableCommand({
        TableName: table,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [
          { AttributeName: "pk", AttributeType: "S" },
          { AttributeName: "sk", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "pk", KeyType: "HASH" },
          { AttributeName: "sk", KeyType: "RANGE" },
        ],
      }),
    );
  } catch (error) {
    if ((error as Error).name === "ResourceInUseException") return;
    throw error;
  }
  if (!ttl) return;
  await client.send(
    new UpdateTimeToLiveCommand({
      TableName: table,
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    }),
  );
}

export function localS3Client(endpoint: string): S3Client {
  return new S3Client({ ...localAws(endpoint), forcePathStyle: true });
}

export async function createLocalBucket(
  client: S3Client,
  bucket: string,
): Promise<void> {
  try {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const owned = ["BucketAlreadyOwnedByYou", "BucketAlreadyExists"];
    if (!owned.includes((error as Error).name)) throw error;
  }
}
