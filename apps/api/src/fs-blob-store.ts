import { mkdir, open, readFile, rm, stat } from "node:fs/promises";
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
      const directory = dirname(path);
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const file = await open(path, "wx", 0o600);
      try {
        await file.writeFile(bytes);
        await file.sync();
        await file.close();
        // Flush the new file's directory entry and any new ancestor entries.
        const storageParent = dirname(base);
        for (let parent = directory; ; parent = dirname(parent)) {
          const handle = await open(parent, "r");
          try {
            await handle.sync();
          } finally {
            await handle.close();
          }
          if (parent === storageParent) break;
        }
      } catch (error) {
        await file.close().catch(() => {});
        await rm(path, { force: true }).catch(() => {});
        throw error;
      }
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
