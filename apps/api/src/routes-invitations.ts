import { Hono } from "hono";
import { z } from "zod";
import { normalizeEmail, roles, type Invitation } from "./domain.js";
import { invalid, readJson, requireRole, type Env } from "./http.js";

const MAX_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const inviteBody = z.object({
  email: z.email().max(254),
  role: z.enum(roles),
  expiresInDays: z.number().int().min(1).max(MAX_DAYS).default(7),
});

export const invitationRoutes = new Hono<Env>();

// Admin only. An admin invites and manages people but has no audio access.
invitationRoutes.post("/invitations", requireRole("admin"), async (c) => {
  const body = inviteBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { store, now, newId } = c.var.deps;
  const created = now();
  const invitation: Invitation = {
    id: newId(),
    email: normalizeEmail(body.data.email),
    role: body.data.role,
    createdBy: c.var.principal.userId,
    createdAt: created.toISOString(),
    expiresAt: new Date(
      created.getTime() + body.data.expiresInDays * DAY_MS,
    ).toISOString(),
  };
  await store.putInvitation(invitation);
  return c.json(invitation, 201);
});

invitationRoutes.get("/invitations", requireRole("admin"), async (c) =>
  c.json(await c.var.deps.store.listInvitations()),
);

invitationRoutes.delete("/invitations/:id", requireRole("admin"), async (c) => {
  const { store, now } = c.var.deps;
  const cancelled = await store.cancelInvitation(
    c.req.param("id"),
    now().toISOString(),
  );
  if (!cancelled) return c.json({ error: "not-found" }, 404);
  return c.body(null, 204);
});
