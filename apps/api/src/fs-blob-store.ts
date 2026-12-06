import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { BlobStore } from "./ports.js";

/** Blobs on local disk for development. Keys are server-generated, never user input. */
export function createFsBlobStore(root: string): BlobStore {
  const base = resolve(root);
  const pathFor = (key: string) => {
    const full = resolve(join(base, key));
    if (!full.startsWith(base + sep))
      throw new Error("blob key escapes the store");
    return full;
  };
  return {
    async put(key, bytes) {
      const path = pathFor(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    },
    async exists(key) {
      try {
        await stat(pathFor(key));
        return true;
      } catch {
        return false;
      }
    },
    async remove(key) {
      await rm(pathFor(key), { force: true });
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(pathFor(key)));
      } catch {
        return null;
      }
    },
  };
}

export function createMemoryBlobStore(): BlobStore & { keys(): string[] } {
  const blobs = new Map<string, Uint8Array>();
  return {
    async put(key, bytes) {
      if (blobs.has(key)) throw new Error("blob exists");
      blobs.set(key, bytes);
    },
    async exists(key) {
      return blobs.has(key);
    },
    async remove(key) {
      blobs.delete(key);
    },
    async get(key) {
      return blobs.get(key) ?? null;
    },
    keys: () => [...blobs.keys()],
  };
}
