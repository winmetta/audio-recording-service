import { createServer, type Server } from "node:http";

export interface MockProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
}

/** A tiny OIDC-like provider with synthetic profiles; stands in for Google. */
export async function startMockOidc() {
  let profile: MockProfile = {
    sub: "mock-sub-1",
    email: "nobody@example.test",
    email_verified: true,
    name: "Mock User",
  };
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/authorize") {
      const redirect = new URL(url.searchParams.get("redirect_uri") ?? "");
      redirect.searchParams.set("code", "mock-code");
      redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
      res.writeHead(302, { location: redirect.toString() }).end();
    } else if (url.pathname === "/token") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          access_token: "mock-token",
          token_type: "Bearer",
          expires_in: 3600,
        }),
      );
    } else if (url.pathname === "/userinfo") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: profile.sub, ...profile }));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    setProfile: (p: Partial<MockProfile>) => {
      profile = { ...profile, ...p };
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
