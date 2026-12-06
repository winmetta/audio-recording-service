import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiProvider } from "../api/client";
import { fakeApi } from "../test-support/fake-api";
import { DevTools } from "./DevTools";
import { useState } from "react";

afterEach(cleanup);

function show(routes: Parameters<typeof fakeApi>[0]) {
  render(
    <ApiProvider client={fakeApi(routes).client}>
      <DevTools />
    </ApiProvider>,
  );
}

const signedIn = {
  data: { user: { id: "u1", email: "alice@example.test", role: "curator" } },
};

describe("floating dev tools", () => {
  it("links to the dev inbox and shows how many emails it holds", async () => {
    show({
      "GET /dev/inbox": { data: [{ id: "1" }, { id: "2" }] },
      "GET /auth/get-session": { data: null },
    });
    const link = screen.getByRole("link", { name: /Dev inbox/ });
    expect(link.getAttribute("href")).toBe("/inbox");
    await screen.findByLabelText("2 emails");
  });

  it("uses the singular for one email", async () => {
    show({
      "GET /dev/inbox": { data: [{ id: "1" }] },
      "GET /auth/get-session": { data: null },
    });
    await screen.findByLabelText("1 email");
  });

  it("shows who is signed in, with the role", async () => {
    show({ "GET /dev/inbox": { data: [] }, "GET /auth/get-session": signedIn });
    const status = await screen.findByText("alice@example.test");
    expect(status.closest("[data-testid=dev-session]")!.textContent).toBe(
      "●Signed in as alice@example.test (curator)",
    );
    expect(screen.getByTestId("dev-session").getAttribute("title")).toBe(
      "User id: u1",
    );
  });

  it("shows signed out when there is no session", async () => {
    show({
      "GET /dev/inbox": { data: [] },
      "GET /auth/get-session": { data: null },
    });
    await screen.findByText("Signed out");
  });

  it("says the session is unknown, and shows no count, when the API is unreachable", async () => {
    show({});
    await screen.findByText("Session unknown");
    expect(screen.getByRole("link", { name: /Dev inbox/ })).toBeTruthy();
    expect(screen.queryByLabelText(/email/)).toBeNull();
  });
});

describe("quick sign-in emails", () => {
  /** A controlled field like the real sign-in form's. */
  function Field() {
    const [value, setValue] = useState("");
    return (
      <input
        type="email"
        aria-label="Email address"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    );
  }

  function showWithField(session: unknown) {
    render(
      <ApiProvider
        client={
          fakeApi({
            "GET /dev/inbox": { data: [] },
            "GET /auth/get-session": session,
          } as Parameters<typeof fakeApi>[0]).client
        }
      >
        <Field />
        <DevTools />
      </ApiProvider>,
    );
  }

  it("fills the sign-in email from the list when signed out", async () => {
    showWithField({ data: null });
    fireEvent.click(await screen.findByRole("button", { name: "Signed out" }));
    fireEvent.click(screen.getByRole("button", { name: /admin@example.test/ }));
    const input = screen.getByLabelText("Email address") as HTMLInputElement;
    expect(input.value).toBe("admin@example.test");
    // The list closes after a choice.
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("closes the list with Escape, and shows no list while signed in", async () => {
    showWithField({ data: null });
    fireEvent.click(await screen.findByRole("button", { name: "Signed out" }));
    expect(screen.getByRole("group")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("group")).toBeNull();
    cleanup();
    showWithField(signedIn);
    await screen.findByText("alice@example.test");
    expect(screen.queryByRole("button", { name: "Signed out" })).toBeNull();
  });

  it("says so when there is no sign-in field on the page", async () => {
    render(
      <ApiProvider
        client={
          fakeApi({
            "GET /dev/inbox": { data: [] },
            "GET /auth/get-session": { data: null },
          }).client
        }
      >
        <DevTools />
      </ApiProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Signed out" }));
    fireEvent.click(
      screen.getByRole("button", { name: /curator@example.test/ }),
    );
    expect(screen.getByText("Open the sign-in form first.")).toBeTruthy();
  });
});
