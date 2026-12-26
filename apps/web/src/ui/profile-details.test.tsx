import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { ApiProvider } from "../api/client";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { fakeApi } from "../test-support/fake-api";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const signedIn = {
  "GET /auth/get-session": {
    data: { user: { id: "u", email: "a@example.test" } },
  },
  "GET /profile": { data: { fullName: "", userName: "volunteer-k7m4p" } },
};

function open(routes: Parameters<typeof fakeApi>[0] = {}) {
  window.history.replaceState(null, "", "/profile");
  const api = fakeApi({ ...signedIn, ...routes });
  render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>
        <App support={{ ok: true, mimeType: "audio/webm;codecs=opus" }} />
      </ApiProvider>
    </LocaleProvider>,
  );
  return api;
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

describe("Profile details", () => {
  it("starts from the neutral name and saves both names", async () => {
    const api = open({
      "PUT /profile": {
        data: { fullName: "Sample Person", userName: "volunteer-k7m4p" },
      },
    });
    await screen.findByLabelText("Full name");
    expect(window.location.pathname).toBe("/profile/details");
    expect(field("User name").value).toBe("volunteer-k7m4p");
    expect(screen.getByText("a@example.test")).toBeTruthy();
    expect(screen.getByText(/Curators and admins can see/)).toBeTruthy();

    fireEvent.change(field("Full name"), {
      target: { value: "Sample Person" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Your profile is saved.")).toBeTruthy();
    const put = api.calls.find((c) => c.method === "PUT")!;
    expect(JSON.parse(put.init.body as string)).toEqual({
      fullName: "Sample Person",
      userName: "volunteer-k7m4p",
    });
    // The account menu follows the save.
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(screen.getByText("Contributor · Sample Person")).toBeTruthy();
  });

  it("says a name is taken while typing and offers two others", async () => {
    open({
      "GET /profile/user-name?value=river": {
        data: {
          available: false,
          reason: "taken",
          suggestions: ["river-abc", "river-def"],
        },
      },
    });
    await screen.findByLabelText("User name");
    fireEvent.change(field("User name"), { target: { value: "river" } });
    expect(await screen.findByText("That name is taken.")).toBeTruthy();
    const save = screen.getByRole("button", { name: "Save" });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "river-def" }));
    await waitFor(() => expect(field("User name").value).toBe("river-def"));
    expect(screen.queryByText("That name is taken.")).toBeNull();
  });

  it("shows the reason when the save is refused", async () => {
    open({
      "PUT /profile": {
        status: 400,
        data: { error: "user-name-reserved" },
      },
    });
    await screen.findByLabelText("Full name");
    fireEvent.change(field("Full name"), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/That name is reserved/)).toBeTruthy();
  });
});
