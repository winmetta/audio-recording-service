import type { Context, MiddlewareHandler } from "hono";
import { hasRole, type Principal, type Role } from "./domain.js";
import type { Deps } from "./ports.js";

/** Deps with the clock and id source filled in. */
export type FullDeps = Deps & Required<Pick<Deps, "now" | "newId">>;

export type Env = {
  Variables: { principal: Principal; deps: FullDeps };
};

export function withDeps(deps: Deps): MiddlewareHandler<Env> {
  const full: FullDeps = {
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    ...deps,
  };
  return async (c, next) => {
    c.set("deps", full);
    await next();
  };
}

/** Signs the caller in from the injected auth, or answers 401. */
export const requireUser: MiddlewareHandler<Env> = async (c, next) => {
  const principal = await c.var.deps.auth.authenticate(c.req.raw.headers);
  if (!principal) return c.json({ error: "unauthenticated" }, 401);
  c.set("principal", principal);
  await next();
};

/** Checks the role on every request, from the principal the auth returned now. */
export function requireRole(role: Role): MiddlewareHandler<Env> {
  return async (c, next) => {
    if (!hasRole(c.var.principal, role))
      return c.json({ error: "forbidden" }, 403);
    await next();
  };
}

export type Ctx = Context<Env>;

export async function readJson(c: Ctx): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return undefined;
  }
}

export function invalid(c: Ctx, detail?: unknown) {
  return c.json({ error: "invalid-request", detail }, 400);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Rejects a state-changing request that a browser sent from another site. A
 * cross-site form can send a cookie with a simple content type, so the cookie
 * alone does not prove the request came from our web app. Requests with no
 * Origin header (scripts, curl) carry no ambient cookie and pass.
 */
export function checkOrigin(allowed: string[]): MiddlewareHandler<Env> {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (
      origin !== undefined &&
      !SAFE_METHODS.has(c.req.method) &&
      !allowed.includes(origin)
    ) {
      return c.json({ error: "forbidden-origin" }, 403);
    }
    await next();
  };
}
