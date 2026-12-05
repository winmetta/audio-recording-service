import { describe, expect, it } from "vitest";
import { readStoredLocale, resolveLocale, writeStoredLocale } from "./locale";

describe("resolveLocale", () => {
  const both = ["en", "my"];

  it("prefers a saved choice that is still available", () => {
    expect(resolveLocale(both, "my", ["en-US"])).toBe("my");
  });

  it("ignores a saved choice that is no longer available", () => {
    expect(resolveLocale(["en"], "my", ["my"])).toBe("en");
  });

  it("matches the browser's languages in order, by primary subtag", () => {
    expect(resolveLocale(both, null, ["fr-FR", "my-MM", "en"])).toBe("my");
    expect(resolveLocale(both, null, ["EN-gb"])).toBe("en");
  });

  it("falls back to English when nothing matches", () => {
    expect(resolveLocale(both, null, ["fr", "de"])).toBe("en");
    expect(resolveLocale(both, null, [])).toBe("en");
  });

  it("never picks a language with no catalog", () => {
    expect(resolveLocale(["en"], null, ["my-MM"])).toBe("en");
  });
});

describe("stored locale", () => {
  it("round-trips", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    expect(readStoredLocale(storage)).toBeNull();
    writeStoredLocale(storage, "my");
    expect(readStoredLocale(storage)).toBe("my");
  });

  it("does not fail when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredLocale(broken)).toBeNull();
    expect(() => writeStoredLocale(broken, "my")).not.toThrow();
  });
});
