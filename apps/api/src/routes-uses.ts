import { Hono } from "hono";
import { approvedTakesFor, uses } from "./consent.js";
import { requireRole, type Env } from "./http.js";

export const useRoutes = new Hono<Env>();

/**
 * How many approved recordings each optional use may include, counted only
 * through the consent filter. Counts only: an admin has no audio access
 * (proposal §2), and any real export or training step must call the same
 * filter and take the recordings it returns.
 */
useRoutes.get("/uses", requireRole("admin"), async (c) => {
  const { store } = c.var.deps;
  const approved = await store.listTakes({ status: "approved" });
  const counts = Object.fromEntries(
    await Promise.all(
      uses.map(async (use) => [
        use,
        (await approvedTakesFor(store, use)).length,
      ]),
    ),
  );
  return c.json({ approved: approved.length, uses: counts });
});
