import { describe, expect, it } from "vitest";
import { fakeAudioContext, fakeStream } from "./fakes";
import { createLevelMeter, FLOOR_DB, levelOf } from "./level-meter";

const block = (value: number) => new Uint8Array(64).fill(value);

describe("levelOf", () => {
  it("reads silence as 0 and full scale as 1", () => {
    expect(levelOf(block(128))).toBe(0);
    expect(levelOf(new Uint8Array(0))).toBe(0);
    expect(levelOf(block(255))).toBeGreaterThan(0.99);
  });

  it("maps decibels between the floor and full scale", () => {
    // Half scale is about -6 dB.
    const half = levelOf(block(192));
    expect(half).toBeCloseTo((20 * Math.log10(0.5) - FLOOR_DB) / -FLOOR_DB, 2);
    expect(levelOf(block(129))).toBeLessThan(half);
  });
});

describe("createLevelMeter", () => {
  it("reads the stream through its own analyser and closes with it", () => {
    const { made, AudioContext } = fakeAudioContext(192);
    const { stream } = fakeStream();
    const meter = createLevelMeter(stream, AudioContext)!;
    expect(made.sources).toEqual([stream]);
    expect(meter.read()).toBeGreaterThan(0.8);
    meter.dispose();
    expect(made.closed).toBe(1);
  });

  it("gives nothing when there is no audio context or it fails", () => {
    const { stream } = fakeStream();
    expect(createLevelMeter(stream, undefined)).toBeNull();
    const Broken = class {
      constructor() {
        throw new Error("no audio");
      }
    };
    expect(createLevelMeter(stream, Broken as never)).toBeNull();
  });
});
