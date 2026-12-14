import {
  CreateTableCommand,
  DynamoDBClient,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// DynamoDB Local accepts any credentials; these are fake and local only.
export function localDocumentClient(): DynamoDBDocumentClient {
  const client = new DynamoDBClient({
    region: "local",
    endpoint: process.env.DYNAMODB_ENDPOINT ?? "http://127.0.0.1:6025",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

/** Creates the single table the adapter needs: pk + sk, no GSIs, TTL on `ttl`. */
export async function createAuthTable(
  doc: DynamoDBDocumentClient,
  tableName: string,
): Promise<void> {
  // The document client wraps a DynamoDBClient; reuse it for control-plane calls.
  const client = doc as unknown as { send: DynamoDBDocumentClient["send"] };
  await client.send(
    new CreateTableCommand({
      TableName: tableName,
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
  await client.send(
    new UpdateTimeToLiveCommand({
      TableName: tableName,
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    }),
  );
}
