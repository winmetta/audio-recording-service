import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createFsBlobStore } from "../src/fs-blob-store.js";
import type { BlobStore } from "../src/ports.js";
import { createS3BlobStore } from "../src/s3-blob-store.js";
import { WEBM } from "./helpers.js";
import { localAws } from "./stores.js";

async function keepsABlobUntilRemoved(blobs: BlobStore) {
  expect(await blobs.get("takes/one")).toBeNull();
  expect(await blobs.exists("takes/one")).toBe(false);
  await blobs.put("takes/one", WEBM, "audio/webm");
  expect(await blobs.exists("takes/one")).toBe(true);
  expect(new Uint8Array((await blobs.get("takes/one"))!)).toEqual(WEBM);
  await expect(
    blobs.put("takes/one", new Uint8Array([1]), "audio/webm"),
  ).rejects.toThrow();
  expect(new Uint8Array((await blobs.get("takes/one"))!)).toEqual(WEBM);
  await blobs.remove("takes/one");
  expect(await blobs.exists("takes/one")).toBe(false);
}

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

it("keeps a blob on disk until removed", async () => {
  const root = await mkdtemp(join(tmpdir(), "recording-blobs-"));
  roots.push(root);
  await keepsABlobUntilRemoved(createFsBlobStore(join(root, "blobs")));
});

const endpoint = process.env.S3_ENDPOINT;

describe.skipIf(!endpoint)("S3 (local stand-in)", () => {
  it("keeps a blob until removed, and never overwrites it", async () => {
    const client = new S3Client({
      ...localAws(endpoint!),
      forcePathStyle: true,
    });
    const bucket = `ars-test-${crypto.randomUUID()}`;
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    await keepsABlobUntilRemoved(createS3BlobStore(client, bucket));
  });
});
