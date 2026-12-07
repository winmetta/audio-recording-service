import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { ApiProvider } from "../api/client";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { apiReportSink } from "../report/api-sink";
import { navigate } from "../route";
import { fakeApi, sampleRequest } from "../test-support/fake-api";
import { AgreementForm } from "./AgreementForm";
import { Requests } from "./Requests";
import { SignIn } from "./SignIn";
import { TakeFlow } from "./TakeFlow";

const SAMPLE_TEXTS = {
  en: "You give Win Metta a licence to use your recordings.\n\nUse them in lessons.",
  my: "မြန်မာ",
};

function wrap(api: ReturnType<typeof fakeApi>, node: ReactNode) {
  return render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>{node}</ApiProvider>
    </LocaleProvider>,
  );
}

const user = { id: "u1", email: "alice@example.test" };
const supported = { ok: true, mimeType: "audio/webm;codecs=opus" } as const;

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("SignIn", () => {
  const route = "POST /auth/sign-in/magic-link";

  it("asks for a link and gives the same answer for any address", async () => {
    const api = fakeApi({ [route]: { data: { status: true } } });
    wrap(api, <SignIn />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: " Alice@Example.test " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
    await screen.findByText(/If this address has been invited/);
    const body = JSON.parse(api.calls[0]!.init.body as string);
    expect(body).toEqual({ email: "Alice@Example.test", callbackURL: "/" });
  });

  it("shows help for a mistyped address with the contact mailbox", () => {
    wrap(fakeApi({}), <SignIn />);
    const link = screen.getByRole("link", { name: "Contact Win Metta" });
    expect(link.getAttribute("href")).toBe("mailto:recording@winmetta.org");
    expect(
      screen.getByText(/Check that you typed the email address/),
    ).toBeTruthy();
  });

  it("keeps the address visible after sending, lets the person change it, and offers a resend after a wait", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const api = fakeApi({ [route]: { data: { status: true } } });
      wrap(api, <SignIn />);
      fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "alice@example.test" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
      await screen.findByText("alice@example.test");
      expect(screen.getByText(/ask for another link in a moment/)).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: "Send the link again" }),
      ).toBeNull();
      await vi.advanceTimersByTimeAsync(30_000);
      fireEvent.click(
        await screen.findByRole("button", { name: "Send the link again" }),
      );
      await waitFor(() => expect(api.calls).toHaveLength(2));
      fireEvent.click(
        await screen.findByRole("button", { name: "Use a different address" }),
      );
      expect(
        (screen.getByLabelText("Email address") as HTMLInputElement).value,
      ).toBe("alice@example.test");
    } finally {
      vi.useRealTimers();
    }
  });

  it("says when there were too many tries, and when it failed", async () => {
    const limited = fakeApi({ [route]: { status: 429 } });
    wrap(limited, <SignIn />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "a@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
    await screen.findByText(/Too many tries/);
    cleanup();
    const down = fakeApi({ [route]: { status: 0 } });
    wrap(down, <SignIn />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "a@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
    await screen.findByText(/could not be requested/);
  });
});

describe("App session", () => {
  it("shows sign-in, and no report button, when signed out", async () => {
    const api = fakeApi({ "GET /auth/get-session": { data: null } });
    wrap(api, <App support={supported} />);
    await screen.findByTestId("sign-in");
    expect(
      screen.queryByRole("button", { name: /Report a problem/ }),
    ).toBeNull();
  });

  it("shows the lists when signed in, and signs out", async () => {
    const api = fakeApi({
      "GET /auth/get-session": { data: { user } },
      "GET /requests?view=mine": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [sampleRequest] },
      "POST /auth/sign-out": { data: { success: true } },
    });
    wrap(api, <App support={supported} />);
    await screen.findByText("Namo tassa bhagavato");
    expect(
      screen.getByRole("button", { name: /Report a problem/ }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByTestId("sign-in");
    expect(api.calls.some((c) => c.path === "/auth/sign-out")).toBe(true);
  });

  it("stays signed in and says so when the server did not confirm the sign-out", async () => {
    const api = fakeApi({
      "GET /auth/get-session": { data: { user } },
      "GET /requests?view=mine": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
      "POST /auth/sign-out": { status: 0 },
    });
    wrap(api, <App support={supported} />);
    fireEvent.click(await screen.findByRole("button", { name: "Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByText(/Could not sign out/);
    expect(screen.queryByTestId("sign-in")).toBeNull();
  });

  it("has a skip link first, and a footer with the report link", async () => {
    const api = fakeApi({
      "GET /auth/get-session": { data: { user } },
      "GET /requests?view=mine": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
    });
    wrap(api, <App support={supported} />);
    await screen.findByTestId("requests");
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip.getAttribute("href")).toBe("#content");
    expect(document.getElementById("content")).toBeTruthy();
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer)
        .getByRole("link", { name: "app.winmetta.org" })
        .getAttribute("href"),
    ).toBe("https://app.winmetta.org");
    expect(
      within(footer).getByRole("button", { name: /Report a problem/ }),
    ).toBeTruthy();
  });

  it("opens the account menu with the role and email, and closes it with Escape", async () => {
    const api = fakeApi({
      "GET /auth/get-session": {
        data: { user: { ...user, role: "contributor,curator" } },
      },
      "GET /requests?view=mine": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
    });
    wrap(api, <App support={supported} />);
    const button = await screen.findByRole("button", { name: "Account" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    // The header shows no role or email; they live only in the menu.
    expect(screen.queryByText("Curator · alice@example.test")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Win Metta Recording",
    );
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByText("Curator · alice@example.test").length).toBe(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("uses the wide frame on every screen after sign-in, the recorder included", async () => {
    const api = fakeApi({
      "GET /auth/get-session": {
        data: { user: { ...user, role: "contributor,curator" } },
      },
      "GET /requests?view=mine": { data: [sampleRequest] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
      "GET /requests?view=managed": { data: [] },
      "GET /targets": { data: [] },
    });
    const { container } = wrap(api, <App support={supported} />);
    await screen.findByTestId("requests");
    const frame = container.querySelector(".frame")!;
    expect(frame.classList.contains("frame-wide")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Manage requests" }));
    expect(frame.classList.contains("frame-wide")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    const card = (await screen.findByText("Namo tassa bhagavato")).closest(
      "article",
    )!;
    fireEvent.click(within(card).getByRole("button", { name: "Record" }));
    expect(frame.classList.contains("frame-wide")).toBe(true);
  });

  describe("screen addresses", () => {
    const lists = {
      "GET /requests?view=mine": { data: [sampleRequest] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
      "GET /requests?view=all": { data: [] },
      "GET /targets": { data: [] },
      "GET /takes?status=submitted": { data: [] },
      "GET /agreement": {
        data: {
          agreement: { version: "v1", texts: SAMPLE_TEXTS },
          accepted: true,
        },
      },
    };
    const as = (role: string, extra = {}) =>
      fakeApi({
        "GET /auth/get-session": { data: { user: { ...user, role } } },
        ...lists,
        ...extra,
      });
    const at = (path: string) => window.history.replaceState(null, "", path);

    it("sends / to the record list address", async () => {
      wrap(as("contributor"), <App support={supported} />);
      await screen.findByTestId("requests");
      expect(window.location.pathname).toBe("/record/list");
    });

    it("moves the address with each screen, and back to the list", async () => {
      wrap(as("contributor"), <App support={supported} />);
      const card = (await screen.findByText("Namo tassa bhagavato")).closest(
        "article",
      )!;
      fireEvent.click(within(card).getByRole("button", { name: "Record" }));
      expect(window.location.pathname).toBe("/record/new/r1");
      fireEvent.click(
        await screen.findByRole("button", { name: "Back to the list" }),
      );
      expect(window.location.pathname).toBe("/record/list");
    });

    it("opens a recording screen from its address alone", async () => {
      at("/record/new/r1");
      wrap(as("contributor"), <App support={supported} />);
      await screen.findByTestId("recorder");
      expect(window.location.pathname).toBe("/record/new/r1");
    });

    it("switches to the other request when only the address id changes", async () => {
      const second = {
        ...sampleRequest,
        id: "r2",
        target: {
          ...sampleRequest.target!,
          writtenForms: [
            { text: "Second phrase", language: "pi", script: "Latn" },
          ],
        },
      };
      at("/record/new/r1");
      wrap(
        as("contributor", {
          "GET /requests?view=mine": { data: [sampleRequest, second] },
        }),
        <App support={supported} />,
      );
      await screen.findByText("Namo tassa bhagavato");
      act(() => navigate({ name: "record-new", requestId: "r2" }));
      await screen.findByText("Second phrase");
      expect(screen.queryByText("Namo tassa bhagavato")).toBeNull();
    });

    it("sends a request that is not the person's back to the list", async () => {
      at("/record/new/other");
      wrap(as("contributor"), <App support={supported} />);
      await screen.findByTestId("requests");
      expect(window.location.pathname).toBe("/record/list");
    });

    it("opens a Manage form from its address, and keeps curator screens from contributors", async () => {
      at("/manage/new-target");
      wrap(as("curator"), <App support={supported} />);
      await screen.findByTestId("target-form");
      cleanup();
      at("/manage/list");
      wrap(as("contributor"), <App support={supported} />);
      await screen.findByTestId("requests");
      expect(window.location.pathname).toBe("/record/list");
    });

    it("treats an address that is not a screen as the home screen", async () => {
      at("/nowhere/at/all");
      wrap(as("contributor"), <App support={supported} />);
      await screen.findByTestId("requests");
      expect(window.location.pathname).toBe("/record/list");
    });
  });

  it("shows the Chrome page instead of the app in an unsupported browser", async () => {
    const api = fakeApi({ "GET /auth/get-session": { data: null } });
    wrap(api, <App support={{ ok: false, reason: "no-media-recorder" }} />);
    await screen.findByTestId("unsupported");
    expect(screen.queryByTestId("sign-in")).toBeNull();
  });
});

describe("Requests", () => {
  const lists = (extra = {}) => ({
    "GET /requests?view=mine": { data: [] },
    "GET /takes/mine": { data: [] },
    "GET /requests?view=available": { data: [sampleRequest] },
    ...extra,
  });

  it("claims a request and reloads the lists", async () => {
    const api = fakeApi(lists({ "POST /requests/r1/claim": { status: 201 } }));
    wrap(api, <Requests onOpen={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Claim" }));
    await waitFor(() =>
      expect(
        api.calls.filter((c) => c.path === "/requests?view=mine"),
      ).toHaveLength(2),
    );
    expect(screen.queryByText(/could not be claimed/)).toBeNull();
  });

  it("explains a lost claim race and refreshes", async () => {
    const api = fakeApi(
      lists({
        "POST /requests/r1/claim": { status: 409, data: { error: "full" } },
      }),
    );
    wrap(api, <Requests onOpen={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Claim" }));
    await screen.findByText(/could not be claimed/);
  });

  it("opens one of my requests to record", async () => {
    const onOpen = vi.fn();
    const mine = { ...sampleRequest, mine: true };
    const api = fakeApi({
      "GET /requests?view=mine": { data: [mine] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
    });
    wrap(api, <Requests onOpen={onOpen} />);
    fireEvent.click(await screen.findByRole("button", { name: "Record" }));
    expect(onOpen).toHaveBeenCalledWith(mine);
  });

  it("shows a sent-back recording first, then my requests, the open ones and what I sent", async () => {
    const mine = { ...sampleRequest, mine: true };
    const api = fakeApi({
      "GET /requests?view=mine": { data: [mine] },
      "GET /requests?view=available": {
        data: [{ ...sampleRequest, id: "r2" }],
      },
      "GET /takes/mine": {
        data: [
          {
            id: "t1",
            requestId: "r1",
            status: "needs-retake",
            createdAt: "2026-12-05T10:00:00.000Z",
            decision: { at: "x", note: "Closer." },
          },
          {
            id: "t2",
            requestId: "r9",
            status: "approved",
            createdAt: "2026-12-04T10:00:00.000Z",
            decision: { at: "x" },
          },
        ],
      },
    });
    wrap(api, <Requests onOpen={() => {}} />);
    await screen.findByTestId("attention");
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(headings).toEqual([
      "Needs your attention",
      "Your recordings",
      "Available to record",
      "Recordings you sent",
    ]);
  });

  it("tells the contributor when the lists cannot be loaded, and loads again on request", async () => {
    const api = fakeApi({});
    wrap(api, <Requests onOpen={() => {}} />);
    await screen.findByText(/could not be loaded/);
    const before = api.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.calls.length).toBeGreaterThan(before));
    await screen.findByText(/could not be loaded/);
  });

  it("greets, says it is loading, and explains an empty home", async () => {
    const api = fakeApi({
      "GET /requests?view=mine": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /requests?view=available": { data: [] },
    });
    wrap(api, <Requests onOpen={() => {}} />);
    expect(screen.getByText("Loading your requests…")).toBeTruthy();
    await screen.findByText("Thank you for recording for Win Metta.");
    expect(screen.getByText(/no recordings to make right now/)).toBeTruthy();
    expect(screen.getByText(/appear here when a curator opens/)).toBeTruthy();
    expect(screen.queryByText("Loading your requests…")).toBeNull();
  });

  it("tags each written form with its language and script", async () => {
    const api = fakeApi(lists());
    wrap(api, <Requests onOpen={() => {}} />);
    const form = await screen.findByText("Namo tassa bhagavato");
    expect(form.getAttribute("lang")).toBe("pi-Latn");
  });
});

describe("AgreementForm", () => {
  const accept = "POST /agreement/accept";

  function open(api: ReturnType<typeof fakeApi>, over = {}) {
    const props = { onAccepted: vi.fn(), onChanged: vi.fn(), ...over };
    wrap(
      api,
      <AgreementForm agreementVersion="v1" texts={SAMPLE_TEXTS} {...props} />,
    );
    return props;
  }

  it("needs the age confirmation, and starts with every optional use unticked", async () => {
    const api = fakeApi({ [accept]: { status: 201 } });
    const props = open(api);
    const submit = screen.getByRole("button", { name: "Accept and continue" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    for (const box of screen.getAllByRole("checkbox")) {
      expect((box as HTMLInputElement).checked).toBe(false);
    }
    expect(document.querySelector('input[type="radio"]')).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Anonymously" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByLabelText("I confirm that I am 18 or older."));
    fireEvent.click(submit);
    await waitFor(() => expect(props.onAccepted).toHaveBeenCalled());
    expect(JSON.parse(api.calls[0]!.init.body as string)).toEqual({
      agreementVersion: "v1",
      ageConfirmed: true,
      credit: "anonymous",
      optional: {
        modelTraining: false,
        voiceSynthesis: false,
        datasetRelease: false,
        publicRelease: false,
      },
    });
  });

  it("sends only the optional uses the person ticked, and the display name when chosen", async () => {
    const api = fakeApi({ [accept]: { status: 201 } });
    open(api);
    fireEvent.click(screen.getByLabelText("I confirm that I am 18 or older."));
    const credit = screen.getByRole("button", { name: "With a display name" });
    fireEvent.click(credit);
    expect(credit.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Anonymously" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    const submit = screen.getByRole("button", { name: "Accept and continue" });
    expect((submit as HTMLButtonElement).disabled).toBe(true); // name still empty
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: " Sayalay K " },
    });
    fireEvent.click(
      screen.getByLabelText(/train other speech or language models/),
    );
    // Public release is its own choice: unticked, and not turned on by the rest.
    const publicBox = screen.getByLabelText(/Creative Commons BY-NC 4\.0/);
    expect((publicBox as HTMLInputElement).checked).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(JSON.parse(api.calls[0]!.init.body as string)).toMatchObject({
      credit: "display-name",
      displayName: "Sayalay K",
      optional: {
        modelTraining: true,
        voiceSynthesis: false,
        datasetRelease: false,
        publicRelease: false,
      },
    });
  });

  it("reloads when the agreement changed, and says so when saving failed", async () => {
    const changed = fakeApi({ [accept]: { status: 409 } });
    const props = open(changed);
    fireEvent.click(screen.getByLabelText("I confirm that I am 18 or older."));
    fireEvent.click(
      screen.getByRole("button", { name: "Accept and continue" }),
    );
    await waitFor(() => expect(props.onChanged).toHaveBeenCalled());
    cleanup();
    open(fakeApi({ [accept]: { status: 500 } }));
    fireEvent.click(screen.getByLabelText("I confirm that I am 18 or older."));
    fireEvent.click(
      screen.getByRole("button", { name: "Accept and continue" }),
    );
    await screen.findByText(/could not be saved|That could not be saved/);
  });

  it("says what the required agreement covers, before the optional uses", () => {
    open(fakeApi({}));
    const uses = screen.getByTestId("required-uses");
    expect(uses.textContent).toContain("What you agree to by accepting");
    // The wording is the published text, in the person's language.
    expect(uses.textContent).toContain("Use them in lessons.");
    expect(uses.querySelector("[lang]")?.getAttribute("lang")).toBe("en");
    expect(uses.textContent).toContain(
      "Without a tick below, Win Metta will not publish your recordings for the public, use them to train other speech or language models",
    );
    expect(
      screen.getByText(/A change applies only to recordings you send after it/),
    ).toBeTruthy();
    const optional = screen.getByText(/Optional\. Leave unticked/);
    expect(
      uses.compareDocumentPosition(optional) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("marks the wording as a draft", () => {
    open(fakeApi({}));
    expect(screen.getByRole("note").textContent).toMatch(/not been reviewed/);
  });
});

describe("TakeFlow", () => {
  const flow = (api: ReturnType<typeof fakeApi>) =>
    wrap(
      api,
      <TakeFlow
        request={sampleRequest}
        onDone={() => {}}
        onReport={() => {}}
      />,
    );
  const agreement = { agreement: { version: "v1", texts: SAMPLE_TEXTS } };

  it("asks for the agreement first when it is not accepted", async () => {
    flow(
      fakeApi({
        "GET /agreement": { data: { ...agreement, accepted: false } },
      }),
    );
    await screen.findByTestId("agreement");
    expect(screen.queryByTestId("recorder")).toBeNull();
  });

  it("goes straight to recording once accepted", async () => {
    flow(
      fakeApi({ "GET /agreement": { data: { ...agreement, accepted: true } } }),
    );
    await screen.findByTestId("recorder");
    expect(screen.getByText("Namo tassa bhagavato")).toBeTruthy();
  });

  it("says so when no agreement is published", async () => {
    flow(fakeApi({ "GET /agreement": { status: 404 } }));
    await screen.findByText(/no agreement is published/);
  });
});

describe("report sink", () => {
  const report = {
    kind: "problem" as const,
    message: "x",
    appVersion: "1",
    browser: "Chrome 130",
    sentAt: "2026-12-04T12:00:00Z",
  };

  it("posts the report to the API", async () => {
    const api = fakeApi({
      "POST /reports": { status: 201, data: { id: "1" } },
    });
    await apiReportSink(api.client).send(report);
    expect(JSON.parse(api.calls[0]!.init.body as string)).toEqual(report);
  });

  it("throws when the API refuses, so the dialog reports a failure", async () => {
    const api = fakeApi({ "POST /reports": { status: 401 } });
    await expect(apiReportSink(api.client).send(report)).rejects.toThrow();
  });
});
