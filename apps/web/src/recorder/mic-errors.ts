export type MicErrorKind = "denied" | "no-device" | "busy" | "other";

/** Maps a getUserMedia failure to something the contributor can act on. */
export function classifyMicError(error: unknown): MicErrorKind {
  const name =
    error instanceof Error || error instanceof DOMException ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-device";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "other";
  }
}
