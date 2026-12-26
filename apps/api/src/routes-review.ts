import { Hono } from "hono";
import { z } from "zod";
import type { TakeStatus } from "./domain.js";
import { invalid, readJson, requireRole, type Env } from "./http.js";
import { publicTake } from "./routes-takes.js";

const statuses = ["submitted", "approved", "needs-retake"] as const;

const decisionBody = z
  .object({
    decision: z.enum(["approve", "retake"]),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((b) => b.decision !== "retake" || (b.note?.length ?? 0) > 0, {
    message: "a note is required when asking for another take",
    path: ["note"],
  });

export const reviewRoutes = new Hono<Env>();

// Curators only. An admin alone has no audio access (proposal §2).
reviewRoutes.get("/takes", requireRole("curator"), async (c) => {
  const asked = c.req.query("status") ?? "submitted";
  if (!(statuses as readonly string[]).includes(asked)) return invalid(c);
  const { store } = c.var.deps;
  const takes = await store.listTakes({
    status: asked as TakeStatus,
  });
  takes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const views = [];
  for (const take of takes) {
    const { userName } = await store.ensureProfile(take.userId);
    views.push({ ...publicTake(take), userName });
  }
  return c.json(views);
});

/**
 * The original recording, to a curator only, and never cached or sniffed.
 * No endpoint returns audio to anyone else (the contributor hears their own
 * take in the browser before sending it).
 */
reviewRoutes.get("/takes/:id/audio", requireRole("curator"), async (c) => {
  const { store, blobs } = c.var.deps;
  const take = await store.getTake(c.req.param("id"));
  const bytes = take ? await blobs.get(take.blobKey) : null;
  if (!take || !bytes) return c.json({ error: "not-found" }, 404);
  return c.body(bytes as unknown as ArrayBuffer, 200, {
    "content-type": take.mimeType,
    "content-length": String(bytes.length),
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  });
});

reviewRoutes.post("/takes/:id/decision", requireRole("curator"), async (c) => {
  const body = decisionBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { store, now } = c.var.deps;
  const id = c.req.param("id");
  // A curator may decide on their own take in the pilot (proposal §5).
  const result = await store.decideTake(
    id,
    body.data.decision === "approve" ? "approved" : "needs-retake",
    {
      by: c.var.principal.userId,
      at: now().toISOString(),
      ...(body.data.note ? { note: body.data.note } : {}),
    },
  );
  if (result === "not-found") return c.json({ error: "not-found" }, 404);
  if (result === "already-decided")
    return c.json({ error: "already-decided" }, 409);
  const take = await store.getTake(id);
  return c.json(publicTake(take!));
});
