import { describe, expect, it } from "vitest";
import { buildReport, coarseBrowser, MAX_MESSAGE_LENGTH } from "./report";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36";

describe("coarseBrowser", () => {
  it("reduces a user-agent to a browser and major version", () => {
    expect(coarseBrowser(CHROME)).toBe("Chrome 139");
    expect(coarseBrowser(`${CHROME} Edg/139.0.1`)).toBe("Edge 139");
    expect(coarseBrowser("Mozilla/5.0 Version/17.0 Safari/605.1.15")).toBe(
      "Safari",
    );
    expect(coarseBrowser("curl/8")).toBe("Unknown");
  });
});

describe("buildReport", () => {
  it("adds app version, coarse browser and time, and trims the message", () => {
    const report = buildReport(
      {
        kind: "problem",
        message: "  it failed  ",
        errorCode: "recording-failed",
      },
      {
        appVersion: "1.2.3",
        userAgent: CHROME,
        now: new Date("2026-12-04T10:00:00Z"),
      },
    );
    expect(report).toEqual({
      kind: "problem",
      message: "it failed",
      errorCode: "recording-failed",
      appVersion: "1.2.3",
      browser: "Chrome 139",
      sentAt: "2026-12-04T10:00:00.000Z",
    });
  });

  it("limits the message length", () => {
    const report = buildReport(
      { kind: "suggestion", message: "x".repeat(MAX_MESSAGE_LENGTH + 50) },
      { appVersion: "1", userAgent: CHROME },
    );
    expect(report.message).toHaveLength(MAX_MESSAGE_LENGTH);
  });

  it("carries no audio, no full user-agent and no extra fields", () => {
    const report = buildReport(
      { kind: "problem", message: "m" },
      { appVersion: "1", userAgent: CHROME },
    );
    expect(Object.keys(report).sort()).toEqual([
      "appVersion",
      "browser",
      "kind",
      "message",
      "sentAt",
    ]);
  });
});
