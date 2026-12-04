import { describe, expect, it } from "vitest";
import { FakeMediaRecorder, fakeEnv } from "./fakes";
import {
  CAPTURE_CONSTRAINTS,
  checkSupport,
  MIME_TYPE,
  verifyProcessing,
} from "./support";

describe("checkSupport", () => {
  it("accepts a browser that records WebM/Opus", () => {
    expect(checkSupport(fakeEnv())).toEqual({ ok: true, mimeType: MIME_TYPE });
  });
  it("rejects an insecure page", () => {
    expect(checkSupport(fakeEnv({ isSecureContext: false }))).toEqual({
      ok: false,
      reason: "insecure-context",
    });
  });
  it("rejects a browser without getUserMedia", () => {
    expect(checkSupport(fakeEnv({ mediaDevices: undefined }))).toEqual({
      ok: false,
      reason: "no-media-devices",
    });
  });
  it("rejects a browser without MediaRecorder", () => {
    expect(checkSupport(fakeEnv({ MediaRecorder: undefined }))).toEqual({
      ok: false,
      reason: "no-media-recorder",
    });
  });
  it("rejects a browser that cannot record WebM/Opus (for example Safari)", () => {
    FakeMediaRecorder.supported = false;
    try {
      expect(checkSupport(fakeEnv())).toEqual({
        ok: false,
        reason: "no-webm-opus",
      });
    } finally {
      FakeMediaRecorder.supported = true;
    }
  });
});

describe("capture constraints", () => {
  it("turn off all speech processing and record mono", () => {
    expect(CAPTURE_CONSTRAINTS).toEqual({
      echoCancellation: false,
      autoGainControl: false,
      noiseSuppression: false,
      channelCount: 1,
    });
  });
  it("verifyProcessing names features that stayed on", () => {
    expect(
      verifyProcessing({
        echoCancellation: true,
        autoGainControl: false,
        noiseSuppression: true,
      }),
    ).toEqual(["echoCancellation", "noiseSuppression"]);
    expect(verifyProcessing({})).toEqual([]);
  });
});
