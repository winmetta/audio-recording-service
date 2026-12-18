import { DatabaseSync } from "node:sqlite";
import { createSqliteStore } from "./sqlite-store.js";

/** Isolated SQLite store for tests. */
export function createMemoryStore() {
  return createSqliteStore(new DatabaseSync(":memory:"));
}
