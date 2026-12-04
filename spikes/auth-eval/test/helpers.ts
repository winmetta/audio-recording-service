import { randomUUID } from "node:crypto";
import { createAuth, normalizeEmail, type SentLink } from "../src/auth.js";
import { createAuthTable, localDocumentClient } from "../src/dynamo.js";

export const headers = () => new Headers({ origin: "http://localhost:3000" });

export async function setup(
  sessionExpiresInSeconds?: number,
  mockOidcUrl?: string,
) {
  const client = localDocumentClient();
  const tableName = `auth-eval-${randomUUID()}`;
  await createAuthTable(client, tableName);
  const sentLinks: SentLink[] = [];
  const auth = createAuth({
    tableName,
    client,
    sentLinks,
    sessionExpiresInSeconds,
    mockOidcUrl,
  });
  const ctx = await auth.$context;

  async function invite(email: string, role = "contributor", ttlMs = 60_000) {
    await ctx.adapter.create({
      model: "invitation",
      data: {
        email: normalizeEmail(email),
        role,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });
  }

  /** Requests a link and returns the captured token (the local email capture). */
  async function requestLink(email: string): Promise<string> {
    const before = sentLinks.length;
    await auth.api.signInMagicLink({ body: { email }, headers: headers() });
    const sent = sentLinks[before];
    if (!sent) throw new Error("no link captured");
    return sent.token;
  }

  async function verify(token: string) {
    return auth.api.magicLinkVerify({
      query: { token },
      headers: headers(),
      returnHeaders: true,
    });
  }

  /** Runs the whole OAuth round trip against the mock provider. */
  async function signInWithMock(): Promise<{
    ok: boolean;
    location: string;
    cookies: Headers;
  }> {
    const start = await auth.api.signInSocial({
      body: { provider: "mock", callbackURL: "http://localhost:3000/done" },
      headers: headers(),
      returnHeaders: true,
    });
    const authorize = await fetch(start.response.url!, { redirect: "manual" });
    const callback = authorize.headers.get("location")!;
    const stateCookies = cookieFrom(start.headers);
    const res = await auth.handler(
      new Request(callback, { headers: stateCookies }),
    );
    const location = res.headers.get("location") ?? "";
    return {
      ok:
        res.headers.getSetCookie().some((c) => c.includes("session_token")) &&
        !location.includes("error="),
      location,
      cookies: cookieFrom(res.headers),
    };
  }

  return { auth, ctx, sentLinks, invite, requestLink, verify, signInWithMock };
}

/** Extracts a Cookie request header from a sign-in response's Set-Cookie. */
export function cookieFrom(responseHeaders: Headers): Headers {
  const cookies = responseHeaders
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return new Headers({ origin: "http://localhost:3000", cookie: cookies });
}
