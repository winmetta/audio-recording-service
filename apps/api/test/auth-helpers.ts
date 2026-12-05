import { betterAuthPort, createAuth, memoryAuthDatabase } from "../src/auth.js";
import { createApp } from "../src/app.js";
import { createMemoryBlobStore } from "../src/fs-blob-store.js";
import { createMemoryStore } from "../src/memory-store.js";
import type { Invitation, Role } from "../src/domain.js";

// Better Auth keeps its rate-limit counters in module memory shared by every
// instance, so each test request needs an address no earlier test used.
let ip = 0;

export const WEB = "http://localhost:5173";
const NOW = new Date("2026-12-04T12:00:00Z");

/** The real Better Auth (memory database) behind the real API, with captured email. */
export async function setupAuth() {
  const store = createMemoryStore();
  const sent: { email: string; url: string }[] = [];
  let clock = NOW;
  const auth = createAuth({
    store,
    database: memoryAuthDatabase(),
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: "http://127.0.0.1:8787",
    trustedOrigins: [WEB],
    sendSignInLink: (email, url) => void sent.push({ email, url }),
    now: () => clock,
  });
  let n = 0;
  const app = createApp({
    auth: betterAuthPort(auth),
    authHandler: auth.handler,
    trustedOrigins: [WEB],
    store,
    blobs: createMemoryBlobStore(),
    now: () => clock,
    newId: () => `id-${++n}`,
  });

  async function invite(
    email: string,
    role: Role,
    over: Partial<Invitation> = {},
  ) {
    await store.putInvitation({
      id: `inv-${++n}`,
      email,
      role,
      createdBy: "bootstrap",
      createdAt: clock.toISOString(),
      expiresAt: new Date(clock.getTime() + 86_400_000).toISOString(),
      ...over,
    });
  }

  const request = (path: string, init: RequestInit & { ip?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has("origin")) headers.set("origin", WEB);
    headers.set("x-forwarded-for", init.ip ?? `10.0.0.${++ip}`);
    return app.request(path, { ...init, headers });
  };

  const requestLink = (email: string, ipAddress?: string) =>
    request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
      ip: ipAddress,
    });

  /** Signs in through the emailed link; returns a Cookie header, or null when it failed. */
  async function signIn(email: string): Promise<string | null> {
    const before = sent.length;
    await requestLink(email);
    const link = sent[before];
    if (!link) return null;
    const url = new URL(link.url);
    const res = await request(url.pathname + url.search);
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    return cookie.includes("session_token") ? cookie : null;
  }

  const as = (cookie: string | null, path: string, init: RequestInit = {}) =>
    request(path, {
      ...init,
      headers: { ...(cookie ? { cookie } : {}), ...(init.headers as object) },
    });

  return {
    app,
    auth,
    store,
    sent,
    invite,
    request,
    requestLink,
    signIn,
    as,
    advance: (ms: number) => void (clock = new Date(clock.getTime() + ms)),
  };
}
