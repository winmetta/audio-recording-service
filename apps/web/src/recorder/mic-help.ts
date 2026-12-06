import type { MessageKey } from "../i18n/messages";
import type { RecorderError } from "./recorder";

/**
 * The numbered steps shown under a microphone error, in order. Errors with no
 * list here show their one line only.
 */
export const MIC_HELP: Partial<Record<RecorderError, MessageKey[]>> = {
  denied: [
    "error.denied-1",
    "error.denied-2",
    "error.denied-3",
    "error.denied-4",
  ],
  "no-device": ["error.no-device-1", "error.no-device-2", "error.no-device-3"],
  busy: ["error.busy-1", "error.busy-2"],
};
