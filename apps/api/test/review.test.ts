import { describe, expect, it } from "vitest";
import { setup, WEBM } from "./helpers.js";

const upload = (key: string) => ({
  "content-type": "audio/webm;codecs=opus",
  "idempotency-key": key,
  "x-duration-ms": "1500",
});

/** Alice has submitted one take; carol is the curator. */
async function submitted() {
  const s = await setup();
  const { request } = await s.makeRequest();
  await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
  await s.accept(s.alice);
  const take = await s.call(
    s.alice,
    "POST",
    `/requests/${request.id}/takes`,
    WEBM,
    upload("k1"),
  );
  return { s, take: take.json as { id: string } };
}

describe("review queue", () => {
  it("lists submitted takes for a curator, oldest first, without private fields", async () => {
    const { s, take } = await submitted();
    const res = await s.call(s.carol, "GET", "/takes");
    expect(res.status).toBe(200);
    expect(res.json).toHaveLength(1);
    expect(res.json[0]).toMatchObject({ id: take.id, status: "submitted" });
    expect(res.json[0].blobKey).toBeUndefined();
    expect(res.json[0].idempotencyKey).toBeUndefined();
  });

  it("is for curators only: contributors and an admin alone get 403", async () => {
    const { s, take } = await submitted();
    for (const user of [s.alice, s.root]) {
      const routes: [string, string, unknown?][] = [
        ["GET", "/takes"],
        ["GET", `/takes/${take.id}/audio`],
        ["POST", `/takes/${take.id}/decision`, { decision: "approve" }],
      ];
      for (const [method, path, body] of routes) {
        expect(
          (await s.call(user, method, path, body)).status,
          `${user.id} ${method} ${path}`,
        ).toBe(403);
      }
    }
  });

  it("rejects a status it does not know", async () => {
    const { s } = await submitted();
    expect((await s.call(s.carol, "GET", "/takes?status=nope")).status).toBe(
      400,
    );
  });
});

describe("listening", () => {
  it("returns the original bytes to a curator, private and not sniffable", async () => {
    const { s, take } = await submitted();
    const res = await s.app.request(`/takes/${take.id}/audio`, {
      headers: { "x-user": "carol", "x-roles": "curator" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/webm;codecs=opus");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([...WEBM]);
  });

  it("answers 404 for an unknown take or a missing file", async () => {
    const { s, take } = await submitted();
    expect((await s.call(s.carol, "GET", "/takes/nope/audio")).status).toBe(
      404,
    );
    const [key] = s.blobs.keys();
    await s.blobs.remove(key!);
    expect(
      (await s.call(s.carol, "GET", `/takes/${take.id}/audio`)).status,
    ).toBe(404);
  });
});

describe("decision", () => {
  it("approves, and the contributor sees the outcome but not who decided", async () => {
    const { s, take } = await submitted();
    const res = await s.call(s.carol, "POST", `/takes/${take.id}/decision`, {
      decision: "approve",
    });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({
      status: "approved",
      decision: { by: "carol", at: "2026-12-04T12:00:00.000Z" },
    });
    expect(
      (await s.call(s.carol, "GET", "/takes?status=submitted")).json,
    ).toEqual([]);
    expect(
      (await s.call(s.carol, "GET", "/takes?status=approved")).json,
    ).toHaveLength(1);
    const mine = (await s.call(s.alice, "GET", "/takes/mine")).json;
    expect(mine[0]).toMatchObject({ status: "approved" });
    expect(mine[0].decision.by).toBeUndefined();
  });

  it("does not reveal the deciding curator when the contributor repeats the upload", async () => {
    const { s, take } = await submitted();
    await s.call(s.carol, "POST", `/takes/${take.id}/decision`, {
      decision: "approve",
    });
    const [request] = (await s.call(s.alice, "GET", "/requests?view=mine"))
      .json;
    const again = await s.call(
      s.alice,
      "POST",
      `/requests/${request.id}/takes`,
      WEBM,
      upload("k1"),
    );
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ id: take.id, status: "approved" });
    expect(again.json.decision.by).toBeUndefined();
  });

  it("asks for another take with a required note that the contributor can read", async () => {
    const { s, take } = await submitted();
    const path = `/takes/${take.id}/decision`;
    expect(
      (await s.call(s.carol, "POST", path, { decision: "retake" })).status,
    ).toBe(400);
    expect(
      (await s.call(s.carol, "POST", path, { decision: "retake", note: "  " }))
        .status,
    ).toBe(400);
    const res = await s.call(s.carol, "POST", path, {
      decision: "retake",
      note: "Too quiet, please move closer.",
    });
    expect(res.json.status).toBe("needs-retake");
    const mine = (await s.call(s.alice, "GET", "/takes/mine")).json;
    expect(mine[0].decision).toEqual({
      at: "2026-12-04T12:00:00.000Z",
      note: "Too quiet, please move closer.",
    });
  });

  it("lets a curator decide on their own take (pilot setting)", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    await s.accept(s.carol);
    const mine = await s.call(
      s.carol,
      "POST",
      `/requests/${request.id}/takes`,
      WEBM,
      upload("c1"),
    );
    expect(mine.status).toBe(201);
    const res = await s.call(
      s.carol,
      "POST",
      `/takes/${mine.json.id}/decision`,
      {
        decision: "approve",
      },
    );
    expect(res.status).toBe(200);
  });

  it("settles a take once: a second decision gets 409 and changes nothing", async () => {
    const { s, take } = await submitted();
    const path = `/takes/${take.id}/decision`;
    await s.call(s.carol, "POST", path, { decision: "approve" });
    const again = await s.call(s.carol, "POST", path, {
      decision: "retake",
      note: "changed my mind",
    });
    expect(again.status).toBe(409);
    expect((await s.store.getTake(take.id))?.status).toBe("approved");
  });

  it("answers 404 for an unknown take and 400 for a bad body", async () => {
    const { s, take } = await submitted();
    expect(
      (
        await s.call(s.carol, "POST", "/takes/nope/decision", {
          decision: "approve",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await s.call(s.carol, "POST", `/takes/${take.id}/decision`, {
          decision: "maybe",
        })
      ).status,
    ).toBe(400);
  });
});
