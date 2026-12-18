import { Hono } from "hono";
import { z } from "zod";
import type { Agreement, AgreementAcceptance } from "./domain.js";
import {
  invalid,
  readJson,
  requireRole,
  requireUser,
  type Env,
} from "./http.js";

const choiceFields = {
  credit: z.enum(["name", "display-name", "anonymous"]),
  displayName: z.string().trim().min(1).max(80).optional(),
  // Each optional choice is separate and defaults to "no".
  optional: z
    .object({
      modelTraining: z.boolean().default(false),
      voiceSynthesis: z.boolean().default(false),
      datasetRelease: z.boolean().default(false),
      publicRelease: z.boolean().default(false),
    })
    .default({
      modelTraining: false,
      voiceSynthesis: false,
      datasetRelease: false,
      publicRelease: false,
    }),
};

const nameNeeded = {
  message: "displayName is required when credit is display-name",
  path: ["displayName"],
};

const acceptBody = z
  .object({
    agreementVersion: z.string().min(1),
    ageConfirmed: z.literal(true),
    ...choiceFields,
  })
  .refine(
    (b) => b.credit !== "display-name" || b.displayName !== undefined,
    nameNeeded,
  );

const choicesBody = z
  .object(choiceFields)
  .refine(
    (b) => b.credit !== "display-name" || b.displayName !== undefined,
    nameNeeded,
  );

export const agreementRoutes = new Hono<Env>();

agreementRoutes.get("/agreement", async (c) => {
  const { store } = c.var.deps;
  const agreement = await store.getCurrentAgreement();
  if (!agreement) return c.json({ error: "no-agreement" }, 404);
  const acceptance = await store.getAcceptance(
    c.var.principal.userId,
    agreement.version,
  );
  return c.json({
    agreement,
    accepted: acceptance !== null,
    // The person's own current choices, for the Profile screen.
    ...(acceptance
      ? {
          choices: {
            credit: acceptance.credit,
            ...(acceptance.displayName
              ? { displayName: acceptance.displayName }
              : {}),
            optional: acceptance.optional,
          },
        }
      : {}),
  });
});

agreementRoutes.post("/agreement/accept", async (c) => {
  const body = acceptBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { store, now } = c.var.deps;
  const agreement = await store.getCurrentAgreement();
  if (!agreement) return c.json({ error: "no-agreement" }, 404);
  // Accepting an older version does not count: the take records the current one.
  if (body.data.agreementVersion !== agreement.version) {
    return c.json(
      { error: "agreement-version-changed", current: agreement.version },
      409,
    );
  }
  const acceptance: AgreementAcceptance = {
    userId: c.var.principal.userId,
    agreementVersion: agreement.version,
    acceptedAt: now().toISOString(),
    ageConfirmed: true,
    credit: body.data.credit,
    ...(body.data.displayName ? { displayName: body.data.displayName } : {}),
    optional: body.data.optional,
  };
  await store.putAcceptance(acceptance);
  return c.json({ accepted: true, agreementVersion: agreement.version }, 201);
});

/**
 * A volunteer changes their credit and optional choices after accepting. Takes
 * already sent keep the choices they were sent with (their consent snapshot);
 * only recordings sent afterwards use the new ones.
 */
agreementRoutes.put("/agreement/choices", async (c) => {
  const body = choicesBody.safeParse(await readJson(c));
  if (!body.success) return invalid(c, body.error.issues);
  const { store, now } = c.var.deps;
  const agreement = await store.getCurrentAgreement();
  if (!agreement) return c.json({ error: "no-agreement" }, 404);
  const current = await store.getAcceptance(
    c.var.principal.userId,
    agreement.version,
  );
  if (!current) return c.json({ error: "agreement-not-accepted" }, 403);
  const { displayName: _old, ...rest } = current;
  await store.putAcceptance({
    ...rest,
    credit: body.data.credit,
    ...(body.data.credit === "display-name" && body.data.displayName
      ? { displayName: body.data.displayName }
      : {}),
    optional: body.data.optional,
    choicesChangedAt: now().toISOString(),
  });
  return c.json({ saved: true });
});

/** Admin publishes a new agreement version (the wording itself comes from counsel). */
agreementRoutes.put("/agreement", requireRole("admin"), async (c) => {
  const body = z
    .object({
      version: z.string().min(1).max(40),
      texts: z.object({
        en: z.string().trim().min(1).max(20_000),
        // Must contain Myanmar script, so English cannot be pasted twice.
        my: z
          .string()
          .trim()
          .min(1)
          .max(20_000)
          .refine((text) => /[\u1000-\u109F]/.test(text), {
            message: "the Myanmar text must contain Myanmar script",
          }),
      }),
    })
    .safeParse(await readJson(c));
  if (!body.success) return invalid(c);
  const agreement: Agreement = {
    version: body.data.version,
    texts: body.data.texts,
    publishedAt: c.var.deps.now().toISOString(),
  };
  if (!(await c.var.deps.store.putAgreement(agreement))) {
    return c.json({ error: "agreement-version-exists" }, 409);
  }
  return c.json(agreement, 201);
});
