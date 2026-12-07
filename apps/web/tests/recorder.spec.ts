import { expect, test, type Page } from "@playwright/test";
import { stubApi } from "./stub-api";

/** Signed in with a claimed request and an accepted agreement: straight to the recorder. */
async function openRecorder(page: Page) {
  await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Record", exact: true }).click();
}

test("records a real WebM/Opus take in Chromium", async ({ page }) => {
  await openRecorder(page);
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await expect(page.getByTestId("recorder")).toHaveAttribute(
    "data-state",
    "ready",
  );
  // The fake device honours the request to turn speech processing off.
  await expect(page.getByText(/kept some sound processing on/)).toHaveCount(0);

  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByTestId("recorder")).toHaveAttribute(
    "data-state",
    "recording",
  );
  // The input level meter shows while recording (the fake device plays a beep).
  const meter = page.getByRole("meter", { name: /Input level/ });
  await expect(meter).toBeVisible();
  await expect(meter).toHaveAttribute("aria-valuenow", /^\d+$/);
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByTestId("level")).toHaveCount(0);

  const recorder = page.getByTestId("recorder");
  await expect(recorder).toHaveAttribute("data-state", "recorded");
  await expect(recorder).toHaveAttribute("data-mime", "audio/webm;codecs=opus");
  const duration = Number(await recorder.getAttribute("data-duration-ms"));
  expect(duration).toBeGreaterThanOrEqual(1000);
  expect(duration).toBeLessThan(3000);

  // The preview is a real WebM file: it starts with the EBML magic number.
  const header = await page.evaluate(async () => {
    const src = document.querySelector("audio")!.src;
    const bytes = new Uint8Array(
      await (await (await fetch(src)).blob()).arrayBuffer(),
    );
    return { size: bytes.length, magic: Array.from(bytes.slice(0, 4)) };
  });
  expect(header.size).toBeGreaterThan(500);
  expect(header.magic).toEqual([0x1a, 0x45, 0xdf, 0xa3]);

  await page.getByRole("button", { name: "Record again" }).click();
  await expect(recorder).toHaveAttribute("data-state", "ready");
  await expect(page.locator("audio")).toHaveCount(0);
});

test("a very short take is rejected and the contributor can record again", async ({
  page,
}) => {
  await openRecorder(page);
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("That was too short")).toBeVisible();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByTestId("recorder")).toHaveAttribute(
    "data-state",
    "recording",
  );
});

test("shows the Chrome page when MediaRecorder is missing (an unsupported browser)", async ({
  page,
}) => {
  await stubApi(page);
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "MediaRecorder");
  });
  await page.goto("/");
  await expect(page.getByTestId("unsupported")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Please open this page in Chrome" }),
  ).toBeVisible();
  await expect(page.getByTestId("recorder")).toHaveCount(0);
});

test("a blocked microphone shows steps, and the contributor can report it", async ({
  page,
}) => {
  const captured = await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
  });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("blocked", "NotAllowedError"));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "The microphone is blocked",
  );
  const steps = page.getByRole("alert").getByRole("listitem");
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(1)).toHaveText("Choose Site settings.");

  await page
    .getByRole("alert")
    .getByRole("button", { name: "Report a problem or suggestion" })
    .click();
  await expect(
    page.getByRole("button", { name: "A problem", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByLabel("What happened, or what would help?")
    .fill("Mic stays blocked");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText("Thank you. The team has your message."),
  ).toBeVisible();

  expect(captured.reports).toHaveLength(1);
  expect(captured.reports[0]).toMatchObject({
    kind: "problem",
    errorCode: "denied",
    requestId: "r1",
    message: "Mic stays blocked",
    appVersion: "0.0.0-api-connected",
  });
});

test("claims a request, accepts the agreement, records and sends one take", async ({
  page,
}) => {
  const captured = await stubApi(page, { signedIn: true });
  await page.goto("/");
  await expect(page).toHaveURL(/\/record\/list$/);

  await page.getByRole("button", { name: "Claim" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page).toHaveURL(/\/record\/new\/r1$/);

  // The agreement comes first; the optional uses start unticked.
  await expect(page.getByTestId("agreement")).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) {
    await expect(box).not.toBeChecked();
  }
  await page.getByLabel("I confirm that I am 18 or older.").check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
  expect(captured.accepted[0]).toMatchObject({
    agreementVersion: "v1",
    ageConfirmed: true,
    credit: "anonymous",
  });

  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Submit recording" }).click();
  await expect(
    page.getByText("Thank you. Your recording was sent."),
  ).toBeVisible();

  // Exactly one upload, shaped the way the API requires.
  expect(captured.takes).toHaveLength(1);
  const take = captured.takes[0]!;
  expect(take.headers["content-type"]).toMatch(/^audio\/webm/);
  expect(Number(take.headers["x-duration-ms"])).toBeGreaterThanOrEqual(1000);
  expect(take.headers["idempotency-key"]).toMatch(/[0-9a-f-]{36}/);
  expect(Array.from(take.body.subarray(0, 4))).toEqual([
    0x1a, 0x45, 0xdf, 0xa3,
  ]);
});

test("a failed upload is not retried: the contributor records again", async ({
  page,
}) => {
  const captured = await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
    takeStatus: 500,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Submit recording" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "could not be sent. Please record it again",
  );
  await page.waitForTimeout(500);
  expect(captured.takes).toHaveLength(1);
  await expect(
    page.getByRole("button", { name: "Record again" }),
  ).toBeEnabled();
});

test("signed out, the page asks for a sign-in link and gives one neutral answer", async ({
  page,
}) => {
  const captured = await stubApi(page);
  await page.goto("/");
  await expect(page.getByTestId("sign-in")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Report a problem/ }),
  ).toHaveCount(0);
  await page.getByLabel("Email address").fill("alice@example.test");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(
    page.getByText(/If this address has been invited/),
  ).toBeVisible();
  expect(captured.magicLinks).toEqual([
    { email: "alice@example.test", callbackURL: "/" },
  ]);
});

test("the report form is a modal popup: over the page, Esc closes it and focus returns", async ({
  page,
}) => {
  await stubApi(page, { signedIn: true });
  await page.goto("/");
  const opener = page.getByRole("button", {
    name: "Report a problem or suggestion",
  });
  await opener.click();
  const popup = page.locator("dialog:modal");
  await expect(popup).toBeVisible();
  const box = (await popup.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThan(0);
  expect(box.x + box.width).toBeLessThan(viewport.width);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog:modal")).toHaveCount(0);
  await expect(opener).toBeFocused();
});

for (const width of [320, 375]) {
  test(`sign-in does not scroll sideways at ${width}px and keeps its controls reachable`, async ({
    page,
  }) => {
    await stubApi(page);
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await expect(page.getByTestId("sign-in")).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const button = page.getByRole("button", { name: "Email me a link" });
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });
}

test("when the agreement changed, the take is refused and the form comes back", async ({
  page,
}) => {
  const captured = await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
    takeStatus: 403,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Submit recording" }).click();
  await expect(page.getByTestId("agreement")).toBeVisible();
  await expect(page.getByRole("alert").first()).toContainText(
    "your recording was not sent",
  );
  expect(captured.takes).toHaveLength(1);
});

test("the dev inbox lists emails on the left and opens one on the right", async ({
  page,
}) => {
  const linkFor = (token: string) =>
    `http://localhost:5199/api/auth/magic-link/verify?token=${token}&callbackURL=%2F`;
  const email = (id: string, to: string, token: string, sentAt: string) => ({
    id,
    to,
    subject: "Your Win Metta sign-in link",
    text: `Hello,\n\nUse this link to sign in.\n\n${linkFor(token)}\n`,
    sentAt,
    links: [linkFor(token)],
  });
  await stubApi(page, {
    emails: [
      email("e2", "bob@example.test", "bbb", "2026-12-04T12:05:00.000Z"),
      email("e1", "alice@example.test", "aaa", "2026-12-04T12:00:00.000Z"),
    ],
  });
  await page.goto("/inbox");
  const list = page.getByTestId("inbox-list");
  const pane = page.getByTestId("inbox-message");
  await expect(list.getByRole("button")).toHaveCount(2);

  // The newest message is open first.
  await expect(pane.getByText("bob@example.test")).toBeVisible();
  await expect(pane.getByText(/Use this link to sign in/)).toBeVisible();
  await expect(
    pane.getByRole("link", { name: linkFor("bbb") }),
  ).toHaveAttribute("href", linkFor("bbb"));

  await list.getByRole("button", { name: /alice@example.test/ }).click();
  await expect(pane.getByText("alice@example.test")).toBeVisible();
  await expect(pane.getByRole("link", { name: linkFor("aaa") })).toBeVisible();
});

test("a curator creates a target and a request, and sees the request listed", async ({
  page,
}) => {
  const captured = await stubApi(page, { signedIn: true, role: "curator" });
  await page.goto("/");
  await page.getByRole("button", { name: "Manage requests" }).click();
  await expect(page.getByTestId("manage")).toBeVisible();
  // The forms stay closed until asked for; a request needs a target first.
  await expect(page.getByTestId("target-form")).toHaveCount(0);
  await page.getByRole("button", { name: "New request" }).click();
  await expect(page.getByText("Create a target first.")).toBeVisible();

  await page.getByRole("button", { name: "New target" }).click();
  await page.getByLabel("Text", { exact: true }).fill("Namo tassa bhagavato");
  await page.getByLabel("Pronunciation and context").fill("Opening line");
  await page.getByRole("button", { name: "Create target" }).click();
  await expect(page.getByTestId("target-form")).toHaveCount(0);
  expect(captured.targets).toHaveLength(1);

  await page.getByRole("button", { name: "New request" }).click();
  await expect(page.getByTestId("request-form")).toBeVisible();

  await page
    .getByTestId("request-form")
    .getByRole("combobox")
    .selectOption({ label: "Namo tassa bhagavato" });
  await page
    .getByLabel("Instructions for the contributor")
    .fill("Say it once.");
  await page.getByRole("button", { name: "Create request" }).click();

  const card = page.getByTestId("managed-request");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Namo tassa bhagavato");
  await expect(card).toContainText("version 1: Say it once.");
  await expect(card).toContainText("0 / 2 claimed");
});

test("a contributor sees no Manage area", async ({ page }) => {
  await stubApi(page, { signedIn: true });
  await page.goto("/");
  await expect(page.getByTestId("requests")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Manage requests" }),
  ).toHaveCount(0);
});

test("a contributor sees why a recording was sent back and records it again", async ({
  page,
}) => {
  await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
    myTakes: [
      {
        id: "t1",
        requestId: "r1",
        status: "needs-retake",
        createdAt: "2026-12-05T10:00:00.000Z",
        decision: { at: "2026-12-05T11:00:00.000Z", note: "Too quiet." },
      },
    ],
  });
  await page.goto("/");
  const card = page.getByTestId("submission");
  await expect(card).toContainText("Please record this again");
  await expect(card).toContainText("Too quiet.");
  await card.getByRole("button", { name: "Record again" }).click();
  await expect(
    page.getByRole("button", { name: "Allow microphone" }),
  ).toBeVisible();
});

test("shows a timer while recording, and asks before leaving an unsent take", async ({
  page,
}) => {
  await openRecorder(page);
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  const recorder = page.getByTestId("recorder");
  await expect(recorder).toHaveAttribute("data-state", "recording");
  await expect(recorder.getByRole("status")).toContainText("Recording");
  await expect(recorder.getByRole("status")).toContainText(/0:0[1-9]/);

  // Leaving is refused until the person agrees; declining keeps the take.
  const messages: string[] = [];
  page.once("dialog", (dialog) => {
    messages.push(dialog.message());
    void dialog.dismiss();
  });
  await page.getByRole("button", { name: "Back to the list" }).click();
  expect(messages).toEqual([expect.stringContaining("will be lost")]);
  await expect(recorder).toHaveAttribute("data-state", "recording");

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Back to the list" }).click();
  await expect(page.getByTestId("recorder")).toHaveCount(0);
});

test("a screen address opens that screen, also after a reload", async ({
  page,
}) => {
  await stubApi(page, {
    signedIn: true,
    claimed: true,
    agreementAccepted: true,
  });
  await page.goto("/record/new/r1");
  await expect(page.getByTestId("recorder")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("recorder")).toBeVisible();
  await expect(page).toHaveURL(/\/record\/new\/r1$/);
  // The browser's Back button returns to the list.
  await page.getByRole("button", { name: "Back to the list" }).click();
  await expect(page.getByTestId("requests")).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("recorder")).toBeVisible();
});
