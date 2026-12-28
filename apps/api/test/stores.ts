import type { BetterAuthOptions } from "better-auth";
import { dynamoAuthDatabase, memoryAuthDatabase } from "../src/auth.js";
import { createDocumentClient } from "../src/aws-clients.js";
import { createDynamoStore } from "../src/dynamo-store.js";
import { createLocalTable, localAws } from "../src/local-aws.js";
import { createMemoryStore } from "../src/memory-store.js";
import type { Store } from "../src/ports.js";

/** SQLite by default; a new DynamoDB Local table when DYNAMODB_ENDPOINT is set. */
export async function createTestStore(): Promise<Store> {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  if (!endpoint) return createMemoryStore();
  const table = `ars-test-${crypto.randomUUID()}`;
  await createLocalTable(endpoint, table);
  return createDynamoStore(createDocumentClient(localAws(endpoint)), table);
}

/** Better Auth's database: memory by default, DynamoDB Local like the store. */
export async function createTestAuthDatabase(): Promise<{
  database: BetterAuthOptions["database"];
  expiresByTtl: boolean;
}> {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  if (!endpoint) return { database: memoryAuthDatabase(), expiresByTtl: false };
  const table = `ars-test-auth-${crypto.randomUUID()}`;
  await createLocalTable(endpoint, table, { ttl: true });
  const client = createDocumentClient(localAws(endpoint));
  return { database: dynamoAuthDatabase(client, table), expiresByTtl: true };
}
