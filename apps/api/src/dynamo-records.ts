import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";

/**
 * Versioned records in one DynamoDB table: partition key `pk` is the collection
 * and sort key `sk` the record key. Every change is conditional on the version
 * that was read, so a writer that lost a race reads again and decides again.
 */
export interface Stored<T> {
  collection: string;
  key: string;
  data: T;
  version: number;
  /** Set when first written and kept afterwards, so lists stay in that order. */
  createdOrder: string;
}

export type Write = NonNullable<
  TransactWriteCommandInput["TransactItems"]
>[number];

/** Returned by an `attempt` body that lost a race. */
export const retry = Symbol("retry");

const MAX_ATTEMPTS = 30;

export function createDynamoRecords(
  client: DynamoDBDocumentClient,
  table: string,
) {
  let sequence = 0;
  const nextOrder = () =>
    `${new Date().toISOString()}#${String(sequence++).padStart(9, "0")}`;

  const toStored = <T>(item: Record<string, any>): Stored<T> => ({
    collection: item.pk,
    key: item.sk,
    data: item.data as T,
    version: item.version,
    createdOrder: item.createdOrder,
  });

  async function read<T>(
    collection: string,
    key: string,
  ): Promise<Stored<T> | undefined> {
    // DynamoDB rejects a longer sort key, so no record can have one.
    if (Buffer.byteLength(key) > 1024) return undefined;
    const { Item } = await client.send(
      new GetCommand({
        TableName: table,
        Key: { pk: collection, sk: key },
        ConsistentRead: true,
      }),
    );
    return Item ? toStored<T>(Item) : undefined;
  }

  /** The whole collection, oldest first. Sized for the pilot's small volumes. */
  async function list<T>(collection: string): Promise<Stored<T>[]> {
    const found: Stored<T>[] = [];
    let start: Record<string, any> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: "pk = :pk",
          ExpressionAttributeValues: { ":pk": collection },
          ExclusiveStartKey: start,
          ConsistentRead: true,
        }),
      );
      for (const item of page.Items ?? []) found.push(toStored<T>(item));
      start = page.LastEvaluatedKey;
    } while (start);
    return found.sort((a, b) => a.createdOrder.localeCompare(b.createdOrder));
  }

  /** Creates or overwrites, whatever is there. */
  async function set<T>(collection: string, key: string, data: T) {
    await client.send(
      new UpdateCommand({
        TableName: table,
        Key: { pk: collection, sk: key },
        UpdateExpression:
          "SET #data = :data, #version = if_not_exists(#version, :zero) + :one, createdOrder = if_not_exists(createdOrder, :order)",
        ExpressionAttributeNames: { "#data": "data", "#version": "version" },
        ExpressionAttributeValues: {
          ":data": data,
          ":zero": 0,
          ":one": 1,
          ":order": nextOrder(),
        },
      }),
    );
  }

  /**
   * A second copy of a record under another partition, for a list to query.
   * Unconditional: commit it with a conditional write on the record it copies.
   */
  const copy = <T>(record: Stored<T>): Write => ({
    Put: {
      TableName: table,
      Item: {
        pk: record.collection,
        sk: record.key,
        data: record.data,
        version: record.version,
        createdOrder: record.createdOrder,
      },
    },
  });

  const drop = (collection: string, key: string): Write => ({
    Delete: { TableName: table, Key: { pk: collection, sk: key } },
  });

  const insert = <T>(
    collection: string,
    key: string,
    data: T,
    createdOrder = nextOrder(),
  ): Write => ({
    Put: {
      TableName: table,
      Item: { pk: collection, sk: key, data, version: 1, createdOrder },
      ConditionExpression: "attribute_not_exists(pk)",
    },
  });

  const unchanged = (version: number) => ({
    ConditionExpression: "#version = :version",
    ExpressionAttributeNames: { "#version": "version" },
    ExpressionAttributeValues: { ":version": version },
  });

  const replace = <T>(record: Stored<T>, data: T): Write => ({
    Put: {
      TableName: table,
      Item: {
        pk: record.collection,
        sk: record.key,
        data,
        version: record.version + 1,
        createdOrder: record.createdOrder,
      },
      ...unchanged(record.version),
    },
  });

  const remove = <T>(record: Stored<T>): Write => ({
    Delete: {
      TableName: table,
      Key: { pk: record.collection, sk: record.key },
      ...unchanged(record.version),
    },
  });

  /** All the writes or none. False when a condition failed or writes collided. */
  async function commit(writes: Write[]): Promise<boolean> {
    try {
      await client.send(new TransactWriteCommand({ TransactItems: writes }));
      return true;
    } catch (error) {
      if (lostRace(error)) return false;
      throw error;
    }
  }

  /** Runs `body` again, after a short random wait, while it returns `retry`. */
  async function attempt<R>(body: () => Promise<R | typeof retry>): Promise<R> {
    for (let n = 0; n < MAX_ATTEMPTS; n++) {
      const result = await body();
      if (result !== retry) return result;
      const wait = Math.random() * Math.min(5 * 2 ** n, 200);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    throw new Error("DynamoDB write kept conflicting");
  }

  /** Reads one record and saves `next`, if given, only while it is unchanged. */
  function update<T, R>(
    collection: string,
    key: string,
    change: (current: T | undefined) => { result: R; next?: T },
  ): Promise<R> {
    return attempt<R>(async () => {
      const record = await read<T>(collection, key);
      const { result, next } = change(record?.data);
      if (next === undefined || !record) return result;
      return (await commit([replace(record, next)])) ? result : retry;
    });
  }

  return {
    read,
    list,
    set,
    insert,
    copy,
    drop,
    nextOrder,
    replace,
    remove,
    commit,
    attempt,
    update,
  };
}

export type DynamoRecords = ReturnType<typeof createDynamoRecords>;

function lostRace(error: unknown): boolean {
  const { name, CancellationReasons } = error as {
    name?: string;
    CancellationReasons?: { Code?: string }[];
  };
  if (name !== "TransactionCanceledException") return false;
  const expected = ["None", "ConditionalCheckFailed", "TransactionConflict"];
  return !!CancellationReasons?.every((r) => expected.includes(r.Code ?? ""));
}
