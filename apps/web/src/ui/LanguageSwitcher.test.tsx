import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { STORAGE_KEY, type Catalogs } from "../i18n/locale";
import { messages, type MessageKey } from "../i18n/messages";

// A stand-in second language for the tests only: the real Burmese catalog
// waits for native-reader review, so none is shipped or used here.
const second = Object.fromEntries(
  Object.entries(messages.en).map(([key, value]) => [key, `[xx] ${value}`]),
) as Record<MessageKey, string>;
const two: Catalogs = { en: messages.en, xx: second };

function renderApp(over: { catalogs?: Catalogs; languages?: string[] } = {}) {
  return render(
    <LocaleProvider
      catalogs={over.catalogs ?? two}
      names={{ en: "English", xx: "Second" }}
      storage={window.localStorage}
      browserLanguages={over.languages ?? ["en-US"]}
    >
      <App />
    </LocaleProvider>,
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("language setting", () => {
  it("shows no control while only one language is available", () => {
    renderApp({ catalogs: { en: messages.en } });
    expect(screen.queryByLabelText("Language")).toBeNull();
  });

  it("starts in the browser's language when a catalog exists", () => {
    renderApp({ languages: ["xx-YY"] });
    expect(screen.getAllByRole("heading", { level: 1 })[0]!.textContent).toBe(
      "[xx] Win Metta recording",
    );
    expect(document.documentElement.lang).toBe("xx");
  });

  it("switches language, sets the page language and remembers the choice", () => {
    renderApp();
    expect(document.documentElement.lang).toBe("en");
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "xx" },
    });
    expect(
      screen.getAllByRole("heading", { level: 1 })[0]!.textContent,
    ).toContain("[xx]");
    expect(document.documentElement.lang).toBe("xx");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("xx");
  });

  it("uses the remembered choice on the next visit", () => {
    window.localStorage.setItem(STORAGE_KEY, "xx");
    renderApp();
    expect(document.documentElement.lang).toBe("xx");
  });

  it("is available on the unsupported-browser page too", () => {
    // happy-dom has no MediaRecorder, so the app shows the unsupported page.
    renderApp();
    expect(screen.getByTestId("unsupported")).toBeTruthy();
    expect(screen.getByLabelText("Language")).toBeTruthy();
  });

  it("keeps what the volunteer typed in the report form when the language changes", () => {
    renderApp();
    fireEvent.click(
      screen.getByRole("button", { name: "Report a problem or suggestion" }),
    );
    const box = screen.getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "the sound cut out" } });
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "xx" },
    });
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "the sound cut out",
    );
    expect(screen.getByRole("button", { name: "[xx] Send" })).toBeTruthy();
  });

  it("still renders when reading localStorage itself throws", () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage")!;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    try {
      render(
        <LocaleProvider catalogs={two} names={{ en: "English", xx: "Second" }}>
          <App />
        </LocaleProvider>,
      );
      fireEvent.change(screen.getByLabelText("Language"), {
        target: { value: "xx" },
      });
      expect(document.documentElement.lang).toBe("xx");
    } finally {
      Object.defineProperty(window, "localStorage", original);
    }
  });

  it("ignores a language that has no catalog", () => {
    renderApp();
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "zz" },
    });
    expect(document.documentElement.lang).toBe("en");
  });
});
