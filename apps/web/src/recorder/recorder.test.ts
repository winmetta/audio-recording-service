import { describe, expect, it, vi } from "vitest";
import {
  FakeMediaRecorder,
  fakeAudioContext,
  fakeEnv,
  fakeStream,
} from "./fakes";
import { createRecorder } from "./recorder";
import { classifyMicError } from "./mic-errors";

function setup(over: Parameters<typeof fakeEnv>[0] = {}, clock = { t: 0 }) {
  const urls: string[] = [];
  const revoked: string[] = [];
  const recorder = createRecorder({
    env: fakeEnv(over),
    now: () => clock.t,
    createObjectURL: () => {
      urls.push(`blob:${urls.length}`);
      return urls.at(-1)!;
    },
    revokeObjectURL: (u) => revoked.push(u),
  });
  return { recorder, clock, urls, revoked };
}

describe("recorder", () => {
  it("goes idle → requesting → ready → recording → recorded", async () => {
    const { recorder, clock } = setup();
    const seen: string[] = [];
    recorder.subscribe(() => seen.push(recorder.getState().status));
    await recorder.open();
    recorder.start();
    clock.t = 2000;
    recorder.stop();
    expect(seen).toEqual(["requesting", "ready", "recording", "recorded"]);
    const state = recorder.getState();
    expect(state.status).toBe("recorded");
    if (state.status === "recorded") {
      expect(state.durationMs).toBe(2000);
      expect(state.mimeType).toBe("audio/webm;codecs=opus");
      expect(state.blob.type).toBe("audio/webm;codecs=opus");
    }
  });

  it("asks the browser for the microphone with processing off", async () => {
    const getUserMedia = vi.fn(async () => fakeStream().stream);
    const { recorder } = setup({ mediaDevices: { getUserMedia } });
    await recorder.open();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({
        echoCancellation: false,
        noiseSuppression: false,
      }),
    });
  });

  it("reports processing the browser would not turn off", async () => {
    const { recorder } = setup({
      mediaDevices: {
        getUserMedia: async () => fakeStream({ noiseSuppression: true }).stream,
      },
    });
    await recorder.open();
    expect(recorder.getState()).toEqual({
      status: "ready",
      processingStillOn: ["noiseSuppression"],
    });
  });

  it("treats a take under the minimum as an error and keeps the microphone open", async () => {
    const { recorder, clock } = setup();
    await recorder.open();
    recorder.start();
    clock.t = 100;
    recorder.stop();
    expect(recorder.getState()).toEqual({
      status: "error",
      error: "too-short",
    });
    recorder.retake();
    expect(recorder.getState().status).toBe("ready");
  });

  it("stops by itself at the maximum length", async () => {
    vi.useFakeTimers();
    try {
      const clock = { t: 0 };
      const recorder = createRecorder({
        env: fakeEnv(),
        now: () => clock.t,
        maxDurationMs: 5000,
        createObjectURL: () => "blob:x",
        revokeObjectURL: () => {},
      });
      await recorder.open();
      recorder.start();
      clock.t = 5000;
      vi.advanceTimersByTime(5000);
      expect(recorder.getState().status).toBe("recorded");
    } finally {
      vi.useRealTimers();
    }
  });

  it("retake discards the take and revokes its preview URL", async () => {
    const { recorder, clock, urls, revoked } = setup();
    await recorder.open();
    recorder.start();
    clock.t = 1000;
    recorder.stop();
    recorder.retake();
    expect(recorder.getState().status).toBe("ready");
    expect(revoked).toEqual([urls[0]]);
  });

  it("dispose releases the microphone and the preview URL", async () => {
    const made = fakeStream();
    const { recorder, clock, urls, revoked } = setup({
      mediaDevices: { getUserMedia: async () => made.stream },
    });
    await recorder.open();
    recorder.start();
    clock.t = 1000;
    recorder.stop();
    recorder.dispose();
    expect(made.stopped.count).toBe(1);
    expect(revoked).toEqual([urls[0]]);
  });

  it("does not retry: a denied microphone is an error until the contributor asks again", async () => {
    const getUserMedia = vi.fn(async () => {
      throw new DOMException("no", "NotAllowedError");
    });
    const { recorder } = setup({ mediaDevices: { getUserMedia } });
    await recorder.open();
    expect(recorder.getState()).toEqual({ status: "error", error: "denied" });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("is unsupported (not a crash) where WebM/Opus recording is missing", async () => {
    FakeMediaRecorder.supported = false;
    try {
      const { recorder } = setup();
      await recorder.open();
      expect(recorder.getState()).toEqual({
        status: "error",
        error: "unsupported",
      });
    } finally {
      FakeMediaRecorder.supported = true;
    }
  });

  it("can be opened again after dispose (React StrictMode runs effects twice)", async () => {
    const { recorder } = setup();
    recorder.dispose();
    await recorder.open();
    expect(recorder.getState().status).toBe("ready");
  });
});

describe("classifyMicError", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "no-device"],
    ["NotReadableError", "busy"],
    ["WeirdError", "other"],
  ])("%s → %s", (name, kind) => {
    expect(classifyMicError(new DOMException("x", name))).toBe(kind);
  });
  it("handles a non-error value", () => {
    expect(classifyMicError("boom")).toBe("other");
  });
});

describe("input level meter", () => {
  /** Records one 2 s take and returns what the recorder was given and made. */
  async function take(options: {
    levelMeter?: boolean;
    AudioContext?: ReturnType<typeof fakeAudioContext>["AudioContext"];
  }) {
    const given: unknown[] = [];
    class Spy extends FakeMediaRecorder {
      constructor(stream: unknown, opts: { mimeType: string }) {
        super(stream, opts);
        given.push(stream);
      }
    }
    const { stream } = fakeStream();
    const clock = { t: 0 };
    const recorder = createRecorder({
      env: fakeEnv({
        mediaDevices: { getUserMedia: async () => stream },
        MediaRecorder: Spy as unknown as typeof MediaRecorder,
        AudioContext: options.AudioContext,
      }),
      levelMeter: options.levelMeter,
      now: () => clock.t,
      createObjectURL: () => "blob:x",
      revokeObjectURL: () => {},
    });
    await recorder.open();
    recorder.start();
    const level = recorder.getLevel();
    clock.t = 2000;
    recorder.stop();
    return { recorder, stream, given, level, state: recorder.getState() };
  }

  it("gives the recorder the same stream and a same-type blob, meter on or off", async () => {
    const { AudioContext } = fakeAudioContext(192);
    const on = await take({ AudioContext });
    const off = await take({ AudioContext, levelMeter: false });
    expect(on.given).toEqual([on.stream]);
    expect(off.given).toEqual([off.stream]);
    for (const { state } of [on, off]) {
      expect(state.status).toBe("recorded");
      if (state.status === "recorded") {
        expect(state.mimeType).toBe("audio/webm;codecs=opus");
        expect(state.blob.type).toBe("audio/webm;codecs=opus");
        expect(state.durationMs).toBe(2000);
      }
    }
  });

  it("reports a level while recording, and none when it is off", async () => {
    const { AudioContext } = fakeAudioContext(192);
    expect((await take({ AudioContext })).level).toBeGreaterThan(0.8);
    expect((await take({ AudioContext, levelMeter: false })).level).toBeNull();
  });

  it("records on without a bar when the audio context fails", async () => {
    const Broken = class {
      constructor() {
        throw new Error("no audio");
      }
    };
    const result = await take({ AudioContext: Broken as never });
    expect(result.level).toBeNull();
    expect(result.state.status).toBe("recorded");
  });

  it("closes the audio context when the recorder is disposed", async () => {
    const { made, AudioContext } = fakeAudioContext();
    const { recorder } = await take({ AudioContext });
    recorder.dispose();
    expect(made.closed).toBe(1);
  });
});
