import { describe, expect, it } from "vitest";
import { setup } from "./helpers.js";

describe("who can do what", () => {
  it("rejects an unauthenticated caller", async () => {
    const s = await setup();
    expect((await s.call(null, "GET", "/requests")).status).toBe(401);
    expect((await s.call(null, "POST", "/targets", {})).status).toBe(401);
  });

  it("lets only curators manage targets and requests", async () => {
    const s = await setup();
    const body = {
      spokenLanguage: "my",
      writtenForms: [{ text: "က", language: "my", script: "Mymr" }],
      context: "Consonant",
    };
    expect((await s.call(s.alice, "POST", "/targets", body)).status).toBe(403);
    expect((await s.call(s.carol, "POST", "/targets", body)).status).toBe(201);
  });

  it("gives an admin no editorial access on their own", async () => {
    const s = await setup();
    expect((await s.call(s.root, "GET", "/targets")).status).toBe(403);
    expect((await s.call(s.root, "GET", "/requests?view=all")).status).toBe(
      403,
    );
    const { request } = await s.makeRequest();
    expect(
      (
        await s.call(s.root, "POST", `/requests/${request.id}/assign`, {
          userId: "x",
        })
      ).status,
    ).toBe(403);
  });

  it("rejects a malformed target", async () => {
    const s = await setup();
    const res = await s.call(s.carol, "POST", "/targets", {
      spokenLanguage: "pi",
      writtenForms: [],
    });
    expect(res.status).toBe(400);
    expect(res.json.error).toBe("invalid-request");
  });
});

describe("requests and claiming", () => {
  it("shows an open request as available, then as mine after claiming", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    const before = await s.call(s.alice, "GET", "/requests?view=available");
    expect(before.json.map((r: { id: string }) => r.id)).toEqual([request.id]);
    expect(
      (await s.call(s.alice, "POST", `/requests/${request.id}/claim`)).status,
    ).toBe(201);
    expect(
      (await s.call(s.alice, "GET", "/requests?view=available")).json,
    ).toEqual([]);
    const mine = await s.call(s.alice, "GET", "/requests?view=mine");
    expect(mine.json).toHaveLength(1);
    expect(mine.json[0].mine).toBe(true);
  });

  it("does not tell a contributor who else claimed or was assigned", async () => {
    const s = await setup();
    const { request } = await s.makeRequest({ assignees: ["bob"] });
    await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
    const view = (await s.call(s.alice, "GET", "/requests?view=mine")).json[0];
    expect(view.claimCount).toBe(1);
    expect(view.claims).toBeUndefined();
    expect(view.assignees).toBeUndefined();
    const curatorView = (await s.call(s.carol, "GET", "/requests?view=all"))
      .json[0];
    expect(curatorView.claims).toEqual(["alice"]);
    expect(curatorView.assignees).toEqual(["bob"]);
  });

  it("refuses a second claim by the same person, and a claim on a full or closed request", async () => {
    const s = await setup();
    const full = (await s.makeRequest({ desiredSpeakers: 1 })).request;
    expect(
      (await s.call(s.alice, "POST", `/requests/${full.id}/claim`)).status,
    ).toBe(201);
    expect(
      (await s.call(s.alice, "POST", `/requests/${full.id}/claim`)).json.error,
    ).toBe("already-claimed");
    expect(
      (await s.call(s.bob, "POST", `/requests/${full.id}/claim`)).json.error,
    ).toBe("full");
    const closed = (await s.makeRequest({ open: false })).request;
    expect(
      (await s.call(s.bob, "POST", `/requests/${closed.id}/claim`)).json.error,
    ).toBe("closed");
    expect((await s.call(s.bob, "POST", "/requests/nope/claim")).status).toBe(
      404,
    );
  });

  it("lets exactly the allowed number of concurrent claimers win", async () => {
    const s = await setup();
    const { request } = await s.makeRequest({ desiredSpeakers: 3 });
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        s.call(
          { id: `user-${i}`, roles: ["contributor"] },
          "POST",
          `/requests/${request.id}/claim`,
        ),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
  });

  it("lets a contributor release their claim and a curator release a stale one", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
    await s.call(s.bob, "POST", `/requests/${request.id}/claim`);
    expect(
      (await s.call(s.alice, "DELETE", `/requests/${request.id}/claim`)).status,
    ).toBe(200);
    expect(
      (await s.call(s.alice, "DELETE", `/requests/${request.id}/claim`)).json
        .error,
    ).toBe("not-claimed");
    expect(
      (await s.call(s.bob, "DELETE", `/requests/${request.id}/claims/bob`))
        .status,
    ).toBe(403);
    expect(
      (await s.call(s.carol, "DELETE", `/requests/${request.id}/claims/bob`))
        .status,
    ).toBe(200);
  });

  it("assigns a contributor directly, even on a request that is not open", async () => {
    const s = await setup();
    const { request } = await s.makeRequest({ open: false });
    await s.call(s.carol, "POST", `/requests/${request.id}/assign`, {
      userId: "alice",
    });
    expect(
      (await s.call(s.alice, "GET", "/requests?view=mine")).json,
    ).toHaveLength(1);
  });

  it("versions the instructions without rewriting history", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    const res = await s.call(
      s.carol,
      "POST",
      `/requests/${request.id}/instructions`,
      {
        text: "Say it twice, slowly.",
      },
    );
    expect(res.json.version).toBe(2);
    const view = (await s.call(s.carol, "GET", "/requests?view=all")).json[0];
    expect(view.instructions.version).toBe(2);
    expect(
      view.instructionHistory.map((i: { text: string }) => i.text),
    ).toEqual(["Say it once, calmly.", "Say it twice, slowly."]);
  });
});

describe("sign-in is required everywhere except health", () => {
  it("answers 401 to every protected route without a session", async () => {
    const s = await setup();
    const routes: [string, string][] = [
      ["GET", "/targets"],
      ["POST", "/targets"],
      ["GET", "/requests"],
      ["POST", "/requests"],
      ["POST", "/requests/x/claim"],
      ["DELETE", "/requests/x/claim"],
      ["DELETE", "/requests/x/claims/y"],
      ["POST", "/requests/x/assign"],
      ["POST", "/requests/x/instructions"],
      ["POST", "/requests/x/takes"],
      ["GET", "/takes/mine"],
      ["GET", "/takes"],
      ["GET", "/takes/x/audio"],
      ["POST", "/takes/x/decision"],
      ["GET", "/agreement"],
      ["POST", "/agreement/accept"],
      ["PUT", "/agreement"],
      ["POST", "/reports"],
      ["GET", "/reports"],
      ["POST", "/reports/x/handled"],
      ["GET", "/reports/groups"],
      ["GET", "/invitations"],
      ["POST", "/invitations"],
      ["DELETE", "/invitations/x"],
    ];
    for (const [method, path] of routes) {
      expect(
        (await s.call(null, method, path)).status,
        `${method} ${path}`,
      ).toBe(401);
    }
    expect((await s.call(null, "GET", "/health")).status).toBe(200);
  });
});
