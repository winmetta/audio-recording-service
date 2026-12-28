import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { BetterAuthOptions } from "better-auth";
import { dynamoAuthDatabase } from "./auth.js";
import { createDocumentClient } from "./aws-clients.js";
import { createDynamoStore } from "./dynamo-store.js";
import { createFsBlobStore } from "./fs-blob-store.js";
import {
  createLocalBucket,
  createLocalTable,
  localAws,
  localS3Client,
} from "./local-aws.js";
import type { BlobStore, Store } from "./ports.js";
import { createS3BlobStore } from "./s3-blob-store.js";
import { createSqliteStore } from "./sqlite-store.js";

/** Where a local server keeps its records, recordings and sign-in data. */
export interface LocalStorage {
  store: Store;
  blobs: BlobStore;
  authDatabase: BetterAuthOptions["database"];
  /** Set when the sign-in database needs Better Auth's migrations. */
  migrate: boolean;
  description: string;
}

export interface LocalStorageOptions {
  /** `sqlite` (default) or `aws-local`. */
  kind: string;
  /** Keeps each auth mode and port apart, for example `open-sign-in/6021`. */
  namespace: string;
  dataDir: string;
  dynamoEndpoint: string;
  s3Endpoint: string;
  /**
   * Reopens a used bootstrap invitation when its address has no account, to
   * recover an interrupted first sign-in. Absent unless recovery was asked for.
   */
  hasAccount?: (email: string) => Promise<boolean>;
}

export async function openLocalStorage(
  options: LocalStorageOptions,
): Promise<LocalStorage> {
  if (options.kind === "sqlite") return openSqlite(options);
  if (options.kind === "aws-local") return openAwsStandIns(options);
  throw new Error("STORAGE must be sqlite or aws-local");
}

function openSqlite(options: LocalStorageOptions): LocalStorage {
  const root = join(options.dataDir, options.namespace);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(join(root, "local.sqlite"));
  // Synchronous, because it runs inside the store's SQLite transaction.
  const lacksAccount = (email: string) =>
    !database.prepare('SELECT 1 FROM "user" WHERE email = ?').get(email);
  return {
    store: createSqliteStore(
      database,
      options.hasAccount ? lacksAccount : undefined,
    ),
    blobs: createFsBlobStore(join(root, "blobs")),
    authDatabase: database,
    migrate: true,
    description: `SQLite and private blobs in ${root}`,
  };
}

async function openAwsStandIns(
  options: LocalStorageOptions,
): Promise<LocalStorage> {
  const { dynamoEndpoint, s3Endpoint, hasAccount } = options;
  const name = `ars-local-${options.namespace.replaceAll("/", "-")}`;
  const appTable = `${name}-app`;
  const authTable = `${name}-auth`;
  await createLocalTable(dynamoEndpoint, appTable);
  await createLocalTable(dynamoEndpoint, authTable, { ttl: true });
  const s3 = localS3Client(s3Endpoint);
  await createLocalBucket(s3, name);
  const client = createDocumentClient(localAws(dynamoEndpoint));
  return {
    store: createDynamoStore(
      client,
      appTable,
      hasAccount && (async (email) => !(await hasAccount(email))),
    ),
    blobs: createS3BlobStore(s3, name),
    authDatabase: dynamoAuthDatabase(client, authTable),
    migrate: false,
    description: `local AWS stand-ins, tables ${appTable} and ${authTable}`,
  };
}
