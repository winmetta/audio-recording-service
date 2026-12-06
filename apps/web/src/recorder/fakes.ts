import type { AudioContextLike } from "./level-meter";
import type { RecorderEnv } from "./support";

/** Test doubles for getUserMedia and MediaRecorder. */
export class FakeMediaRecorder {
  static supported = true;
  static isTypeSupported(type: string) {
    return FakeMediaRecorder.supported && type.startsWith("audio/webm");
  }
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(
    public stream: unknown,
    public options: { mimeType: string },
  ) {}
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob(["opus-bytes"], { type: this.options.mimeType }),
    });
    this.onstop?.();
  }
}

export function fakeStream(settings: MediaTrackSettings = {}) {
  const stopped = { count: 0 };
  const track = { stop: () => stopped.count++, getSettings: () => settings };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  return { stream: stream as unknown as MediaStream, stopped };
}

export function fakeEnv(overrides: Partial<RecorderEnv> = {}): RecorderEnv {
  return {
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => fakeStream().stream },
    MediaRecorder: FakeMediaRecorder as unknown as typeof MediaRecorder,
    ...overrides,
  };
}

/** A fake audio context: records what was connected and plays a fixed level. */
export function fakeAudioContext(fill = 128) {
  const made = { contexts: 0, closed: 0, sources: [] as unknown[] };
  class FakeAudioContext {
    state = "running";
    constructor() {
      made.contexts++;
    }
    createMediaStreamSource(stream: unknown) {
      made.sources.push(stream);
      return { connect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 0,
        getByteTimeDomainData(data: Uint8Array) {
          data.fill(fill);
        },
      };
    }
    async resume() {}
    async close() {
      made.closed++;
    }
  }
  return {
    made,
    AudioContext: FakeAudioContext as unknown as AudioContextLike,
  };
}
