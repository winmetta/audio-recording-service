import type { AudioContextLike } from "./level-meter";

/** What the recorder needs from the browser, injectable so tests can fake it. */
export interface RecorderEnv {
  isSecureContext: boolean;
  mediaDevices: Pick<MediaDevices, "getUserMedia"> | undefined;
  MediaRecorder: typeof MediaRecorder | undefined;
  /** For the input level meter; without it the meter is simply not shown. */
  AudioContext?: AudioContextLike;
}

export const MIME_TYPE = "audio/webm;codecs=opus";

export type UnsupportedReason =
  | "insecure-context"
  | "no-media-devices"
  | "no-media-recorder"
  | "no-webm-opus";

export type Support =
  { ok: true; mimeType: string } | { ok: false; reason: UnsupportedReason };

/**
 * Feature detection, not browser names: Chromium browsers record WebM/Opus,
 * while other engines (for example every browser on iPhone) record something
 * else. Checking features also lets a future Chromium-like browser through.
 */
export function checkSupport(env: RecorderEnv): Support {
  if (!env.isSecureContext) return { ok: false, reason: "insecure-context" };
  if (!env.mediaDevices?.getUserMedia)
    return { ok: false, reason: "no-media-devices" };
  if (!env.MediaRecorder) return { ok: false, reason: "no-media-recorder" };
  if (!env.MediaRecorder.isTypeSupported(MIME_TYPE)) {
    return { ok: false, reason: "no-webm-opus" };
  }
  return { ok: true, mimeType: MIME_TYPE };
}

export function browserEnv(): RecorderEnv {
  return {
    isSecureContext: window.isSecureContext,
    mediaDevices: navigator.mediaDevices,
    MediaRecorder:
      typeof MediaRecorder === "undefined" ? undefined : MediaRecorder,
    AudioContext:
      typeof AudioContext === "undefined"
        ? undefined
        : (AudioContext as unknown as AudioContextLike),
  };
}

/**
 * Speech processing is turned off so the recording keeps the speaker's natural
 * sound. Plain (non-exact) constraints: a browser that cannot honour them still
 * records, and `verifyProcessing` tells the app so.
 */
export const CAPTURE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  autoGainControl: false,
  noiseSuppression: false,
  channelCount: 1,
};

const PROCESSING_KEYS = [
  "echoCancellation",
  "autoGainControl",
  "noiseSuppression",
] as const;

/** Names of the processing features that are still on after we asked for them off. */
export function verifyProcessing(settings: MediaTrackSettings): string[] {
  return PROCESSING_KEYS.filter((key) => settings[key] === true);
}
