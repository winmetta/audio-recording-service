import { describe, expect, it } from "vitest";
import { seedSample } from "../src/seed.js";
import { setup } from "./helpers.js";

describe("local sample data", () => {
  it("gives a new contributor one open request to claim", async () => {
    const s = await setup();
    await seedSample(s.store, new Date("2026-12-04T12:00:00Z"));
    const list = await s.call(s.alice, "GET", "/requests?view=available");
    expect(list.json).toHaveLength(1);
    expect(list.json[0].target.writtenForms[0].text).toBe(
      "Namo tassa bhagavato",
    );
    expect(
      (await s.call(s.alice, "POST", "/requests/sample-request/claim")).status,
    ).toBe(201);
  });
});
