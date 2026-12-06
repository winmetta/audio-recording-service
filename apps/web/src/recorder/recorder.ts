import {
  CAPTURE_CONSTRAINTS,
  checkSupport,
  verifyProcessing,
  type RecorderEnv,
} from "./support";
import { createLevelMeter, type LevelMeter } from "./level-meter";
import { classifyMicError, type MicErrorKind } from "./mic-errors";

export type RecorderError =
  MicErrorKind | "too-short" | "unsupported" | "recording-failed";

export type RecorderState =
  | { status: "idle" }
  | { status: "requesting" }
  /** Microphone open. `processingStillOn` lists features the browser would not turn off. */
  | { status: "ready"; processingStillOn: string[] }
  | { status: "recording"; startedAt: number; processingStillOn: string[] }
  | {
      status: "recorded";
      blob: Blob;
      url: string;
      durationMs: number;
      mimeType: string;
      processingStillOn: string[];
    }
  | { status: "error"; error: RecorderError };

export interface RecorderOptions {
  env: RecorderEnv;
  /** Show an input level while recording. On unless switched off. */
  levelMeter?: boolean;
  maxDurationMs?: number;
  minDurationMs?: number;
  now?: () => number;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
}

export interface Recorder {
  getState(): RecorderState;
  subscribe(listener: () => void): () => void;
  /** Asks for the microphone (shows the browser's permission prompt). */
  open(): Promise<void>;
  start(): void;
  stop(): void;
  /** Loudness from 0 to 1, or null when there is no meter (off or unsupported). */
  getLevel(): number | null;
  /** Throws the take away and returns to a ready microphone. */
  retake(): void;
  /** Releases the microphone and any preview URL. */
  dispose(): void;
}

export const DEFAULT_MAX_MS = 30_000;
export const DEFAULT_MIN_MS = 300;

/**
 * A small state machine around getUserMedia and MediaRecorder. It never sends
 * anything anywhere and never retries: a failure becomes an `error` state and
 * the contributor records again.
 */
export function createRecorder(options: RecorderOptions): Recorder {
  const now = options.now ?? Date.now;
  const maxMs = options.maxDurationMs ?? DEFAULT_MAX_MS;
  const minMs = options.minDurationMs ?? DEFAULT_MIN_MS;
  const makeUrl =
    options.createObjectURL ?? ((blob) => URL.createObjectURL(blob));
  const dropUrl =
    options.revokeObjectURL ?? ((url) => URL.revokeObjectURL(url));

  let state: RecorderState = { status: "idle" };
  let stream: MediaStream | null = null;
  let media: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let limitTimer: ReturnType<typeof setTimeout> | undefined;
  let meter: LevelMeter | null = null;
  let processingStillOn: string[] = [];
  let mimeType = "";
  let disposed = false;
  const listeners = new Set<() => void>();

  function set(next: RecorderState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function releaseUrl() {
    if (state.status === "recorded") dropUrl(state.url);
  }

  function stopStream() {
    meter?.dispose();
    meter = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
  }

  async function open() {
    if (state.status !== "idle" && state.status !== "error") return;
    // React StrictMode runs effects twice in development: a disposed recorder
    // can be opened again.
    disposed = false;
    stopStream();
    const support = checkSupport(options.env);
    if (!support.ok) return set({ status: "error", error: "unsupported" });
    mimeType = support.mimeType;
    set({ status: "requesting" });
    try {
      const opened = await options.env.mediaDevices!.getUserMedia({
        audio: CAPTURE_CONSTRAINTS,
      });
      if (disposed) {
        for (const track of opened.getTracks()) track.stop();
        return;
      }
      stream = opened;
      // The meter listens to the same stream through its own analyser and is
      // never given to the recorder, so it cannot change what is recorded.
      meter =
        options.levelMeter === false
          ? null
          : createLevelMeter(opened, options.env.AudioContext);
      const settings = opened.getAudioTracks()[0]?.getSettings() ?? {};
      processingStillOn = verifyProcessing(settings);
      set({ status: "ready", processingStillOn });
    } catch (error) {
      if (!disposed) set({ status: "error", error: classifyMicError(error) });
    }
  }

  function start() {
    if (state.status !== "ready" || !stream || !options.env.MediaRecorder)
      return;
    chunks = [];
    try {
      media = new options.env.MediaRecorder(stream, { mimeType });
    } catch {
      return set({ status: "error", error: "recording-failed" });
    }
    const recording = media;
    recording.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recording.onerror = () =>
      set({ status: "error", error: "recording-failed" });
    const startedAt = now();
    recording.onstop = () => {
      clearTimeout(limitTimer);
      if (disposed || state.status !== "recording") return;
      const durationMs = now() - startedAt;
      const blob = new Blob(chunks, { type: mimeType });
      if (durationMs < minMs || blob.size === 0) {
        // Too short to be a real take: back to ready, nothing kept.
        set({ status: "error", error: "too-short" });
        return;
      }
      set({
        status: "recorded",
        blob,
        url: makeUrl(blob),
        durationMs,
        mimeType,
        processingStillOn,
      });
    };
    recording.start();
    meter?.resume();
    limitTimer = setTimeout(() => stop(), maxMs);
    set({ status: "recording", startedAt, processingStillOn });
  }

  function stop() {
    if (state.status !== "recording" || !media || media.state === "inactive")
      return;
    media.stop();
  }

  function retake() {
    if (state.status === "recorded") {
      releaseUrl();
      return set({ status: "ready", processingStillOn });
    }
    // After a too-short take the microphone is still open.
    if (state.status === "error" && state.error === "too-short" && stream) {
      set({ status: "ready", processingStillOn });
    }
  }

  function dispose() {
    disposed = true;
    clearTimeout(limitTimer);
    if (media && media.state !== "inactive") media.stop();
    releaseUrl();
    stopStream();
    listeners.clear();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getLevel: () => meter?.read() ?? null,
    open,
    start,
    stop,
    retake,
    dispose,
  };
}
