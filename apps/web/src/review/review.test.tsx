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
import type { ManagedRequestView, TakeView } from "../api/types";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { fakeApi, sampleRequest } from "../test-support/fake-api";
import { ReviewArea } from "./ReviewArea";

function wrap(api: ReturnType<typeof fakeApi>, node: ReactNode) {
  return render(
    <LocaleProvider storage={null} browserLanguages={["en"]}>
      <ApiProvider client={api.client}>{node}</ApiProvider>
    </LocaleProvider>,
  );
}

afterEach(cleanup);

const request: ManagedRequestView = {
  ...sampleRequest,
  instructionHistory: [
    { version: 1, text: "Say it once, calmly.", createdAt: "x" },
  ],
  assignees: [],
  claims: [],
};
const take: TakeView = {
  id: "take/1",
  requestId: "r1",
  requestVersion: 1,
  userId: "user-abcdef123",
  source: "recorder",
  sizeBytes: 100,
  clientDurationMs: 1500,
  status: "submitted",
  createdAt: "2026-12-05T10:00:00.000Z",
};

function routes(over: Record<string, unknown> = {}) {
  let queue: TakeView[] = [take];
  return {
    "GET /takes?status=submitted": () => ({ data: queue }),
    "GET /requests?view=all": { data: [request] },
    "POST /takes/take%2F1/decision": () => {
      queue = [];
      return { data: {} };
    },
    ...over,
  } as Parameters<typeof fakeApi>[0];
}

const body = (api: ReturnType<typeof fakeApi>) =>
  JSON.parse(api.calls.find((c) => c.method === "POST")!.init.body as string);

describe("review navigation", () => {
  const session = (role: string) => ({
    "GET /auth/get-session": {
      data: { user: { id: "u", email: "a@example.test", role } },
    },
    "GET /requests?view=mine": { data: [] },
    "GET /takes/mine": { data: [] },
    "GET /requests?view=available": { data: [] },
    "GET /requests?view=all": { data: [] },
    "GET /targets": { data: [] },
    "GET /takes?status=submitted": { data: [] },
  });
  const supported = { ok: true, mimeType: "audio/webm;codecs=opus" } as const;

  it("shows Review to a curator and opens it", async () => {
    wrap(fakeApi(session("curator")), <App support={supported} />);
    fireEvent.click(await screen.findByRole("button", { name: "Review" }));
    expect(await screen.findByTestId("review")).toBeTruthy();
  });

  it("shows no Review to a contributor or an admin alone", async () => {
    for (const role of ["contributor", "admin"]) {
      const view = wrap(fakeApi(session(role)), <App support={supported} />);
      await screen.findByText("Report a problem or suggestion");
      expect(screen.queryByRole("button", { name: "Review" })).toBeNull();
      view.unmount();
    }
  });
});

describe("ReviewArea", () => {
  it("shows the recording with its target, the instructions given and a private player", async () => {
    wrap(fakeApi(routes()), <ReviewArea />);
    const card = await screen.findByTestId("review-take");
    expect(within(card).getByText("Namo tassa bhagavato")).toBeTruthy();
    expect(card.textContent).toContain("Say it once, calmly.");
    expect(card.textContent).toContain("1.5s");
    expect(card.querySelector("audio")?.getAttribute("src")).toBe(
      "/api/takes/take%2F1/audio",
    );
  });

  it("says when nothing is waiting", async () => {
    wrap(
      fakeApi(routes({ "GET /takes?status=submitted": { data: [] } })),
      <ReviewArea />,
    );
    expect(
      await screen.findByText("No recordings are waiting for review."),
    ).toBeTruthy();
  });

  it("says when the queue could not be loaded", async () => {
    wrap(fakeApi({}), <ReviewArea />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("still shows a recording whose request is no longer listed", async () => {
    wrap(
      fakeApi(routes({ "GET /requests?view=all": { data: [] } })),
      <ReviewArea />,
    );
    expect(await screen.findByText(/no longer listed/)).toBeTruthy();
  });

  it("approves, then loads the queue again", async () => {
    const api = fakeApi(routes());
    wrap(api, <ReviewArea />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    expect(
      await screen.findByText("No recordings are waiting for review."),
    ).toBeTruthy();
    expect(body(api)).toEqual({ decision: "approve" });
    expect(screen.getByRole("status").textContent).toContain("Saved.");
  });

  it("shows one recording at a time and says how many are waiting", async () => {
    const second = {
      ...take,
      id: "take-2",
      createdAt: "2026-12-05T11:00:00.000Z",
    };
    wrap(
      fakeApi(
        routes({ "GET /takes?status=submitted": { data: [take, second] } }),
      ),
      <ReviewArea />,
    );
    await screen.findByTestId("review-take");
    expect(screen.getAllByTestId("review-take")).toHaveLength(1);
    expect(screen.getByText("Recordings waiting: 2")).toBeTruthy();
  });

  it("asks for another take only with a note, and sends it trimmed", async () => {
    const api = fakeApi(routes());
    wrap(api, <ReviewArea />);
    // The note form stays closed until the curator chooses this decision.
    expect(screen.queryByLabelText(/Why another take/)).toBeNull();
    fireEvent.click(
      await screen.findByRole("button", { name: "Ask for another take" }),
    );
    const send = screen.getByRole("button", { name: "Send note" });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Why another take/), {
      target: { value: "  Too quiet.  " },
    });
    expect((send as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(send);
    await screen.findByText("No recordings are waiting for review.");
    expect(body(api)).toEqual({ decision: "retake", note: "Too quiet." });
  });

  it("keeps the recording and shows a failure when saving fails", async () => {
    wrap(
      fakeApi(routes({ "POST /takes/take%2F1/decision": { status: 500 } })),
      <ReviewArea />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByTestId("review-take")).toBeTruthy();
  });

  it("tells the curator when another curator already decided", async () => {
    let queue = [take];
    const api = fakeApi(
      routes({
        "GET /takes?status=submitted": () => ({ data: queue }),
        "POST /takes/take%2F1/decision": () => {
          queue = [];
          return { status: 409, data: { error: "already-decided" } };
        },
      }),
    );
    wrap(api, <ReviewArea />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain(
        "already decided",
      ),
    );
    expect(screen.queryByTestId("review-take")).toBeNull();
  });
});
