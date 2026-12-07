import { createApp } from "../src/app.js";
import { roles, type Principal, type Role } from "../src/domain.js";
import { createMemoryBlobStore } from "../src/fs-blob-store.js";
import { createMemoryStore } from "../src/memory-store.js";
import type { AuthPort } from "../src/ports.js";

/** Test auth: `x-user` and `x-roles` headers stand in for a signed-in session. */
const testAuth: AuthPort = {
  async authenticate(headers) {
    const userId = headers.get("x-user");
    if (!userId) return null;
    const granted = (headers.get("x-roles") ?? "contributor")
      .split(",")
      .filter((r): r is Role => (roles as readonly string[]).includes(r));
    const principal: Principal = { userId, roles: granted };
    return principal;
  },
};

export const WEBM = new Uint8Array([
  0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8,
]);

export async function setup() {
  const store = createMemoryStore();
  const blobs = createMemoryBlobStore();
  let n = 0;
  const app = createApp({
    auth: testAuth,
    store,
    blobs,
    now: () => new Date("2026-12-04T12:00:00Z"),
    newId: () => `id-${++n}`,
  });

  async function call(
    user: { id: string; roles: Role[] } | null,
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ) {
    const headers: Record<string, string> = { ...extraHeaders };
    if (user) {
      headers["x-user"] = user.id;
      headers["x-roles"] = user.roles.join(",");
    }
    let payload: BodyInit | undefined;
    if (body instanceof Uint8Array) payload = body as unknown as BodyInit;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await app.request(path, { method, headers, body: payload });
    const text = await res.text();
    return {
      status: res.status,
      json: text ? (JSON.parse(text) as any) : undefined,
    };
  }

  const alice = { id: "alice", roles: ["contributor"] as Role[] };
  const bob = { id: "bob", roles: ["contributor"] as Role[] };
  const carol = { id: "carol", roles: ["curator"] as Role[] };
  const root = { id: "root", roles: ["admin"] as Role[] };

  await store.putAgreement({
    version: "v1",
    texts: { en: "English v1", my: "မြန်မာ v1" },
    publishedAt: "2026-12-01T00:00:00Z",
  });

  /** A target and an open request for it, made by the curator. */
  async function makeRequest(
    over: {
      desiredSpeakers?: number;
      open?: boolean;
      assignees?: string[];
    } = {},
  ) {
    const target = await call(carol, "POST", "/targets", {
      spokenLanguage: "pi",
      writtenForms: [
        { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
      ],
      context: "Opening line of the recitation",
    });
    const request = await call(carol, "POST", "/requests", {
      targetId: target.json.id,
      instructions: "Say it once, calmly.",
      desiredSpeakers: over.desiredSpeakers ?? 2,
      open: over.open ?? true,
      assignees: over.assignees ?? [],
    });
    return { target: target.json, request: request.json };
  }

  async function accept(user: { id: string; roles: Role[] }, version = "v1") {
    return call(user, "POST", "/agreement/accept", {
      agreementVersion: version,
      ageConfirmed: true,
      credit: "anonymous",
    });
  }

  return {
    app,
    store,
    blobs,
    call,
    alice,
    bob,
    carol,
    root,
    makeRequest,
    accept,
  };
}
