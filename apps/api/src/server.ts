import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { roles, type Principal, type Role } from "./domain.js";
import { createFsBlobStore } from "./fs-blob-store.js";
import { createMemoryStore } from "./memory-store.js";
import type { AuthPort } from "./ports.js";

/**
 * Local development only. It trusts two request headers, so it must never run
 * anywhere but a developer's own machine: the server refuses to start unless
 * DEV_AUTH=1 is set and it only listens on loopback. Production uses Better
 * Auth (a later slice).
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

if (process.env.DEV_AUTH !== "1") {
  console.error(
    "Refusing to start: set DEV_AUTH=1 to run the local API with header-based dev auth.",
  );
  process.exit(1);
}

const store = createMemoryStore();
await store.putAgreement({
  version: "draft-0",
  textKey: "agreement.draft",
  publishedAt: new Date().toISOString(),
});
const app = createApp({
  auth: devAuth,
  store,
  blobs: createFsBlobStore("data/blobs"),
});
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(
    `API on http://127.0.0.1:${port} (dev auth, in-memory data, blobs in data/blobs)`,
  );
});
