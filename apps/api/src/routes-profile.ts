import { Hono } from "hono";
import { z } from "zod";
import { invalid, readJson, type Env } from "./http.js";
import type { Store } from "./ports.js";
import { userNameCandidates, userNameProblem } from "./user-names.js";

const profileBody = z.object({
  fullName: z.string().trim().min(1).max(100),
  userName: z.string().trim().max(100),
});

async function suggestions(store: Store, taken: string, userId: string) {
  const free: string[] = [];
  for (const name of userNameCandidates(taken)) {
    if (free.length === 2) break;
    if (userNameProblem(name)) continue;
    if (await store.isUserNameFree(name, userId)) free.push(name);
  }
  return free;
}

/** A person reads and changes only their own profile; there is no id in the path. */
export const profileRoutes = new Hono<Env>();

profileRoutes.get("/profile", async (c) => {
  const { fullName, userName } = await c.var.deps.store.ensureProfile(
    c.var.principal.userId,
  );
  return c.json({ fullName, userName });
});

/** Asked while the person types. The save checks again. */
profileRoutes.get("/profile/user-name", async (c) => {
  const name = (c.req.query("value") ?? "").trim();
  const problem = userNameProblem(name);
  if (problem) return c.json({ available: false, reason: problem });
  const { store } = c.var.deps;
  const { userId } = c.var.principal;
  if (await store.isUserNameFree(name, userId)) {
    return c.json({ available: true });
  }
  return c.json({
    available: false,
    reason: "taken",
    suggestions: await suggestions(store, name, userId),
  });
});

profileRoutes.put("/profile", async (c) => {
  const body = profileBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { fullName, userName } = body.data;
  const problem = userNameProblem(userName);
  if (problem) return c.json({ error: `user-name-${problem}` }, 400);
  const { store } = c.var.deps;
  const { userId } = c.var.principal;
  const saved = await store.saveProfile({ userId, fullName, userName });
  if (saved === "taken") {
    return c.json(
      {
        error: "user-name-taken",
        suggestions: await suggestions(store, userName, userId),
      },
      409,
    );
  }
  return c.json({ fullName, userName });
});
