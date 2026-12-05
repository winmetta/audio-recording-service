import { Hono } from "hono";
import { agreementRoutes } from "./routes-agreement.js";
import { reportRoutes } from "./routes-reports.js";
import { requestRoutes } from "./routes-requests.js";
import { takeRoutes } from "./routes-takes.js";
import { requireUser, withDeps, type Env } from "./http.js";
import type { Deps } from "./ports.js";

export function createApp(deps: Deps) {
  const app = new Hono<Env>();
  app.use("*", withDeps(deps));
  // Public routes go here, before the sign-in check below.
  app.get("/health", (c) => c.json({ ok: true }));
  // Everything registered after this line needs a signed-in user.
  app.use("*", requireUser);
  app.route("/", requestRoutes);
  app.route("/", agreementRoutes);
  app.route("/", takeRoutes);
  app.route("/", reportRoutes);
  app.onError((error, c) => {
    // Never echo internals to the client; the id lets an admin find the log line.
    const id = crypto.randomUUID();
    console.error("unhandled error", id, error);
    return c.json({ error: "internal", id }, 500);
  });
  return app;
}
