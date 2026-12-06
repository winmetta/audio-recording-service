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
import { Profile } from "./Profile";

afterEach(cleanup);

const optional = {
  modelTraining: true,
  voiceSynthesis: false,
  datasetRelease: false,
  publicRelease: false,
};
const accepted = {
  agreement: { version: "v1", textKey: "k" },
  accepted: true,
  choices: { credit: "name", optional },
};

function show(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>
        <Profile />
      </ApiProvider>
    </LocaleProvider>,
  );
  return api;
}

describe("Profile", () => {
  it("shows the current choices and saves a change", async () => {
    const api = show({
      "GET /agreement": { data: accepted },
      "PUT /agreement/choices": { data: { saved: true } },
    });
    const training = await screen.findByLabelText(/train speech or language/);
    expect((training as HTMLInputElement).checked).toBe(true);
    expect(
      screen.getAllByText(/applies only to recordings you send after/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/does not take those back/)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "With my name" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByLabelText(/synthetic voices/));
    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));
    expect(await screen.findByText(/Saved\./)).toBeTruthy();
    const sent = JSON.parse(
      api.calls.find((c) => c.method === "PUT")!.init.body as string,
    );
    expect(sent).toEqual({
      credit: "name",
      optional: { ...optional, voiceSynthesis: true },
    });
  });

  it("needs a display name for that credit", async () => {
    show({ "GET /agreement": { data: accepted } });
    fireEvent.click(
      await screen.findByRole("button", { name: "With a display name" }),
    );
    const save = screen.getByRole("button", {
      name: "Save choices",
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Daw Mya" },
    });
    expect(save.disabled).toBe(false);
  });

  it("says so when a save fails, and when the agreement is not accepted yet", async () => {
    show({
      "GET /agreement": { data: accepted },
      "PUT /agreement/choices": { status: 500 },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Save choices" }),
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
    cleanup();
    show({
      "GET /agreement": {
        data: { agreement: { version: "v1", textKey: "k" }, accepted: false },
      },
    });
    expect(await screen.findByText(/not accepted the agreement/)).toBeTruthy();
  });

  it("opens from the account menu", async () => {
    const api = fakeApi({
      "GET /auth/get-session": {
        data: { user: { id: "u", email: "a@example.test" } },
      },
      "GET /requests?view=mine": { data: [] },
      "GET /requests?view=available": { data: [] },
      "GET /takes/mine": { data: [] },
      "GET /agreement": { data: accepted },
    });
    render(
      <LocaleProvider storage={null} browserLanguages={["en"]}>
        <ApiProvider client={api.client}>
          <App support={{ ok: true, mimeType: "audio/webm;codecs=opus" }} />
        </ApiProvider>
      </LocaleProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Your choices" }));
    await waitFor(() => expect(window.location.pathname).toBe("/profile"));
    expect(await screen.findByTestId("profile")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Admin" })).toBeNull();
  });
});
