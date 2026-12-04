import { describe, expect, it } from "vitest";
import { setup } from "./helpers.js";

describe("invitation enforcement", () => {
  it("rejects sign-in by an email with no invitation and creates no user", async () => {
    const { ctx, requestLink, verify } = await setup();
    const token = await requestLink("stranger@example.test");
    await expect(verify(token)).rejects.toThrow(/NO_VALID_INVITATION/);
    expect(
      await ctx.adapter.findOne({
        model: "user",
        where: [{ field: "email", value: "stranger@example.test" }],
      }),
    ).toBeNull();
  });

  it("accepts an invited email, applies the invited role, and single-uses the invitation", async () => {
    const { ctx, invite, requestLink, verify } = await setup();
    await invite("Volunteer@Example.test", "curator");
    const token = await requestLink("volunteer@example.test");
    const result = await verify(token);
    expect(result.headers.get("set-cookie")).toContain("session_token");
    const user = await ctx.adapter.findOne<{ role: string; email: string }>({
      model: "user",
      where: [{ field: "email", value: "volunteer@example.test" }],
    });
    expect(user?.role).toBe("curator");
    const invitation = await ctx.adapter.findOne<{ usedAt?: Date }>({
      model: "invitation",
      where: [{ field: "email", value: "volunteer@example.test" }],
    });
    expect(invitation?.usedAt).toBeTruthy();
  });

  it("rejects an expired invitation", async () => {
    const { invite, requestLink, verify } = await setup();
    await invite("late@example.test", "contributor", -1000);
    const token = await requestLink("late@example.test");
    await expect(verify(token)).rejects.toThrow(/NO_VALID_INVITATION/);
  });
});

describe("re-invitation", () => {
  it("accepts a fresh invitation when older used or expired ones exist for the email", async () => {
    const { ctx, invite, requestLink, verify } = await setup();
    for (let i = 0; i < 6; i++) {
      await invite("again@example.test", "contributor", -1000); // expired
    }
    await ctx.adapter.create({
      model: "invitation",
      data: {
        email: "again@example.test",
        role: "contributor",
        expiresAt: new Date(Date.now() + 60_000),
        usedAt: new Date(),
      },
    });
    await invite("again@example.test", "curator"); // the valid, newest one
    const token = await requestLink("again@example.test");
    await expect(verify(token)).resolves.toBeDefined();
    const user = await ctx.adapter.findOne<{ role: string }>({
      model: "user",
      where: [{ field: "email", value: "again@example.test" }],
    });
    expect(user?.role).toBe("curator");
  });
});
