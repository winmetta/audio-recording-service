import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { messages } from "../i18n/messages";
import { RequiredTerms } from "./RequiredTerms";

afterEach(cleanup);

const texts = { en: "English terms", my: "မြန်မာ စာသား" };

function show(language: string, value: { en: string; my: string } = texts) {
  return render(
    <LocaleProvider
      storage={null}
      browserLanguages={[language]}
      catalogs={{ en: messages.en, my: messages.en }}
      names={{ en: "English", my: "Burmese" }}
    >
      <RequiredTerms texts={value} />
    </LocaleProvider>,
  );
}

const pressed = () =>
  screen
    .getAllByRole("button")
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);

describe("RequiredTerms language toggle", () => {
  it("starts in the site's language and lets the reader switch to the other", () => {
    show("en");
    expect(
      screen.getByText("English terms").closest("[lang]")?.getAttribute("lang"),
    ).toBe("en");
    expect(pressed()).toEqual(["✓English"]);
    fireEvent.click(screen.getByRole("button", { name: "မြန်မာ" }));
    const burmese = screen.getByText("မြန်မာ စာသား");
    expect(burmese.closest("[lang]")?.getAttribute("lang")).toBe("my");
    expect(screen.queryByText("English terms")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByText("English terms")).toBeTruthy();
  });

  it("starts in Myanmar when the site is in Myanmar", () => {
    show("my");
    expect(screen.getByText("မြန်မာ စာသား")).toBeTruthy();
    expect(pressed()).toEqual(["✓မြန်မာ"]);
  });

  it("shows English with no toggle until Myanmar text is published", () => {
    show("my", { en: "English terms", my: "  " });
    expect(screen.getByText("English terms")).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
  });
});
