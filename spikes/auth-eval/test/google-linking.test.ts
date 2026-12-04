import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setup } from "./helpers.js";
import { startMockOidc } from "./mock-oidc.js";

let oidc: Awaited<ReturnType<typeof startMockOidc>>;
beforeAll(async () => {
  oidc = await startMockOidc();
});
afterAll(async () => {
  await oidc.close();
});

describe("Google-style sign-in (mock provider, synthetic profiles)", () => {
  it("rejects a verified provider identity that has no invitation", async () => {
    const s = await setup(undefined, oidc.url);
    oidc.setProfile({
      sub: "g-1",
      email: "uninvited@example.test",
      email_verified: true,
    });
    const result = await s.signInWithMock();
    expect(result.ok).toBe(false);
    expect(
      await s.ctx.adapter.findOne({
        model: "user",
        where: [{ field: "email", value: "uninvited@example.test" }],
      }),
    ).toBeNull();
  });

  it("creates the invited user with the invited role", async () => {
    const s = await setup(undefined, oidc.url);
    await s.invite("guest@example.test", "curator");
    oidc.setProfile({
      sub: "g-2",
      email: "Guest@Example.test",
      email_verified: true,
    });
    const result = await s.signInWithMock();
    expect(result.ok).toBe(true);
    const user = await s.ctx.adapter.findOne<{ role: string }>({
      model: "user",
      where: [{ field: "email", value: "guest@example.test" }],
    });
    expect(user?.role).toBe("curator");
  });

  it("links the provider to an existing email-link user instead of creating a second user", async () => {
    const s = await setup(undefined, oidc.url);
    await s.invite("both@example.test");
    await s.verify(await s.requestLink("both@example.test"));
    oidc.setProfile({
      sub: "g-3",
      email: "both@example.test",
      email_verified: true,
    });
    const result = await s.signInWithMock();
    expect(result.ok).toBe(true);
    const users = await s.ctx.adapter.findMany({
      model: "user",
      where: [{ field: "email", value: "both@example.test" }],
    });
    expect(users).toHaveLength(1);
    const accounts = await s.ctx.adapter.findMany({
      model: "account",
      where: [{ field: "userId", value: (users[0] as { id: string }).id }],
    });
    // Magic-link sign-in creates no account row; the provider adds exactly one.
    expect(
      accounts.map((a) => (a as { providerId: string }).providerId),
    ).toEqual(["mock"]);
  });

  it("does not link or sign in when the provider says the email is unverified", async () => {
    const s = await setup(undefined, oidc.url);
    await s.invite("victim@example.test");
    await s.verify(await s.requestLink("victim@example.test"));
    oidc.setProfile({
      sub: "g-attacker",
      email: "victim@example.test",
      email_verified: false,
    });
    const result = await s.signInWithMock();
    expect(result.ok).toBe(false);
    expect(result.location).toContain("error=");
    const victim = await s.ctx.adapter.findOne<{ id: string }>({
      model: "user",
      where: [{ field: "email", value: "victim@example.test" }],
    });
    const accounts = await s.ctx.adapter.findMany({
      model: "account",
      where: [{ field: "userId", value: victim!.id }],
    });
    expect(accounts).toHaveLength(0);
  });
});
