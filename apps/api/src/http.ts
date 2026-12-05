import type { Context, MiddlewareHandler } from "hono";
import { hasRole, type Principal, type Role } from "./domain.js";
import type { Deps } from "./ports.js";

export type Env = {
  Variables: { principal: Principal; deps: Required<Deps> };
};

export function withDeps(deps: Deps): MiddlewareHandler<Env> {
  const full: Required<Deps> = {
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
