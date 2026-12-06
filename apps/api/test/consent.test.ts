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

describe("changing choices after accepting", () => {
  const body = (optional: Record<string, boolean>, credit = "anonymous") => ({
    credit,
    optional,
  });

  it("saves new choices, shows them back, and leaves earlier takes alone", async () => {
    const { s, send } = await aliceAccepts({ modelTraining: true });
    const first = await send("k1");
    const res = await s.call(
      s.alice,
      "PUT",
      "/agreement/choices",
      body({ publicRelease: true }),
    );
    expect(res.status).toBe(200);
    const shown = await s.call(s.alice, "GET", "/agreement");
    expect(shown.json.choices.optional).toEqual({
      modelTraining: false,
      voiceSynthesis: false,
      datasetRelease: false,
      publicRelease: true,
    });
    const second = await send("k2");
    expect((await stored(s, first)).consent.optional.modelTraining).toBe(true);
    expect((await stored(s, second)).consent.optional.publicRelease).toBe(true);
    expect((await stored(s, second)).consent.optional.modelTraining).toBe(
      false,
    );
  });

  it("keeps the original acceptance time and age confirmation", async () => {
    const { s } = await aliceAccepts({});
    await s.call(s.alice, "PUT", "/agreement/choices", body({}, "name"));
    const kept = await s.store.getAcceptance("alice", "v1");
    expect(kept).toMatchObject({
      acceptedAt: "2026-12-04T12:00:00.000Z",
      ageConfirmed: true,
      credit: "name",
      choicesChangedAt: "2026-12-04T12:00:00.000Z",
    });
  });

  it("needs a display name for that credit, and drops it for other credits", async () => {
    const { s } = await aliceAccepts({});
    const bad = await s.call(
      s.alice,
      "PUT",
      "/agreement/choices",
      body({}, "display-name"),
    );
    expect(bad.status).toBe(400);
    await s.call(s.alice, "PUT", "/agreement/choices", {
      ...body({}, "display-name"),
      displayName: "Daw Mya",
    });
    expect(
      (await s.call(s.alice, "GET", "/agreement")).json.choices,
    ).toMatchObject({ credit: "display-name", displayName: "Daw Mya" });
    await s.call(s.alice, "PUT", "/agreement/choices", body({}));
    expect(
      (await s.call(s.alice, "GET", "/agreement")).json.choices.displayName,
    ).toBeUndefined();
  });

  it("refuses someone who has not accepted the agreement", async () => {
    const s = await setup();
    const res = await s.call(s.alice, "PUT", "/agreement/choices", body({}));
    expect(res.status).toBe(403);
  });
});

describe("admin count of permitted uses", () => {
  it("counts approved takes through the filter, and only for an admin", async () => {
    const { s, send } = await aliceAccepts({ datasetRelease: true });
    const id = await send("k1");
    await send("k2");
    await s.call(s.carol, "POST", `/takes/${id}/decision`, {
      decision: "approve",
    });
    const res = await s.call(s.root, "GET", "/uses");
    expect(res.json).toEqual({
      approved: 1,
      uses: {
        modelTraining: 0,
        voiceSynthesis: 0,
        datasetRelease: 1,
        publicRelease: 0,
      },
    });
    expect((await s.call(s.carol, "GET", "/uses")).status).toBe(403);
    expect((await s.call(s.alice, "GET", "/uses")).status).toBe(403);
  });
});
