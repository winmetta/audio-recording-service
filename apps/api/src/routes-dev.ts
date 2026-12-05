import { Hono } from "hono";
import type { DevInbox } from "./mailer.js";
import type { Env } from "./http.js";

/**
 * Local development only: read the email the service "sent". The server mounts
 * this only in its local modes, never behind a real mail provider, and it has
 * no sign-in because the person reading it has not signed in yet.
 */
export function devRoutes(inbox: DevInbox) {
  const routes = new Hono<Env>();
  routes.get("/dev/inbox", (c) => c.json(inbox.list()));
  routes.delete("/dev/inbox", (c) => {
    inbox.clear();
    return c.body(null, 204);
  });
  return routes;
}
