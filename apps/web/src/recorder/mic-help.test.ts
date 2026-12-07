import { describe, expect, it } from "vitest";
import { messages } from "../i18n/messages";
import { MIC_HELP } from "./mic-help";

describe("microphone help", () => {
  it("has a numbered list for a blocked, missing or busy microphone", () => {
    expect(Object.keys(MIC_HELP).sort()).toEqual([
      "busy",
      "denied",
      "no-device",
    ]);
  });

  it("only uses messages that exist, each step a short sentence", () => {
    for (const keys of Object.values(MIC_HELP)) {
      for (const key of keys) {
        expect(messages.en[key]).toBeTruthy();
        expect(messages.en[key].length).toBeLessThan(140);
      }
    }
  });
});
