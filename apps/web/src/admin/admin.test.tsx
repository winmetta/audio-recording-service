import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { ApiProvider } from "../api/client";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { navigate } from "../route";
import { fakeApi } from "../test-support/fake-api";
import { AdminArea } from "./AdminArea";
import { AgreementAdmin } from "./AgreementAdmin";
import { Invitations } from "./Invitations";
import { Reports } from "./Reports";
import { Uses } from "./Uses";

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

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const future = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();
const invite = (id: string, extra: object = {}) => ({
  id,
  email: `${id}@example.test`,
  role: "contributor",
  createdAt: past,
  expiresAt: future,
  ...extra,
});
const sentBody = (api: ReturnType<typeof fakeApi>, method: string) =>
  JSON.parse(api.calls.find((c) => c.method === method)!.init.body as string);

describe("admin navigation", () => {
  const session = (role: string) => ({
    "GET /auth/get-session": {
      data: { user: { id: "u", email: "a@example.test", role } },
    },
    "GET /requests?view=mine": { data: [] },
    "GET /takes/mine": { data: [] },
    "GET /requests?view=available": { data: [] },
    "GET /invitations": { data: [] },
    "GET /reports?handled=false": { data: [] },
    "GET /reports/groups": { data: [] },
    "GET /agreement": { status: 404, data: { error: "no-agreement" } },
  });
  const supported = { ok: true, mimeType: "audio/webm;codecs=opus" } as const;

  it("shows the Admin area to an admin and opens it", async () => {
    wrap(fakeApi(session("admin")), <App support={supported} />);
    fireEvent.click(await screen.findByRole("button", { name: "Admin" }));
    expect(await screen.findByTestId("admin")).toBeTruthy();
  });

  it("swaps /admin for the first tab's own path, and keeps a tab path on reload", async () => {
    window.history.replaceState(null, "", "/admin");
    const view = wrap(fakeApi(session("admin")), <App support={supported} />);
    expect(await screen.findByTestId("admin")).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/invitations");
    view.unmount();
    window.history.replaceState(null, "", "/admin/reports");
    wrap(fakeApi(session("admin")), <App support={supported} />);
    expect(await screen.findByTestId("reports")).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/reports");
  });

  it("shows no Admin area to a curator or a contributor", async () => {
    for (const role of ["curator", "contributor"]) {
      const view = wrap(fakeApi(session(role)), <App support={supported} />);
      await screen.findByText("Report a problem or suggestion");
      expect(screen.queryByRole("button", { name: "Admin" })).toBeNull();
      view.unmount();
    }
  });

  it("gives someone who is both curator and admin both areas", async () => {
    wrap(
      fakeApi({
        ...session("curator,admin"),
        "GET /requests?view=all": { data: [] },
        "GET /targets": { data: [] },
      }),
      <App support={supported} />,
    );
    expect(await screen.findByRole("button", { name: "Admin" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Manage requests" }),
    ).toBeTruthy();
  });
});

describe("Invitations", () => {
  it("lists them with their status and cancels only a waiting one", async () => {
    const api = fakeApi({
      "GET /invitations": {
        data: [
          invite("waiting"),
          invite("used", { usedAt: past }),
          invite("cancelled", { cancelledAt: past }),
          invite("old", { expiresAt: past }),
        ],
      },
      "DELETE /invitations/waiting": { status: 204 },
    });
    wrap(api, <Invitations />);
    const rows = await screen.findAllByTestId("invitation");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Waiting"),
      expect.stringContaining("Used"),
      expect.stringContaining("Cancelled"),
      expect.stringContaining("Expired"),
    ]);
    expect(
      screen.getAllByRole("button", { name: "Cancel invitation" }),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));
    await waitFor(() =>
      expect(api.calls.some((c) => c.method === "DELETE")).toBe(true),
    );
  });

  it("sends the email, role and days, then clears the field", async () => {
    const api = fakeApi({
      "GET /invitations": { data: [] },
      "POST /invitations": { status: 201, data: invite("new") },
    });
    wrap(api, <Invitations />);
    const email = await screen.findByLabelText("Email address");
    fireEvent.change(email, { target: { value: " New@Example.test " } });
    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "curator" },
    });
    fireEvent.change(screen.getByLabelText("Valid for (days)"), {
      target: { value: "14" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));
    await waitFor(() => expect((email as HTMLInputElement).value).toBe(""));
    expect((screen.getByLabelText("Role") as HTMLSelectElement).value).toBe(
      "contributor",
    );
    expect(sentBody(api, "POST")).toEqual({
      email: "New@Example.test",
      role: "curator",
      expiresInDays: 14,
    });
  });

  it("shows a failure and keeps the typed address", async () => {
    const api = fakeApi({
      "GET /invitations": { data: [] },
      "POST /invitations": { status: 400, data: { error: "invalid" } },
    });
    wrap(api, <Invitations />);
    const email = await screen.findByLabelText("Email address");
    fireEvent.change(email, { target: { value: "x@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((email as HTMLInputElement).value).toBe("x@example.test");
  });

  it("says when the list could not be loaded", async () => {
    wrap(fakeApi({}), <Invitations />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});

describe("Reports", () => {
  const report = (id: string, sentAt: string) => ({
    id,
    userId: "user-abcdef123",
    kind: "problem",
    message: `message ${id}`,
    errorCode: "recording-failed",
    appVersion: "1",
    browser: "Chrome",
    sentAt,
    handled: false,
  });

  it("lists open reports newest first, with repeated problems", async () => {
    wrap(
      fakeApi({
        "GET /reports?handled=false": {
          data: [
            report("old", "2026-01-01T00:00:00.000Z"),
            report("new", "2026-02-01T00:00:00.000Z"),
          ],
        },
        "GET /reports/groups": {
          data: [
            {
              by: "user",
              id: "user-abcdef123",
              errorCode: "recording-failed",
              count: 2,
            },
          ],
        },
      }),
      <Reports />,
    );
    const items = await screen.findAllByTestId("report");
    expect(items[0]!.textContent).toContain("message new");
    expect(items[1]!.textContent).toContain("message old");
    expect(screen.getByText(/Same person/).textContent).toContain("2 reports");
  });

  it("marks a report as handled and loads the list again", async () => {
    let open = [report("a", "2026-01-01T00:00:00.000Z")];
    const api = fakeApi({
      "GET /reports?handled=false": () => ({ data: open }),
      "GET /reports/groups": { data: [] },
      "POST /reports/a/handled": () => {
        open = [];
        return { data: {} };
      },
    });
    wrap(api, <Reports />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark as handled" }),
    );
    expect(await screen.findByText("No open reports.")).toBeTruthy();
  });

  it("shows a failure to mark a report", async () => {
    wrap(
      fakeApi({
        "GET /reports?handled=false": {
          data: [report("a", "2026-01-01T00:00:00.000Z")],
        },
        "GET /reports/groups": { data: [] },
        "POST /reports/a/handled": { status: 404 },
      }),
      <Reports />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark as handled" }),
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});

describe("AgreementAdmin", () => {
  it("shows the current version and publishes only after the confirmation", async () => {
    const api = fakeApi({
      "GET /agreement": {
        data: {
          agreement: { version: "v1", texts: SAMPLE_TEXTS },
          accepted: true,
        },
      },
      "PUT /agreement": { status: 201, data: {} },
    });
    wrap(api, <AgreementAdmin />);
    expect((await screen.findByText("v1")).textContent).toBe("v1");
    const publish = screen.getByRole("button", { name: "Publish" });
    expect((publish as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("New version"), {
      target: { value: " v2 " },
    });
    // The text areas start from the current wording.
    expect(
      (screen.getByLabelText("English agreement text") as HTMLTextAreaElement)
        .value,
    ).toBe(SAMPLE_TEXTS.en);
    fireEvent.change(screen.getByLabelText("English agreement text"), {
      target: { value: "  New English  " },
    });
    fireEvent.change(screen.getByLabelText("Myanmar agreement text"), {
      target: { value: "မြန်မာ အသစ်" },
    });
    fireEvent.click(screen.getByLabelText("I understand"));
    fireEvent.click(publish);
    await waitFor(() =>
      expect(api.calls.some((c) => c.method === "PUT")).toBe(true),
    );
    expect(sentBody(api, "PUT")).toEqual({
      version: "v2",
      texts: { en: "New English", my: "မြန်မာ အသစ်" },
    });
    await waitFor(() =>
      expect(
        (screen.getByLabelText("New version") as HTMLInputElement).value,
      ).toBe(""),
    );
    expect(
      (screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("does not publish under the current version name", async () => {
    const api = fakeApi({
      "GET /agreement": {
        data: {
          agreement: { version: "v1", texts: SAMPLE_TEXTS },
          accepted: true,
        },
      },
      "PUT /agreement": { status: 201, data: {} },
    });
    wrap(api, <AgreementAdmin />);
    fireEvent.change(await screen.findByLabelText("New version"), {
      target: { value: "v1" },
    });
    fireEvent.click(screen.getByLabelText("I understand"));
    expect(screen.getByRole("alert").textContent).toContain("current version");
    const publish = screen.getByRole("button", { name: "Publish" });
    expect((publish as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(publish.closest("form")!);
    expect(api.calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("will not publish without both texts, or Myanmar text that is not in Myanmar script", async () => {
    const api = fakeApi({
      "GET /agreement": { status: 404 },
      "PUT /agreement": { status: 201, data: {} },
    });
    wrap(api, <AgreementAdmin />);
    fireEvent.change(await screen.findByLabelText("New version"), {
      target: { value: "v1" },
    });
    fireEvent.click(screen.getByLabelText("I understand"));
    const publish = screen.getByRole("button", {
      name: "Publish",
    }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("English agreement text"), {
      target: { value: "English" },
    });
    expect(publish.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Myanmar agreement text"), {
      target: { value: "English again" },
    });
    expect(screen.getByRole("alert").textContent).toContain("Myanmar script");
    expect(publish.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Myanmar agreement text"), {
      target: { value: "မြန်မာ" },
    });
    expect(publish.disabled).toBe(false);
  });

  it("says so when no agreement exists yet", async () => {
    wrap(fakeApi({ "GET /agreement": { status: 404 } }), <AgreementAdmin />);
    expect(
      await screen.findByText("No agreement has been published yet."),
    ).toBeTruthy();
  });

  it("shows a failure to publish and keeps the form", async () => {
    wrap(
      fakeApi({
        "GET /agreement": { status: 404 },
        "PUT /agreement": { status: 400 },
      }),
      <AgreementAdmin />,
    );
    fireEvent.change(await screen.findByLabelText("New version"), {
      target: { value: "v1" },
    });
    fireEvent.change(screen.getByLabelText("English agreement text"), {
      target: { value: "English" },
    });
    fireEvent.change(screen.getByLabelText("Myanmar agreement text"), {
      target: { value: "မြန်မာ" },
    });
    fireEvent.click(screen.getByLabelText("I understand"));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(
      (screen.getByLabelText("New version") as HTMLInputElement).value,
    ).toBe("v1");
  });
});

describe("AdminArea", () => {
  const routes = {
    "GET /invitations": { data: [] },
    "GET /reports?handled=false": { data: [] },
    "GET /reports/groups": { data: [] },
    "GET /agreement": { status: 404 },
    "GET /uses": { status: 500 },
  };
  const headings = (area: HTMLElement) =>
    within(area)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);

  it("shows one section at a time, each tab with its own path", async () => {
    navigate({ name: "admin-invitations" });
    wrap(fakeApi(routes), <AdminArea />);
    const area = await screen.findByTestId("admin");
    expect(headings(area)).toEqual(["Invitations"]);
    expect(area.textContent).toContain(
      "Admins do not have access to recordings",
    );
    const tabs = within(area).getByRole("navigation", {
      name: "Admin sections",
    });
    fireEvent.click(within(tabs).getByRole("button", { name: "Reports" }));
    await waitFor(() =>
      expect(window.location.pathname).toBe("/admin/reports"),
    );
    expect(headings(area)).toEqual(["Reports"]);
    fireEvent.click(within(tabs).getByRole("button", { name: "Agreement" }));
    await waitFor(() =>
      expect(window.location.pathname).toBe("/admin/agreement"),
    );
    expect(headings(area)).toEqual(["Agreement", "Permitted uses"]);
    expect(
      within(tabs)
        .getByRole("button", { name: "Agreement" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("opens the tab named in the address", async () => {
    navigate({ name: "admin-reports" });
    wrap(fakeApi(routes), <AdminArea />);
    expect(headings(await screen.findByTestId("admin"))).toEqual(["Reports"]);
  });

  it("shows a loading line, then a Try again when a list cannot load", async () => {
    navigate({ name: "admin-invitations" });
    let ok = false;
    const api = fakeApi({
      ...routes,
      "GET /invitations": () =>
        ok ? { data: [invite("a")] } : { status: 500 },
    });
    wrap(api, <AdminArea />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This could not be loaded");
    ok = true;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("invitation")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Uses", () => {
  it("shows how many approved recordings each use may include", async () => {
    wrap(
      fakeApi({
        "GET /uses": {
          data: {
            approved: 5,
            uses: {
              modelTraining: 3,
              voiceSynthesis: 2,
              datasetRelease: 1,
              publicRelease: 0,
            },
          },
        },
      }),
      <Uses />,
    );
    const section = await screen.findByTestId("uses");
    await waitFor(() =>
      expect(section.textContent).toContain("Approved recordings5"),
    );
    expect(section.textContent).toContain(
      "Train other speech or language models3",
    );
    expect(section.textContent).toContain("Publish under CC BY-NC 4.00");
  });

  it("says so when the counts cannot be loaded", async () => {
    wrap(fakeApi({ "GET /uses": { status: 500 } }), <Uses />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
