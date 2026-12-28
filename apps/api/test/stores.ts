import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { createDocumentClient } from "../src/aws-clients.js";
import { createDynamoStore } from "../src/dynamo-store.js";
import { createMemoryStore } from "../src/memory-store.js";
import type { Store } from "../src/ports.js";

/** Config for a local stand-in. Anything but loopback is refused. */
export function localAws(endpoint: string) {
  if (!["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname))
    throw new Error(`tests only run against a local endpoint: ${endpoint}`);
  return {
    endpoint,
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  };
}

/** SQLite by default; a new DynamoDB Local table when DYNAMODB_ENDPOINT is set. */
export async function createTestStore(): Promise<Store> {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  if (!endpoint) return createMemoryStore();
  const config = localAws(endpoint);
  const table = `ars-test-${crypto.randomUUID()}`;
  await new DynamoDBClient(config).send(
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
  return createDynamoStore(createDocumentClient(config), table);
}
