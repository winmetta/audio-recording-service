import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { betterAuthPort, createAuth, memoryAuthDatabase } from "./auth.js";
import { normalizeEmail, roles, type Principal, type Role } from "./domain.js";
import { createFsBlobStore } from "./fs-blob-store.js";
import { createMemoryStore } from "./memory-store.js";
import type { AuthPort, Deps } from "./ports.js";

/**
 * Local development only. It trusts two request headers, so it must never run
 * anywhere but a developer's own machine. The server starts in one of two
 * local modes: DEV_AUTH=1 (this header auth) or Better Auth with an in-memory
 * database (BETTER_AUTH_SECRET set). Both listen on loopback only.
 */
const devAuth: AuthPort = {
  async authenticate(headers) {
    const userId = headers.get("x-dev-user");
    if (!userId) return null;
    const requested = (headers.get("x-dev-roles") ?? "contributor").split(",");
    const granted = requested.filter((r): r is Role =>
      (roles as readonly string[]).includes(r),
    );
    const principal: Principal = { userId, roles: granted };
    return principal;
  },
};

const devMode = process.env.DEV_AUTH === "1";
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:5173";
const port = Number(process.env.PORT ?? 8787);
const apiUrl = process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`;
const secret = process.env.BETTER_AUTH_SECRET ?? "";

if (!devMode && secret.length < 32) {
  console.error(
    "Refusing to start. Set DEV_AUTH=1 for header-based dev auth, or set\n" +
      "BETTER_AUTH_SECRET (at least 32 characters) to use Better Auth sign-in.",
  );
  process.exit(1);
}

const store = createMemoryStore();
await store.putAgreement({
  version: "draft-0",
  textKey: "agreement.draft",
  publishedAt: new Date().toISOString(),
});

let deps: Deps = {
  auth: devAuth,
  store,
  blobs: createFsBlobStore("data/blobs"),
};
let mode = "dev auth";
if (!devMode) {
  const auth = createAuth({
    store,
    database: memoryAuthDatabase(),
    secret,
    baseURL: apiUrl,
    trustedOrigins: [webOrigin],
    // Local email capture: the link is printed here, not mailed. Real email
    // delivery is a later slice. Never run this mode on a shared host.
    sendSignInLink: (email, url) =>
      console.log(`Sign-in link for ${email}: ${url}`),
  });
  const first = process.env.BOOTSTRAP_ADMIN_EMAIL;
  if (first) {
    const created = new Date();
    await store.putInvitation({
      id: crypto.randomUUID(),
      email: normalizeEmail(first),
      role: "admin",
      createdBy: "bootstrap",
      createdAt: created.toISOString(),
      expiresAt: new Date(
        created.getTime() + 24 * 60 * 60 * 1000,
      ).toISOString(),
    });
  }
  deps = {
    ...deps,
    auth: betterAuthPort(auth),
    authHandler: auth.handler,
    trustedOrigins: [webOrigin],
  };
  mode = "Better Auth, memory sessions";
}
const app = createApp(deps);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(
    `API on http://127.0.0.1:${port} (${mode}, in-memory data, blobs in data/blobs)`,
  );
});
