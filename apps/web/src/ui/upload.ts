import type { ApiClient } from "../api/client";
import type { MessageKey } from "../i18n/messages";
import type { TakeToSend } from "./RecorderPanel";

// One key per recording, so a double click or a network-level repeat cannot
// create two takes. It is not a retry: a failed upload is recorded again.
const keys = new WeakMap<Blob, string>();
function keyFor(blob: Blob): string {
  let key = keys.get(blob);
  if (!key) {
    key = crypto.randomUUID();
    keys.set(blob, key);
  }
  return key;
}

function failureMessage(status: number): MessageKey {
  if (status === 403) return "take.not-assigned";
  if (status === 413) return "take.too-large";
  return "take.failed";
}

export type UploadResult =
  | { kind: "sent" }
  /** The agreement changed since it was accepted: the form must come back. */
  | { kind: "agreement-changed" }
  | { kind: "failed"; error: MessageKey };

/** Sends one take as the raw WebM body, exactly once. */
export async function uploadTake(
  api: ApiClient,
  requestId: string,
  { blob, durationMs }: TakeToSend,
): Promise<UploadResult> {
  const res = await api.request<{ error?: string }>(
    `/requests/${requestId}/takes`,
    {
      method: "POST",
      headers: {
        "content-type": blob.type || "audio/webm",
        "x-duration-ms": String(Math.round(durationMs)),
        "idempotency-key": keyFor(blob),
      },
      body: blob,
    },
  );
  if (res.ok) return { kind: "sent" };
  if (res.status === 403 && res.data?.error === "agreement-not-accepted") {
    return { kind: "agreement-changed" };
  }
  return { kind: "failed", error: failureMessage(res.status) };
}
