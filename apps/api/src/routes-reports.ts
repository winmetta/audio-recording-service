import { Hono } from "hono";
import { z } from "zod";
import type { StoredReport } from "./domain.js";
import {
  invalid,
  readJson,
  requireRole,
  requireUser,
  type Env,
} from "./http.js";

const reportBody = z.object({
  kind: z.enum(["problem", "suggestion"]),
  message: z.string().trim().min(1).max(2000),
  errorCode: z.string().max(50).optional(),
  requestId: z.string().max(100).optional(),
  appVersion: z.string().min(1).max(50),
  browser: z.string().min(1).max(50),
  sentAt: z.iso.datetime(),
});

export const reportRoutes = new Hono<Env>();

// Any signed-in user can report. The reporter is the authenticated user, never a body field.
reportRoutes.post("/reports", async (c) => {
  const body = reportBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const report: StoredReport = {
    id: c.var.deps.newId(),
    userId: c.var.principal.userId,
    ...body.data,
    handled: false,
  };
  await c.var.deps.store.putReport(report);
  return c.json({ id: report.id }, 201);
});

reportRoutes.get("/reports", requireRole("admin"), async (c) => {
  const handledParam = c.req.query("handled");
  const handled =
    handledParam === undefined ? undefined : handledParam === "true";
  return c.json(await c.var.deps.store.listReports({ handled }));
});

reportRoutes.post("/reports/:id/handled", requireRole("admin"), async (c) => {
  const { store, now } = c.var.deps;
  const updated = await store.markReportHandled(
    c.req.param("id"),
    c.var.principal.userId,
    now().toISOString(),
  );
  if (!updated) return c.json({ error: "not-found" }, 404);
  return c.json(updated);
});

/**
 * Repeated problems stand out: unhandled problem reports grouped by the same
 * person and cause, and by the same request and cause, with two or more each.
 */
reportRoutes.get("/reports/groups", requireRole("admin"), async (c) => {
  const open = (await c.var.deps.store.listReports({ handled: false })).filter(
    (r) => r.kind === "problem" && r.errorCode,
  );
  const groups = new Map<
    string,
    { by: "user" | "request"; id: string; errorCode: string; count: number }
  >();
  const bump = (by: "user" | "request", id: string, errorCode: string) => {
    const key = `${by}#${id}#${errorCode}`;
    const group = groups.get(key) ?? { by, id, errorCode, count: 0 };
    group.count++;
    groups.set(key, group);
  };
  for (const r of open) {
    bump("user", r.userId, r.errorCode!);
    if (r.requestId) bump("request", r.requestId, r.errorCode!);
  }
  return c.json(
    [...groups.values()]
      .filter((g) => g.count >= 2)
      .sort((a, b) => b.count - a.count),
  );
});
