import { describe, expect, it } from "vitest";
import { userNameProblem } from "../src/user-names.js";
import { setup, WEBM } from "./helpers.js";

describe("profile", () => {
  it("starts with a neutral user name that stays the same", async () => {
    const { call, alice, bob } = await setup();
    const first = await call(alice, "GET", "/profile");
    expect(first.json.fullName).toBe("");
    expect(first.json.userName).toMatch(/^volunteer-[2-9a-z]{5}$/);
    expect(first.json.userName).not.toContain("alice");
    expect((await call(alice, "GET", "/profile")).json).toEqual(first.json);
    expect((await call(bob, "GET", "/profile")).json.userName).not.toBe(
      first.json.userName,
    );
  });

  it("needs a signed-in user", async () => {
    const { call } = await setup();
    expect((await call(null, "GET", "/profile")).status).toBe(401);
  });

  it("saves, keeps names unique ignoring case, and frees the old one", async () => {
    const { call, alice, bob } = await setup();
    const save = (user: typeof alice, userName: string) =>
      call(user, "PUT", "/profile", { fullName: " Sample Name ", userName });

    expect((await save(alice, "River.Stone")).json).toEqual({
      fullName: "Sample Name",
      userName: "River.Stone",
    });
    const taken = await save(bob, "river.stone");
    expect(taken.status).toBe(409);
    expect(taken.json.error).toBe("user-name-taken");
    expect(taken.json.suggestions).toHaveLength(2);
    // The owner may change the case, then move to another name.
    expect((await save(alice, "river.stone")).status).toBe(200);
    expect((await save(alice, "hill-path")).status).toBe(200);
    expect((await save(bob, "river.stone")).status).toBe(200);
  });

  it("checks a name as it is typed", async () => {
    const { call, alice, bob } = await setup();
    await call(alice, "PUT", "/profile", {
      fullName: "A",
      userName: "lotus",
    });
    const check = async (user: typeof alice, value: string) =>
      (await call(user, "GET", `/profile/user-name?value=${value}`)).json;
    expect(await check(alice, "Lotus")).toEqual({ available: true });
    expect((await check(bob, "Lotus")).reason).toBe("taken");
    expect((await check(bob, "ab")).reason).toBe("invalid");
    expect((await check(bob, "Win.Metta1")).reason).toBe("reserved");
  });

  it("refuses bad names and a missing full name", async () => {
    const { call, alice } = await setup();
    for (const [body, error] of [
      [{ fullName: "A", userName: "has space" }, "user-name-invalid"],
      [{ fullName: "A", userName: "admin" }, "user-name-reserved"],
      [{ fullName: "  ", userName: "fine-name" }, "invalid-request"],
    ] as const) {
      const res = await call(alice, "PUT", "/profile", body);
      expect(res.status).toBe(400);
      expect(res.json.error).toBe(error);
    }
    expect(userNameProblem("a".repeat(31))).toBe("invalid");
    expect(userNameProblem("supporter")).toBeNull();
  });

  it("shows curators the user name, never the full name", async () => {
    const { call, alice, carol, makeRequest, accept } = await setup();
    await call(alice, "PUT", "/profile", {
      fullName: "Private Fullname",
      userName: "quiet-bell",
    });
    const { request } = await makeRequest();
    await accept(alice);
    await call(alice, "POST", `/requests/${request.id}/claim`);
    await call(alice, "POST", `/requests/${request.id}/takes`, WEBM, {
      "content-type": "audio/webm",
      "x-duration-ms": "1200",
      "idempotency-key": "k1",
    });

    const managed = await call(carol, "GET", "/requests?view=all");
    expect(managed.json[0].userNames).toEqual({ alice: "quiet-bell" });
    const queue = await call(carol, "GET", "/takes");
    expect(queue.json[0].userName).toBe("quiet-bell");
    expect(JSON.stringify([managed.json, queue.json])).not.toContain(
      "Private Fullname",
    );
    const available = await call(alice, "GET", "/requests?view=mine");
    expect(available.json[0].userNames).toBeUndefined();
  });
});
