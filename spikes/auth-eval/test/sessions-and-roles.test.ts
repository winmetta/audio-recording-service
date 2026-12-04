import { describe, expect, it } from "vitest";
import { cookieFrom, setup } from "./helpers.js";

const roleOf = (session: { user: object } | null) =>
  (session?.user as { role?: string } | undefined)?.role;

async function signInAs(
  s: Awaited<ReturnType<typeof setup>>,
  email: string,
  role: string,
) {
  await s.invite(email, role);
  const token = await s.requestLink(email);
  const res = await s.verify(token);
  return cookieFrom(res.headers);
}

describe("magic link", () => {
  it("mints at most one session when the same token is verified concurrently", async () => {
    const s = await setup();
    await s.invite("racer@example.test");
    const token = await s.requestLink("racer@example.test");
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => s.verify(token)),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(1);
    const user = await s.ctx.adapter.findOne<{ id: string }>({
      model: "user",
      where: [{ field: "email", value: "racer@example.test" }],
    });
    const sessions = await s.ctx.adapter.findMany({
      model: "session",
      where: [{ field: "userId", value: user!.id }],
    });
    expect(sessions).toHaveLength(1);
  });

  it("cannot reuse a consumed token", async () => {
    const s = await setup();
    await s.invite("once@example.test");
    const token = await s.requestLink("once@example.test");
    await s.verify(token);
    await expect(s.verify(token)).rejects.toThrow();
  });
});

describe("sessions", () => {
  it("expires a session after expiresIn", async () => {
    const s = await setup(2);
    const cookie = await signInAs(s, "short@example.test", "contributor");
    expect(await s.auth.api.getSession({ headers: cookie })).not.toBeNull();
    await new Promise((r) => setTimeout(r, 3000));
    expect(await s.auth.api.getSession({ headers: cookie })).toBeNull();
  });
});

describe("admin actions take effect immediately", () => {
  it("a role change is visible on the next request", async () => {
    const s = await setup();
    const adminCookie = await signInAs(s, "boss@example.test", "admin");
    const userCookie = await signInAs(s, "vol@example.test", "contributor");
    const me = await s.auth.api.getSession({ headers: userCookie });
    expect(roleOf(me)).toBe("contributor");
    await s.auth.api.setRole({
      body: { userId: me!.user.id, role: "curator" },
      headers: adminCookie,
    });
    const after = await s.auth.api.getSession({ headers: userCookie });
    expect(roleOf(after)).toBe("curator");
  });

  it("supports Admin plus one recording role", async () => {
    const s = await setup();
    const adminCookie = await signInAs(s, "boss2@example.test", "admin");
    const userCookie = await signInAs(s, "vol2@example.test", "contributor");
    const me = await s.auth.api.getSession({ headers: userCookie });
    await s.auth.api.setRole({
      body: { userId: me!.user.id, role: ["admin", "curator"] },
      headers: adminCookie,
    });
    const after = await s.auth.api.getSession({ headers: userCookie });
    expect(roleOf(after)).toBe("admin,curator");
  });

  it("disabling an account ends its session at once and blocks new sign-in", async () => {
    const s = await setup();
    const adminCookie = await signInAs(s, "boss3@example.test", "admin");
    const userCookie = await signInAs(s, "vol3@example.test", "contributor");
    const me = await s.auth.api.getSession({ headers: userCookie });
    await s.auth.api.banUser({
      body: { userId: me!.user.id },
      headers: adminCookie,
    });
    expect(await s.auth.api.getSession({ headers: userCookie })).toBeNull();
    const token = await s.requestLink("vol3@example.test");
    await expect(s.verify(token)).rejects.toThrow();
    await s.auth.api.unbanUser({
      body: { userId: me!.user.id },
      headers: adminCookie,
    });
    const token2 = await s.requestLink("vol3@example.test");
    await expect(s.verify(token2)).resolves.toBeDefined();
  });

  it("a non-admin cannot change roles", async () => {
    const s = await setup();
    const cookie = await signInAs(s, "sneaky@example.test", "curator");
    const me = await s.auth.api.getSession({ headers: cookie });
    await expect(
      s.auth.api.setRole({
        body: { userId: me!.user.id, role: "admin" },
        headers: cookie,
      }),
    ).rejects.toThrow();
  });
});

describe("role names", () => {
  it("rejects a role that does not exist", async () => {
    const s = await setup();
    const adminCookie = await signInAs(s, "boss4@example.test", "admin");
    const userCookie = await signInAs(s, "vol4@example.test", "contributor");
    const me = await s.auth.api.getSession({ headers: userCookie });
    await expect(
      s.auth.api.setRole({
        body: { userId: me!.user.id, role: "superuser" as "admin" },
        headers: adminCookie,
      }),
    ).rejects.toThrow();
  });
});

describe("admin user list", () => {
  // Finding: Better Auth's admin listUsers is a scan-shaped query. With the
  // adapter's default no-scan policy it does not fail loudly: it returns an
  // empty list although users exist, so an admin screen built on it would look
  // empty. It needs its own access pattern (or unsafeAllowScan on a table known
  // to stay small).
  it("silently returns no users under the default no-scan policy", async () => {
    const s = await setup();
    const adminCookie = await signInAs(s, "boss5@example.test", "admin");
    await signInAs(s, "other@example.test", "contributor");
    const list = await s.auth.api.listUsers({
      query: {},
      headers: adminCookie,
    });
    expect(list.total).toBe(0);
    expect(list.users).toEqual([]);
  });
});
