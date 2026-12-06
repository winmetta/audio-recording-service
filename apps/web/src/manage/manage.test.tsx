import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { ApiProvider } from "../api/client";
import type { ManagedRequestView } from "../api/types";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { fakeApi, sampleRequest } from "../test-support/fake-api";
import { ManageArea } from "./ManageArea";
import { ManagedRequests } from "./ManagedRequests";
import { RequestForm } from "./RequestForm";
import { TargetForm } from "./TargetForm";

function wrap(api: ReturnType<typeof fakeApi>, node: ReactNode) {
  return render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>{node}</ApiProvider>
    </LocaleProvider>,
  );
}

afterEach(cleanup);

const body = (api: ReturnType<typeof fakeApi>, index = 0) =>
  JSON.parse(api.calls[index]!.init.body as string);

const managed: ManagedRequestView = {
  ...sampleRequest,
  claimCount: 1,
  instructions: { version: 2, text: "Say it twice, slowly." },
  instructionHistory: [
    { version: 1, text: "Say it once, calmly.", createdAt: "x" },
    { version: 2, text: "Say it twice, slowly.", createdAt: "y" },
  ],
  assignees: [],
  claims: ["user/with space"],
};

describe("curator navigation", () => {
  const session = (role: string) => ({
    "GET /auth/get-session": {
      data: { user: { id: "u", email: "a@example.test", role } },
    },
    "GET /requests?view=mine": { data: [] },
    "GET /takes/mine": { data: [] },
    "GET /requests?view=available": { data: [] },
    "GET /requests?view=all": { data: [managed] },
    "GET /targets": { data: [] },
  });
  const supported = { ok: true, mimeType: "audio/webm;codecs=opus" } as const;

  it("shows the Manage area to a curator and switches to it", async () => {
    wrap(fakeApi(session("curator")), <App support={supported} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Manage requests" }),
    );
    await screen.findByTestId("manage");
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    await screen.findByTestId("requests");
  });

  it("shows no Manage area to a contributor, or to an admin alone", async () => {
    for (const role of ["contributor", "admin"]) {
      wrap(fakeApi(session(role)), <App support={supported} />);
      await screen.findByTestId("requests");
      expect(
        screen.queryByRole("button", { name: "Manage requests" }),
      ).toBeNull();
      cleanup();
    }
  });
});

describe("TargetForm", () => {
  it("creates a target with its written forms, and clears the form", async () => {
    const api = fakeApi({ "POST /targets": { status: 201 } });
    const onCreated = vi.fn();
    wrap(api, <TargetForm onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: " Namo tassa bhagavato " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Add another written form" }),
    );
    const texts = screen.getAllByLabelText("Text");
    fireEvent.change(texts[1]!, { target: { value: "နမော တဿ ဘဂဝတော" } });
    fireEvent.change(screen.getAllByLabelText("Script")[1]!, {
      target: { value: "Mymr" },
    });
    fireEvent.change(screen.getByLabelText("Pronunciation and context"), {
      target: { value: "Opening line" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create target" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(body(api)).toEqual({
      spokenLanguage: "pi",
      writtenForms: [
        { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
        { text: "နမော တဿ ဘဂဝတော", language: "pi", script: "Mymr" },
      ],
      context: "Opening line",
    });
    expect((screen.getByLabelText("Text") as HTMLInputElement).value).toBe("");
  });

  it("sends the tradition only when given, and can remove a form", async () => {
    const api = fakeApi({ "POST /targets": { status: 201 } });
    wrap(api, <TargetForm onCreated={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Add another written form" }),
    );
    fireEvent.click(
      screen.getAllByRole("button", { name: "Remove this form" })[0]!,
    );
    expect(screen.getAllByLabelText("Text")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Pronunciation and context"), {
      target: { value: "c" },
    });
    fireEvent.change(screen.getByLabelText("Tradition (optional)"), {
      target: { value: "Burmese recitation" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create target" }));
    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(body(api).tradition).toBe("Burmese recitation");
  });

  it("limits the written forms to three and shows a save failure", async () => {
    const api = fakeApi({ "POST /targets": { status: 400 } });
    wrap(api, <TargetForm onCreated={() => {}} />);
    const add = () =>
      screen.queryByRole("button", { name: "Add another written form" });
    fireEvent.click(add()!);
    fireEvent.click(add()!);
    expect(add()).toBeNull();
    for (const box of screen.getAllByLabelText("Text")) {
      fireEvent.change(box, { target: { value: "x" } });
    }
    fireEvent.change(screen.getByLabelText("Pronunciation and context"), {
      target: { value: "c" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create target" }));
    await screen.findByText(/could not be saved/);
  });
});

describe("RequestForm", () => {
  const targets = [sampleRequest.target];

  it("asks for a target first when there are none", () => {
    wrap(fakeApi({}), <RequestForm targets={[]} onCreated={() => {}} />);
    expect(screen.getByText("Create a target first.")).toBeTruthy();
  });

  it("creates a request once a target is chosen", async () => {
    const api = fakeApi({ "POST /requests": { status: 201 } });
    const onCreated = vi.fn();
    wrap(api, <RequestForm targets={targets} onCreated={onCreated} />);
    const submit = screen.getByRole("button", { name: "Create request" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Target"), {
      target: { value: "t1" },
    });
    fireEvent.change(
      screen.getByLabelText("Instructions for the contributor"),
      {
        target: { value: " Say it once. " },
      },
    );
    fireEvent.change(screen.getByLabelText("How many speakers"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByLabelText("Open for any contributor to claim"));
    fireEvent.click(submit);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(body(api)).toEqual({
      targetId: "t1",
      instructions: "Say it once.",
      desiredSpeakers: 3,
      open: false,
      assignees: [],
    });
  });
});

describe("ManagedRequests", () => {
  it("shows the target, the latest instructions, the history and the claims", () => {
    wrap(
      fakeApi({}),
      <ManagedRequests requests={[managed]} onChanged={() => {}} />,
    );
    const card = screen.getByTestId("managed-request");
    expect(within(card).getByText("Namo tassa bhagavato")).toBeTruthy();
    expect(
      within(card).getByText(/version 2: Say it twice, slowly\./),
    ).toBeTruthy();
    expect(within(card).getByText(/1 \/ 2 claimed/)).toBeTruthy();
    expect(within(card).getByText(/Open to claim/)).toBeTruthy();
    expect(within(card).getByText("1: Say it once, calmly.")).toBeTruthy();
  });

  it("releases a claim for the person, then reloads", async () => {
    const api = fakeApi({
      "DELETE /requests/r1/claims/user%2Fwith%20space": {
        data: { status: "released" },
      },
    });
    const onChanged = vi.fn();
    wrap(api, <ManagedRequests requests={[managed]} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.calls[0]!.method).toBe("DELETE");
  });

  it("saves a new instructions version, and reports a failure", async () => {
    const api = fakeApi({ "POST /requests/r1/instructions": { status: 201 } });
    const onChanged = vi.fn();
    wrap(api, <ManagedRequests requests={[managed]} onChanged={onChanged} />);
    fireEvent.change(screen.getByLabelText(/New instructions/), {
      target: { value: " Say it three times. " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save new version" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(body(api)).toEqual({ text: "Say it three times." });
    cleanup();
    wrap(
      fakeApi({ "POST /requests/r1/instructions": { status: 400 } }),
      <ManagedRequests requests={[managed]} onChanged={() => {}} />,
    );
    fireEvent.change(screen.getByLabelText(/New instructions/), {
      target: { value: "x" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save new version" }));
    await screen.findByText(/could not be saved/);
  });

  it("says when there are no requests", () => {
    wrap(fakeApi({}), <ManagedRequests requests={[]} onChanged={() => {}} />);
    expect(screen.getByText(/There are no requests yet/)).toBeTruthy();
  });
});

describe("ManageArea", () => {
  it("loads every request and the targets", async () => {
    const api = fakeApi({
      "GET /requests?view=all": { data: [managed] },
      "GET /targets": { data: [sampleRequest.target] },
    });
    wrap(api, <ManageArea />);
    await screen.findByTestId("managed-request");
    // Both forms stay closed until their button is pressed.
    expect(screen.queryByTestId("request-form")).toBeNull();
    expect(screen.queryByTestId("target-form")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New request" }));
    expect(screen.getByTestId("request-form")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New target" }));
    expect(screen.queryByTestId("request-form")).toBeNull();
    expect(screen.getByTestId("target-form")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("target-form")).toBeNull();
  });

  it("closes the form after a target is created", async () => {
    const api = fakeApi({
      "GET /requests?view=all": { data: [] },
      "GET /targets": { data: [] },
      "POST /targets": { status: 201 },
    });
    wrap(api, <ManageArea />);
    fireEvent.click(await screen.findByRole("button", { name: "New target" }));
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Pronunciation and context"), {
      target: { value: "c" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create target" }));
    await waitFor(() => expect(screen.queryByTestId("target-form")).toBeNull());
  });

  it("tells the curator when it cannot load", async () => {
    wrap(fakeApi({}), <ManageArea />);
    await screen.findByText(/could not be loaded/);
  });
});
