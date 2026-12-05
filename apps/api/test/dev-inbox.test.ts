import { describe, expect, it } from "vitest";
import { setupAuth } from "./auth-helpers.js";

describe("dev inbox", () => {
  it("shows the sign-in email with its subject, body and a link that signs in", async () => {
    const s = await setupAuth();
    await s.invite("alice@example.test", "contributor");
    await s.requestLink("Alice@Example.test");

    const res = await s.request("/dev/inbox");
    expect(res.status).toBe(200);
    const emails = await res.json();
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({
      to: "alice@example.test",
      subject: "Your Win Metta sign-in link",
      sentAt: "2026-12-04T12:00:00.000Z",
    });
    expect(emails[0].text).toContain("expires in 5 minutes");
    expect(emails[0].links).toHaveLength(1);
    expect(emails[0].text).toContain(emails[0].links[0]);

    // Clicking the link is the sign-in.
    const url = new URL(emails[0].links[0]);
    const verify = await s.request(url.pathname + url.search);
    const cookie = verify.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect((await s.as(cookie, "/requests?view=mine")).status).toBe(200);
  });

  it("lists newest first and can be cleared", async () => {
    const s = await setupAuth();
    await s.invite("a@example.test", "contributor");
    await s.invite("b@example.test", "contributor");
    await s.requestLink("a@example.test");
    s.advance(1000);
    await s.requestLink("b@example.test");
    const emails = await (await s.request("/dev/inbox")).json();
    expect(emails.map((e: { to: string }) => e.to)).toEqual([
      "b@example.test",
      "a@example.test",
    ]);
    expect((await s.request("/dev/inbox", { method: "DELETE" })).status).toBe(
      204,
    );
    expect(await (await s.request("/dev/inbox")).json()).toEqual([]);
  });

  it("holds no email for an address that was never invited", async () => {
    const s = await setupAuth();
    await s.requestLink("stranger@example.test");
    expect(await (await s.request("/dev/inbox")).json()).toEqual([]);
  });

  it("is not mounted unless the server turns it on", async () => {
    const s = await setupAuth({ devInbox: false });
    await s.invite("alice@example.test", "contributor");
    await s.requestLink("alice@example.test");
    // Falls through to the sign-in check: nothing is readable without a session.
    expect((await s.request("/dev/inbox")).status).toBe(401);
    expect((await s.request("/dev/inbox", { method: "DELETE" })).status).toBe(
      401,
    );
  });
});

describe("open sign-in (local runs only)", () => {
  it("lets any address ask for a link and sign in as a contributor", async () => {
    const s = await setupAuth({ openSignIn: true });
    const cookie = await s.signIn("anyone@example.test");
    expect(cookie).toBeTruthy();
    const emails = await (await s.request("/dev/inbox")).json();
    expect(emails.map((e: { to: string }) => e.to)).toEqual([
      "anyone@example.test",
    ]);
    // Contributor rights only: no curator or admin routes.
    expect((await s.as(cookie, "/requests?view=mine")).status).toBe(200);
    expect((await s.as(cookie, "/requests?view=all")).status).toBe(403);
    expect((await s.as(cookie, "/invitations")).status).toBe(403);
  });

  it("keeps the role of an address that was invited", async () => {
    const s = await setupAuth({ openSignIn: true });
    await s.invite("boss@example.test", "admin");
    const cookie = await s.signIn("boss@example.test");
    expect((await s.as(cookie, "/invitations")).status).toBe(200);
  });

  it("does not lock a developer out after five sign-in requests", async () => {
    const s = await setupAuth({ openSignIn: true });
    const codes: number[] = [];
    for (let i = 0; i < 8; i++) {
      codes.push(
        (await s.requestLink("dev@example.test", "198.51.100.7")).status,
      );
    }
    expect(codes).toEqual(Array(8).fill(200));
  });

  it("is off unless turned on", async () => {
    const s = await setupAuth();
    expect(await s.signIn("anyone@example.test")).toBeNull();
    expect(await (await s.request("/dev/inbox")).json()).toEqual([]);
  });
});
