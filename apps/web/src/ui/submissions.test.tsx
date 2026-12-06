import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiProvider } from "../api/client";
import type { MyTake } from "../api/types";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { fakeApi, sampleRequest } from "../test-support/fake-api";
import { Submissions, useMyTakes } from "./Submissions";

afterEach(cleanup);

const take = (over: Partial<MyTake> = {}): MyTake => ({
  id: "t1",
  requestId: "r1",
  status: "submitted",
  createdAt: "2026-12-05T10:00:00.000Z",
  ...over,
});

/** Both parts, in the order the home page shows them (attention first, history last). */
function Page({
  requests,
  onOpen,
}: {
  requests: (typeof sampleRequest)[];
  onOpen: () => void;
}) {
  const sent = { requests, onOpen, ...useMyTakes() };
  return (
    <>
      <Submissions {...sent} part="attention" />
      <p>— the request lists —</p>
      <Submissions {...sent} part="history" />
    </>
  );
}

function show(
  takes: MyTake[] | null,
  requests = [sampleRequest],
  onOpen = () => {},
) {
  const api = fakeApi(takes ? { "GET /takes/mine": { data: takes } } : {});
  render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>
        <Page requests={requests} onOpen={onOpen} />
      </ApiProvider>
    </LocaleProvider>,
  );
  return api;
}

describe("Submissions", () => {
  it("shows nothing when the contributor has sent nothing", async () => {
    const api = show([]);
    await waitFor(() =>
      expect(api.calls.some((c) => c.path === "/takes/mine")).toBe(true),
    );
    // Let the answer be handled before looking.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByTestId("submissions")).toBeNull();
  });

  it("says a recording is waiting for review, with its target", async () => {
    show([take()]);
    const card = await screen.findByTestId("submission");
    expect(card.textContent).toContain("Waiting for review");
    expect(card.textContent).toContain("Namo tassa bhagavato");
  });

  it("thanks the contributor for an approved recording", async () => {
    show([take({ status: "approved", decision: { at: "x" } })]);
    expect((await screen.findByTestId("submission")).textContent).toContain(
      "Approved",
    );
  });

  it("shows the curator's note on a sent-back recording and opens the recorder", async () => {
    const onOpen = vi.fn();
    show(
      [
        take({
          status: "needs-retake",
          decision: { at: "x", note: "Too quiet, please move closer." },
        }),
      ],
      [sampleRequest],
      onOpen,
    );
    const card = await screen.findByTestId("submission");
    expect(card.textContent).toContain("Please record this again");
    expect(card.textContent).toContain("Too quiet, please move closer.");
    fireEvent.click(screen.getByRole("button", { name: "Record again" }));
    expect(onOpen).toHaveBeenCalledWith(sampleRequest);
  });

  it("stops asking once the contributor has recorded it again", async () => {
    show([
      take({
        id: "old",
        status: "needs-retake",
        createdAt: "2026-12-05T09:00:00.000Z",
        decision: { at: "x", note: "Too quiet." },
      }),
      take({ id: "new", createdAt: "2026-12-05T11:00:00.000Z" }),
    ]);
    const cards = await screen.findAllByTestId("submission");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toContain("Waiting for review");
    expect(cards[1]!.textContent).toContain("you have recorded it again");
    expect(screen.queryByText(/Too quiet/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Record again" })).toBeNull();
  });

  it("shows the note but no button when the request is no longer theirs", async () => {
    show(
      [take({ status: "needs-retake", decision: { at: "x", note: "Again." } })],
      [],
    );
    const card = await screen.findByTestId("submission");
    expect(card.textContent).toContain("Again.");
    expect(screen.queryByRole("button", { name: "Record again" })).toBeNull();
  });

  it("puts a take that needs a new recording above the lists, and the rest below", async () => {
    show([
      take({ id: "ok", status: "approved", decision: { at: "x" } }),
      take({
        id: "back",
        requestId: "r2",
        status: "needs-retake",
        createdAt: "2026-12-05T08:00:00.000Z",
        decision: { at: "x", note: "Again." },
      }),
    ]);
    const attention = await screen.findByTestId("attention");
    const history = screen.getByTestId("submissions");
    const lists = screen.getByText("— the request lists —");
    expect(attention.textContent).toContain("Needs your attention");
    expect(attention.textContent).toContain("Again.");
    expect(history.textContent).toContain("Approved");
    expect(history.textContent).not.toContain("Again.");
    expect(
      attention.compareDocumentPosition(lists) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      lists.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("has no attention section when nothing needs a new recording", async () => {
    show([take()]);
    await screen.findByTestId("submissions");
    expect(screen.queryByTestId("attention")).toBeNull();
  });

  it("says when the list could not be loaded", async () => {
    show(null);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
