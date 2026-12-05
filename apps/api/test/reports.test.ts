import { describe, expect, it } from "vitest";
import { setup } from "./helpers.js";

const report = (over: Record<string, unknown> = {}) => ({
  kind: "problem",
  message: "The microphone stays blocked",
  errorCode: "denied",
  appVersion: "0.0.0-recorder-core",
  browser: "Chrome 139",
  sentAt: "2026-12-04T12:00:00.000Z",
  ...over,
});

describe("reports", () => {
  it("stores a report under the signed-in user, ignoring any user id in the body", async () => {
    const s = await setup();
    const res = await s.call(
      s.alice,
      "POST",
      "/reports",
      report({ userId: "someone-else" }),
    );
    expect(res.status).toBe(201);
    const [stored] = await s.store.listReports({});
    expect(stored).toMatchObject({ userId: "alice", handled: false });
  });

  it("rejects an empty or oversized message", async () => {
    const s = await setup();
    expect(
      (await s.call(s.alice, "POST", "/reports", report({ message: "   " })))
        .status,
    ).toBe(400);
    expect(
      (
        await s.call(
          s.alice,
          "POST",
          "/reports",
          report({ message: "x".repeat(2001) }),
        )
      ).status,
    ).toBe(400);
  });

  it("lets only an admin read and handle reports", async () => {
    const s = await setup();
    const { json } = await s.call(s.alice, "POST", "/reports", report());
    expect((await s.call(s.alice, "GET", "/reports")).status).toBe(403);
    expect((await s.call(s.carol, "GET", "/reports")).status).toBe(403);
    expect((await s.call(s.root, "GET", "/reports")).json).toHaveLength(1);
    const handled = await s.call(s.root, "POST", `/reports/${json.id}/handled`);
    expect(handled.json).toMatchObject({ handled: true, handledBy: "root" });
    expect(
      (await s.call(s.root, "GET", "/reports?handled=false")).json,
    ).toEqual([]);
    expect((await s.call(s.root, "POST", "/reports/nope/handled")).status).toBe(
      404,
    );
  });

  it("groups repeated problems by person and by request, leaving one-offs out", async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++)
      await s.call(s.alice, "POST", "/reports", report({ requestId: "r1" }));
    await s.call(s.bob, "POST", "/reports", report({ requestId: "r1" }));
    await s.call(
      s.bob,
      "POST",
      "/reports",
      report({ kind: "suggestion", errorCode: undefined }),
    );
    const groups = (await s.call(s.root, "GET", "/reports/groups")).json;
    expect(groups).toEqual(
      [
        { by: "user", id: "alice", errorCode: "denied", count: 3 },
        { by: "request", id: "r1", errorCode: "denied", count: 4 },
      ].sort((a, b) => b.count - a.count),
    );
    expect((await s.call(s.alice, "GET", "/reports/groups")).status).toBe(403);
  });

  it("carries no audio and nothing about other reporters to the reporter", async () => {
    const s = await setup();
    const res = await s.call(s.alice, "POST", "/reports", report());
    expect(Object.keys(res.json)).toEqual(["id"]);
  });
});
