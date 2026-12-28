import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchApi, jsonInit, type ApiRequestInit } from "./client";

afterEach(() => vi.unstubAllGlobals());

/** The body hash header `fetchApi` sends for one request. */
async function sentHash(init: ApiRequestInit): Promise<string | undefined> {
  const fetch = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  await fetchApi.request("/anything", init);
  return fetch.mock.calls[0]![1].headers?.["x-amz-content-sha256"];
}

const sha256 = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

describe("the body hash", () => {
  it("covers a JSON body, in UTF-8", async () => {
    const init = jsonInit("PUT", { note: "မြန်မာ" });
    expect(await sentHash(init)).toBe(sha256(init.body as string));
  });

  it("covers a recording's bytes", async () => {
    const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 255]);
    const hash = await sentHash({ method: "POST", body: new Blob([bytes]) });
    expect(hash).toBe(sha256(bytes));
  });

  it("is sent for a POST with no body", async () => {
    expect(await sentHash({ method: "POST" })).toBe(sha256(""));
  });

  it("is left off reads and deletes", async () => {
    expect(await sentHash({})).toBeUndefined();
    expect(await sentHash({ method: "DELETE" })).toBeUndefined();
  });
});
