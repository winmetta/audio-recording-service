import { describe, expect, it } from "vitest";
import { approvedTakesFor, mayUse, takesFor, uses } from "../src/consent.js";
import type { Take } from "../src/domain.js";
import { setup, WEBM } from "./helpers.js";

const upload = (key: string) => ({
  "content-type": "audio/webm;codecs=opus",
  "idempotency-key": key,
  "x-duration-ms": "1500",
});

/** Alice may record; she accepts with the given optional choices. */
async function aliceAccepts(optional: Record<string, boolean>) {
  const s = await setup();
  const { request } = await s.makeRequest();
  await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
  const accept = (choices: Record<string, boolean>) =>
    s.call(s.alice, "POST", "/agreement/accept", {
      agreementVersion: "v1",
      ageConfirmed: true,
      credit: "anonymous",
      optional: choices,
    });
  await accept(optional);
  const send = async (key: string) =>
    (
      await s.call(
        s.alice,
        "POST",
        `/requests/${request.id}/takes`,
        WEBM,
        upload(key),
      )
    ).json.id as string;
  return { s, accept, send };
}

const stored = async (s: Awaited<ReturnType<typeof setup>>, id: string) =>
  (await s.store.listTakes({})).find((t) => t.id === id)!;

describe("consent snapshot on a take", () => {
  it("copies the volunteer's choices onto the take when it is sent", async () => {
    const { s, send } = await aliceAccepts({
      modelTraining: true,
      publicRelease: true,
    });
    const take = await stored(s, await send("k1"));
    expect(take.consent).toEqual({
      agreementVersion: "v1",
      acceptedAt: "2026-12-04T12:00:00.000Z",
      credit: "anonymous",
      optional: {
        modelTraining: true,
        voiceSynthesis: false,
        datasetRelease: false,
        publicRelease: true,
      },
    });
  });

  it("keeps an earlier take's choices when the volunteer later changes them", async () => {
    const { s, accept, send } = await aliceAccepts({ modelTraining: true });
    const first = await send("k1");
    await accept({ modelTraining: false });
    const second = await send("k2");
    expect((await stored(s, first)).consent.optional.modelTraining).toBe(true);
    expect((await stored(s, second)).consent.optional.modelTraining).toBe(
      false,
    );
  });

  it("is never shown in an API view", async () => {
    const { s, send } = await aliceAccepts({ publicRelease: true });
    await send("k1");
    for (const [user, path] of [
      [s.alice, "/takes/mine"],
      [s.carol, "/takes"],
    ] as const) {
      const res = await s.call(user, "GET", path);
      expect(res.json).toHaveLength(1);
      expect(res.json[0].consent).toBeUndefined();
      expect(JSON.stringify(res.json)).not.toContain("publicRelease");
    }
  });
});

describe("which takes may be used", () => {
  const take = (over: Partial<Take> = {}): Take => ({
    id: "t",
    requestId: "r",
    requestVersion: 1,
    userId: "alice",
    source: "recorder",
    mimeType: "audio/webm;codecs=opus",
    sizeBytes: 1,
    clientDurationMs: 1500,
    blobKey: "k",
    agreementVersion: "v1",
    consent: {
      agreementVersion: "v1",
      acceptedAt: "x",
      credit: "anonymous",
      optional: {
        modelTraining: false,
        voiceSynthesis: false,
        datasetRelease: false,
        publicRelease: false,
      },
    },
    idempotencyKey: "i",
    status: "approved",
    createdAt: "x",
    ...over,
  });
  const ticked = (use: (typeof uses)[number]) =>
    take({
      consent: {
        ...take().consent,
        optional: { ...take().consent.optional, [use]: true },
      },
    });

  it("allows an approved take only for the use that was ticked", () => {
    for (const use of uses) {
      const t = ticked(use);
      for (const other of uses) expect(mayUse(t, other)).toBe(other === use);
    }
  });

  it("refuses a take that is not approved, however it was ticked", () => {
    for (const status of ["submitted", "needs-retake"] as const) {
      expect(
        mayUse({ ...ticked("publicRelease"), status }, "publicRelease"),
      ).toBe(false);
    }
  });

  it("refuses when there is no snapshot or the value is not exactly true", () => {
    const legacy = { ...take(), consent: undefined } as unknown as Take;
    expect(mayUse(legacy, "datasetRelease")).toBe(false);
    const odd = ticked("modelTraining");
    (odd.consent.optional as Record<string, unknown>).modelTraining = "yes";
    expect(mayUse(odd, "modelTraining")).toBe(false);
  });

  it("selects takes for a use, and from the store only approved ones", async () => {
    const ok = { ...ticked("voiceSynthesis"), id: "ok" };
    const no = { ...take(), id: "no" };
    expect(takesFor([ok, no], "voiceSynthesis").map((t) => t.id)).toEqual([
      "ok",
    ]);
    const s = await setup();
    await s.store.createTake(ok);
    await s.store.createTake({
      ...ok,
      id: "pending",
      status: "submitted",
      idempotencyKey: "j",
    });
    await s.store.createTake({ ...no, idempotencyKey: "k" });
    expect(
      (await approvedTakesFor(s.store, "voiceSynthesis")).map((t) => t.id),
    ).toEqual(["ok"]);
  });
});
