import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { hasRole, type Take, type TakeSource } from "./domain.js";
import { snapshotOf } from "./consent.js";
import { type Env } from "./http.js";

// A Lambda request holds 6 MB, and a binary body arrives base64-encoded.
export const MAX_TAKE_BYTES = 4 * 1024 * 1024;
export const MIN_DURATION_MS = 300;
export const MAX_DURATION_MS = 30_000;
const WEBM_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];

function looksLikeWebm(bytes: Uint8Array): boolean {
  return WEBM_MAGIC.every((b, i) => bytes[i] === b);
}

export const takeRoutes = new Hono<Env>();

/**
 * Upload one take: the raw WebM/Opus body. No retry and no resumption: if
 * anything fails the contributor records again. The Idempotency-Key header
 * only stops a double click from creating two takes.
 */
takeRoutes.post(
  "/requests/:id/takes",
  // Stops reading at the limit even when the client sends no Content-Length
  // (a chunked upload), so a huge body is never buffered in memory.
  bodyLimit({
    maxSize: MAX_TAKE_BYTES,
    onError: (c) => c.json({ error: "too-large" }, 413),
  }),
  async (c) => {
    const { principal } = c.var;
    const { store, blobs, now, newId } = c.var.deps;

    const request = await store.getRequest(c.req.param("id"));
    if (!request) return c.json({ error: "not-found" }, 404);

    const isCurator = hasRole(principal, "curator");
    const allowed =
      isCurator ||
      request.claims.includes(principal.userId) ||
      request.assignees.includes(principal.userId);
    if (!allowed) return c.json({ error: "not-assigned" }, 403);

    const agreement = await store.getCurrentAgreement();
    if (!agreement) return c.json({ error: "no-agreement" }, 409);
    const acceptance = await store.getAcceptance(
      principal.userId,
      agreement.version,
    );
    if (!acceptance) {
      return c.json(
        { error: "agreement-not-accepted", current: agreement.version },
        403,
      );
    }

    const source = (c.req.header("x-take-source") ?? "recorder") as TakeSource;
    if (source !== "recorder" && source !== "file")
      return c.json({ error: "invalid-source" }, 400);
    // Other contributors cannot upload files in the pilot (proposal §4).
    if (source === "file" && !isCurator)
      return c.json({ error: "file-upload-not-allowed" }, 403);

    const idempotencyKey = c.req.header("idempotency-key");
    if (!idempotencyKey || idempotencyKey.length > 100) {
      return c.json({ error: "idempotency-key-required" }, 400);
    }
    const clientDurationMs = Number(c.req.header("x-duration-ms"));
    if (
      !Number.isFinite(clientDurationMs) ||
      clientDurationMs < MIN_DURATION_MS ||
      clientDurationMs > MAX_DURATION_MS
    ) {
      return c.json({ error: "invalid-duration" }, 400);
    }
    const mimeType = (c.req.header("content-type") ?? "").toLowerCase();
    if (!mimeType.startsWith("audio/webm"))
      return c.json({ error: "unsupported-format" }, 415);

    const declared = Number(c.req.header("content-length"));
    if (Number.isFinite(declared) && declared > MAX_TAKE_BYTES) {
      return c.json({ error: "too-large" }, 413);
    }
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length === 0) return c.json({ error: "empty" }, 400);
    if (bytes.length > MAX_TAKE_BYTES)
      return c.json({ error: "too-large" }, 413);
    if (!looksLikeWebm(bytes))
      return c.json({ error: "unsupported-format" }, 415);

    const id = newId();
    const take: Take = {
      id,
      requestId: request.id,
      requestVersion: request.instructions.at(-1)!.version,
      userId: principal.userId,
      source,
      mimeType: "audio/webm;codecs=opus",
      sizeBytes: bytes.length,
      clientDurationMs,
      blobKey: `takes/${principal.userId}/${id}.webm`,
      agreementVersion: agreement.version,
      consent: snapshotOf(acceptance),
      idempotencyKey,
      status: "submitted",
      createdAt: now().toISOString(),
    };

    // Blob first, database record last: a crash leaves an orphan file for
    // cleanup, never a record pointing at nothing.
    await blobs.put(take.blobKey, bytes, take.mimeType);
    try {
      const result = await store.createTake(take);
      if (!result.created) {
        // A repeat of the same submission: drop the copy we just wrote.
        await blobs.remove(take.blobKey);
        return c.json(ownerView(result.take), 200);
      }
      return c.json(ownerView(result.take), 201);
    } catch (error) {
      await blobs.remove(take.blobKey).catch(() => {});
      throw error;
    }
  },
);

/** Never exposes the blob key, the consent snapshot or other people's data. */
export function publicTake(take: Take) {
  const {
    blobKey: _blobKey,
    idempotencyKey: _key,
    consent: _consent,
    ...rest
  } = take;
  return rest;
}

/** What the contributor sees of their own take: the decision and its note, not which curator made it. */
function ownerView(take: Take) {
  const { decision, ...rest } = publicTake(take);
  return decision
    ? { ...rest, decision: { at: decision.at, note: decision.note } }
    : rest;
}

takeRoutes.get("/takes/mine", async (c) => {
  const takes = await c.var.deps.store.listTakesByUser(c.var.principal.userId);
  return c.json(takes.map(ownerView));
});
