import { Hono } from "hono";
import { z } from "zod";
import {
  hasRole,
  type Principal,
  type RecordingRequest,
  type Target,
} from "./domain.js";
import {
  invalid,
  readJson,
  requireRole,
  requireUser,
  type Env,
} from "./http.js";
import type { Store } from "./ports.js";

const targetBody = z.object({
  spokenLanguage: z.string().min(2).max(20),
  writtenForms: z
    .array(
      z.object({
        text: z.string().min(1).max(500),
        language: z.string().min(2).max(20),
        script: z.string().min(4).max(4),
      }),
    )
    .min(1)
    .max(10),
  context: z.string().min(1).max(1000),
  tradition: z.string().min(1).max(100).optional(),
});

const requestBody = z.object({
  targetId: z.string().min(1),
  instructions: z.string().min(1).max(2000),
  desiredSpeakers: z.number().int().min(1).max(20),
  open: z.boolean(),
  assignees: z.array(z.string().min(1)).max(50).default([]),
});

/** Contributors see only what they need: counts, not who else claimed. */
function viewFor(
  request: RecordingRequest,
  principal: Principal,
  target: Target | null,
  userNames: Record<string, string> = {},
) {
  const instruction = request.instructions.at(-1)!;
  const base = {
    id: request.id,
    target,
    instructions: instruction,
    desiredSpeakers: request.desiredSpeakers,
    open: request.open,
    claimCount: request.claims.length,
    mine:
      request.claims.includes(principal.userId) ||
      request.assignees.includes(principal.userId),
  };
  if (!hasRole(principal, "curator")) return base;
  return {
    ...base,
    instructionHistory: request.instructions,
    assignees: request.assignees,
    claims: request.claims,
    userNames: Object.fromEntries(
      [...request.claims, ...request.assignees].map((id) => [
        id,
        userNames[id],
      ]),
    ),
  };
}

/** The user names of everyone on these requests, for a curator's view. */
async function namesOn(store: Store, requests: RecordingRequest[]) {
  const ids = new Set(requests.flatMap((r) => [...r.claims, ...r.assignees]));
  const names: Record<string, string> = {};
  for (const id of ids) names[id] = (await store.ensureProfile(id)).userName;
  return names;
}

export const requestRoutes = new Hono<Env>();

requestRoutes.post("/targets", requireRole("curator"), async (c) => {
  const body = targetBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { newId, now, store } = c.var.deps;
  const target: Target = {
    id: newId(),
    ...body.data,
    createdBy: c.var.principal.userId,
    createdAt: now().toISOString(),
  };
  await store.putTarget(target);
  return c.json(target, 201);
});

requestRoutes.get("/targets", requireRole("curator"), async (c) =>
  c.json(await c.var.deps.store.listTargets()),
);

requestRoutes.post("/requests", requireRole("curator"), async (c) => {
  const body = requestBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { newId, now, store } = c.var.deps;
  const target = await store.getTarget(body.data.targetId);
  if (!target) return c.json({ error: "target-not-found" }, 404);
  const at = now().toISOString();
  const request: RecordingRequest = {
    id: newId(),
    targetId: target.id,
    instructions: [{ version: 1, text: body.data.instructions, createdAt: at }],
    desiredSpeakers: body.data.desiredSpeakers,
    open: body.data.open,
    assignees: [...new Set(body.data.assignees)],
    claims: [],
    createdBy: c.var.principal.userId,
    createdAt: at,
  };
  await store.putRequest(request);
  const names = await namesOn(store, [request]);
  return c.json(viewFor(request, c.var.principal, target, names), 201);
});

const viewQuery = z.enum(["available", "mine", "all"]);

requestRoutes.get("/requests", async (c) => {
  const view = viewQuery.safeParse(c.req.query("view") ?? "available");
  if (!view.success) return invalid(c);
  const { principal } = c.var;
  const { store } = c.var.deps;
  if (view.data === "all" && !hasRole(principal, "curator")) {
    return c.json({ error: "forbidden" }, 403);
  }
  const all = await store.listRequests();
  const chosen = all.filter((r) => {
    const mine =
      r.claims.includes(principal.userId) ||
      r.assignees.includes(principal.userId);
    if (view.data === "all") return true;
    if (view.data === "mine") return mine;
    return r.open && !mine && r.claims.length < r.desiredSpeakers;
  });
  const targets = new Map<string, Target | null>();
  for (const r of chosen) {
    if (!targets.has(r.targetId))
      targets.set(r.targetId, await store.getTarget(r.targetId));
  }
  const names = hasRole(principal, "curator")
    ? await namesOn(store, chosen)
    : {};
  return c.json(
    chosen.map((r) =>
      viewFor(r, principal, targets.get(r.targetId) ?? null, names),
    ),
  );
});

requestRoutes.post("/requests/:id/claim", async (c) => {
  const result = await c.var.deps.store.claimRequest(
    c.req.param("id"),
    c.var.principal.userId,
  );
  if (result === "claimed") return c.json({ status: "claimed" }, 201);
  const status = result === "not-found" ? 404 : 409;
  return c.json({ error: result }, status);
});

requestRoutes.delete("/requests/:id/claim", async (c) => {
  const result = await c.var.deps.store.releaseClaim(
    c.req.param("id"),
    c.var.principal.userId,
  );
  if (result === "released") return c.json({ status: "released" });
  return c.json({ error: result }, result === "not-found" ? 404 : 409);
});

/** Curators release a stale claim for someone else. */
requestRoutes.delete(
  "/requests/:id/claims/:userId",
  requireRole("curator"),
  async (c) => {
    const result = await c.var.deps.store.releaseClaim(
      c.req.param("id"),
      c.req.param("userId"),
    );
    if (result === "released") return c.json({ status: "released" });
    return c.json({ error: result }, result === "not-found" ? 404 : 409);
  },
);

requestRoutes.post(
  "/requests/:id/assign",
  requireRole("curator"),
  async (c) => {
    const body = z
      .object({ userId: z.string().min(1) })
      .safeParse(await readJson(c));
    if (!body.success) return invalid(c);
    const updated = await c.var.deps.store.assignRequest(
      c.req.param("id"),
      body.data.userId,
    );
    if (!updated) return c.json({ error: "not-found" }, 404);
    return c.json({ assignees: updated.assignees });
  },
);

requestRoutes.post(
  "/requests/:id/instructions",
  requireRole("curator"),
  async (c) => {
    const body = z
      .object({ text: z.string().min(1).max(2000) })
      .safeParse(await readJson(c));
    if (!body.success) return invalid(c);
    const { store, now } = c.var.deps;
    const updated = await store.addInstructionVersion(
      c.req.param("id"),
      body.data.text,
      now().toISOString(),
    );
    if (!updated) return c.json({ error: "not-found" }, 404);
    return c.json({ version: updated.instructions.at(-1)!.version }, 201);
  },
);
