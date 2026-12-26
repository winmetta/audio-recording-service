import { Hono } from "hono";
import { agreementRoutes } from "./routes-agreement.js";
import { profileRoutes } from "./routes-profile.js";
import { reportRoutes } from "./routes-reports.js";
import { requestRoutes } from "./routes-requests.js";
import { reviewRoutes } from "./routes-review.js";
import { takeRoutes } from "./routes-takes.js";
import { useRoutes } from "./routes-uses.js";
import { devRoutes } from "./routes-dev.js";
import { invitationRoutes } from "./routes-invitations.js";
import { checkOrigin, requireUser, withDeps, type Env } from "./http.js";
import type { Deps } from "./ports.js";

export function createApp(deps: Deps) {
  const app = new Hono<Env>();
  app.use("*", withDeps(deps));
  if (deps.trustedOrigins) app.use("*", checkOrigin(deps.trustedOrigins));
  // Public routes go here, before the sign-in check below.
  app.get("/health", (c) => c.json({ ok: true }));
  if (deps.devInbox) app.route("/", devRoutes(deps.devInbox));
  // Better Auth's own endpoints (sign-in, sign-out, session) are public: they
  // do their own checks. Mounted only when the server was given a handler.
  if (deps.authHandler) {
    const handler = deps.authHandler;
    app.on(["GET", "POST"], "/api/auth/*", (c) => handler(c.req.raw));
  }
  // Everything registered after this line needs a signed-in user.
  app.use("*", requireUser);
  app.route("/", profileRoutes);
  app.route("/", requestRoutes);
  app.route("/", agreementRoutes);
  app.route("/", takeRoutes);
  app.route("/", reviewRoutes);
  app.route("/", invitationRoutes);
  app.route("/", reportRoutes);
  app.route("/", useRoutes);
  app.onError((error, c) => {
    // Never echo internals to the client; the id lets an admin find the log line.
    const id = crypto.randomUUID();
    console.error("unhandled error", id, error);
    return c.json({ error: "internal", id }, 500);
  });
  return app;
}
