import { describe, expect, it } from "vitest";
import { inviteFirst } from "../src/seed.js";
import { setupAuth } from "./auth-helpers.js";

const json = { "content-type": "application/json" };

describe("invitation-gated sign-in (real Better Auth)", () => {
  it("sends no email to an uninvited address and cannot sign in", async () => {
    const s = await setupAuth();
    const res = await s.requestLink("stranger@example.test");
    // Same answer as for an invited address, so the form reveals nothing.
    expect(res.status).toBe(200);
    expect(s.sent).toHaveLength(0);
    expect(await s.signIn("stranger@example.test")).toBeNull();
    expect((await s.as(null, "/requests")).status).toBe(401);
  });

  it("signs an invited person in with the invited role", async () => {
    const s = await setupAuth();
    await s.invite("carol@example.test", "curator");
    const cookie = await s.signIn("Carol@Example.test");
    expect(cookie).toBeTruthy();
    // A curator may list all requests; a contributor may not.
    expect((await s.as(cookie, "/requests?view=all")).status).toBe(200);
    expect((await s.as(cookie, "/invitations")).status).toBe(403);
  });

  it("uses an invitation once, even under concurrent sign-ins", async () => {
    const s = await setupAuth();
    await s.invite("race@example.test", "contributor");
    const at = new Date("2026-12-04T12:00:00Z").toISOString();
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        s.store.consumeInvitation("race@example.test", at),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("sends no link for an expired or cancelled invitation", async () => {
    const s = await setupAuth();
    await s.invite("late@example.test", "contributor");
    s.advance(2 * 86_400_000);
    expect(await s.signIn("late@example.test")).toBeNull();
    await s.invite("gone@example.test", "contributor", {
      cancelledAt: "2026-12-04T12:00:00Z",
    });
    expect(await s.signIn("gone@example.test")).toBeNull();
  });

  it("lets an existing user sign in again with no new invitation", async () => {
    const s = await setupAuth();
    await s.invite("again@example.test", "contributor");
    expect(await s.signIn("again@example.test")).toBeTruthy();
    expect(await s.signIn("again@example.test")).toBeTruthy();
  });

  it("rejects a forged or unknown session cookie", async () => {
    const s = await setupAuth();
    const bad = "better-auth.session_token=forged.value";
    expect((await s.as(bad, "/requests")).status).toBe(401);
  });

  it("takes a role change at the next request, not at the next sign-in", async () => {
    const s = await setupAuth();
    await s.invite("promo@example.test", "curator");
    const cookie = await s.signIn("promo@example.test");
    expect((await s.as(cookie, "/requests?view=all")).status).toBe(200);
    const ctx = await s.auth.$context;
    const user =
      await ctx.internalAdapter.findUserByEmail("promo@example.test");
    await ctx.internalAdapter.updateUser(user!.user.id, {
      role: "contributor",
    });
    expect((await s.as(cookie, "/requests?view=all")).status).toBe(403);
  });
});

describe("admin invitations", () => {
  it("is admin only, and the invitee can then sign in", async () => {
    const s = await setupAuth();
    await s.invite("root@example.test", "admin");
    await s.invite("cur@example.test", "curator");
    const admin = await s.signIn("root@example.test");
    const curator = await s.signIn("cur@example.test");
    const body = JSON.stringify({
      email: "New@Example.test",
      role: "contributor",
    });
    const post = (cookie: string | null) =>
      s.as(cookie, "/invitations", { method: "POST", headers: json, body });
    expect((await post(null)).status).toBe(401);
    expect((await post(curator)).status).toBe(403);
    const created = await post(admin);
    expect(created.status).toBe(201);
    expect((await created.json()).email).toBe("new@example.test");
    expect(await s.signIn("new@example.test")).toBeTruthy();
  });

  it("cancels an invitation and rejects bad input", async () => {
    const s = await setupAuth();
    await s.invite("root@example.test", "admin");
    const admin = await s.signIn("root@example.test");
    const created = await s.as(admin, "/invitations", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ email: "x@example.test", role: "curator" }),
    });
    const { id } = await created.json();
    expect(
      (await s.as(admin, `/invitations/${id}`, { method: "DELETE" })).status,
    ).toBe(204);
    expect(
      (await s.as(admin, `/invitations/${id}`, { method: "DELETE" })).status,
    ).toBe(404);
    expect(await s.signIn("x@example.test")).toBeNull();
    const bad = await s.as(admin, "/invitations", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ email: "not-an-email", role: "owner" }),
    });
    expect(bad.status).toBe(400);
  });
});

describe("Better Auth endpoints that could bypass the role rules", () => {
  it("has no admin-plugin endpoints, so an admin cannot change roles or impersonate", async () => {
    const s = await setupAuth();
    await s.invite("root@example.test", "admin");
    const admin = await s.signIn("root@example.test");
    expect(admin).toBeTruthy();
    for (const path of [
      "set-role",
      "impersonate-user",
      "ban-user",
      "remove-user",
    ]) {
      const res = await s.as(admin, `/api/auth/admin/${path}`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({ userId: "x", role: "curator" }),
      });
      expect(res.status, path).toBe(404);
    }
  });

  it("ignores a role sent by the user when updating their own profile", async () => {
    const s = await setupAuth();
    await s.invite("alice@example.test", "contributor");
    const cookie = await s.signIn("alice@example.test");
    await s.as(cookie, "/api/auth/update-user", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ name: "Alice", role: "admin" }),
    });
    expect((await s.as(cookie, "/invitations")).status).toBe(403);
    const ctx = await s.auth.$context;
    const found =
      await ctx.internalAdapter.findUserByEmail("alice@example.test");
    expect((found!.user as { role?: string }).role).toBe("contributor");
  });
});

describe("cross-site and abuse protection", () => {
  it("refuses a state-changing request from another origin, even with a valid session", async () => {
    const s = await setupAuth();
    await s.invite("alice@example.test", "contributor");
    const cookie = await s.signIn("alice@example.test");
    const report = {
      kind: "problem",
      message: "x",
      appVersion: "1",
      browser: "chrome",
      sentAt: "2026-12-04T12:00:00Z",
    };
    const send = (origin: string) =>
      s.as(cookie, "/reports", {
        method: "POST",
        headers: { ...json, origin },
        body: JSON.stringify(report),
      });
    expect((await send("https://evil.example")).status).toBe(403);
    expect((await send("http://localhost:5173")).status).toBe(201);
  });

  it("refuses a sign-in request from another origin", async () => {
    const s = await setupAuth();
    await s.invite("alice@example.test", "contributor");
    const res = await s.request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { ...json, origin: "https://evil.example" },
      body: JSON.stringify({ email: "alice@example.test" }),
    });
    expect(res.status).toBe(403);
    expect(s.sent).toHaveLength(0);
  });

  it("limits sign-in link requests per client address", async () => {
    const s = await setupAuth();
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) {
      codes.push((await s.requestLink("a@example.test", "203.0.113.9")).status);
    }
    expect(codes.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(codes.slice(5)).toEqual([429, 429]);
    // Another address is not affected.
    expect((await s.requestLink("a@example.test", "203.0.113.10")).status).toBe(
      200,
    );
  });
});

it("renews a configured bootstrap invite before open sign-in can assign contributor", async () => {
  const email = "first-admin@example.test";
  const s = await setupAuth({
    openSignIn: true,
    async refreshBootstrapInvite(address, now): Promise<boolean> {
      if (address !== email) return false;
      await inviteFirst(s.store, address, "admin", now);
      return true;
    },
  });
  await inviteFirst(s.store, email, "admin", new Date("2026-12-01T00:00:00Z"));
  const cookie = await s.signIn(email);
  expect((await s.as(cookie, "/invitations")).status).toBe(200);
});
