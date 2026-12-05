import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiProvider } from "../api/client";
import { fakeApi } from "../test-support/fake-api";
import { Inbox } from "./Inbox";

const linkFor = (token: string) =>
  `http://localhost:5173/api/auth/magic-link/verify?token=${token}&callbackURL=%2F`;
const mail = (id: string, to: string, token: string, sentAt: string) => ({
  id,
  to,
  subject: "Your Win Metta sign-in link",
  text: `Hello,\n\nUse this link to sign in to ${to}.\n\n${linkFor(token)}\n\nIf you did not ask, ignore it.\n`,
  sentAt,
  links: [linkFor(token)],
});
// Newest first, like the API.
const newer = mail("e2", "bob@example.test", "bbb", "2026-12-04T12:05:00.000Z");
const older = mail(
  "e1",
  "alice@example.test",
  "aaa",
  "2026-12-04T12:00:00.000Z",
);

function show(routes: Parameters<typeof fakeApi>[0]) {
  render(
    <ApiProvider client={fakeApi(routes).client}>
      <Inbox />
    </ApiProvider>,
  );
}

afterEach(cleanup);

describe("dev inbox page", () => {
  it("lists the messages on the left and opens the newest on the right", async () => {
    show({ "GET /dev/inbox": { data: [newer, older] } });
    const list = await screen.findByTestId("inbox-list");
    expect(within(list).getByText("bob@example.test")).toBeTruthy();
    expect(within(list).getByText("alice@example.test")).toBeTruthy();
    // A preview line, not the greeting or the web address.
    expect(
      within(list).getAllByText(/Use this link to sign in to/),
    ).toHaveLength(2);

    const pane = screen.getByTestId("inbox-message");
    expect(within(pane).getByText("Your Win Metta sign-in link")).toBeTruthy();
    expect(within(pane).getByText("bob@example.test")).toBeTruthy();
    const anchor = within(pane).getByRole("link", { name: linkFor("bbb") });
    expect(anchor.getAttribute("href")).toBe(linkFor("bbb"));
  });

  it("opens another message when it is clicked", async () => {
    show({ "GET /dev/inbox": { data: [newer, older] } });
    const list = await screen.findByTestId("inbox-list");
    fireEvent.click(within(list).getByText("alice@example.test"));
    const pane = screen.getByTestId("inbox-message");
    expect(
      within(pane).getByRole("link", { name: linkFor("aaa") }),
    ).toBeTruthy();
    expect(
      within(pane).queryByRole("link", { name: linkFor("bbb") }),
    ).toBeNull();
    const buttons = within(list).getAllByRole("button");
    expect(buttons[1]!.getAttribute("aria-current")).toBe("true");
    expect(buttons[0]!.getAttribute("aria-current")).toBeNull();
  });

  it("marks a message unread until it is opened", async () => {
    show({ "GET /dev/inbox": { data: [newer, older] } });
    const list = await screen.findByTestId("inbox-list");
    // The newest is open, so only the other one is unread.
    expect(within(list).getAllByLabelText("unread")).toHaveLength(1);
    fireEvent.click(within(list).getByText("alice@example.test"));
    await waitFor(() =>
      expect(within(list).queryAllByLabelText("unread")).toHaveLength(0),
    );
  });

  it("says when there is no email, and when the API is not reachable", async () => {
    show({ "GET /dev/inbox": { data: [] } });
    await screen.findByText("No email yet.");
    expect(screen.getByText("Select a message to read it.")).toBeTruthy();
    cleanup();
    show({});
    await screen.findByRole("alert");
  });

  it("clears the inbox", async () => {
    let cleared = false;
    show({
      "GET /dev/inbox": () => ({ data: cleared ? [] : [newer, older] }),
      "DELETE /dev/inbox": () => {
        cleared = true;
        return { status: 204 };
      },
    });
    await screen.findByTestId("inbox-list");
    fireEvent.click(screen.getByRole("button", { name: "Clear inbox" }));
    await waitFor(() => expect(screen.getByText("No email yet.")).toBeTruthy());
  });
});
