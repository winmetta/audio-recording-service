import { describe, expect, it } from "vitest";
import { fakeApi } from "../test-support/fake-api";
import { uploadTake } from "./upload";

const route = "POST /requests/r1/takes";
const take = () => ({
  blob: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
    type: "audio/webm;codecs=opus",
  }),
  durationMs: 1233.6,
});

describe("uploadTake", () => {
  it("sends the blob once, with the headers the API requires", async () => {
    const api = fakeApi({ [route]: { status: 201, data: { id: "t" } } });
    const t = take();
    expect(await uploadTake(api.client, "r1", t)).toEqual({ kind: "sent" });
    expect(api.calls).toHaveLength(1);
    const { headers, body } = api.calls[0]!.init;
    expect(headers!["content-type"]).toBe("audio/webm;codecs=opus");
    expect(headers!["x-duration-ms"]).toBe("1234");
    expect(headers!["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).toBe(t.blob);
  });

  it("uses the same idempotency key for the same recording, a new one for a new recording", async () => {
    const api = fakeApi({ [route]: { status: 201 } });
    const t = take();
    await uploadTake(api.client, "r1", t);
    await uploadTake(api.client, "r1", t);
    await uploadTake(api.client, "r1", take());
    const keys = api.calls.map((c) => c.init.headers!["idempotency-key"]);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("tells an agreement change apart from other refusals", async () => {
    const changed = fakeApi({
      [route]: { status: 403, data: { error: "agreement-not-accepted" } },
    });
    expect(await uploadTake(changed.client, "r1", take())).toEqual({
      kind: "agreement-changed",
    });
    const notAssigned = fakeApi({
      [route]: { status: 403, data: { error: "not-assigned" } },
    });
    expect(await uploadTake(notAssigned.client, "r1", take())).toEqual({
      kind: "failed",
      error: "take.not-assigned",
    });
  });

  it("maps too large and every other failure to a message, and never retries", async () => {
    for (const [status, error] of [
      [413, "take.too-large"],
      [500, "take.failed"],
      [0, "take.failed"],
    ] as const) {
      const api = fakeApi({ [route]: { status } });
      expect(await uploadTake(api.client, "r1", take())).toEqual({
        kind: "failed",
        error,
      });
      expect(api.calls).toHaveLength(1);
    }
  });
});
