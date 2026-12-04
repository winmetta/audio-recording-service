import { expect, test } from "@playwright/test";

test("records a real WebM/Opus take in Chromium", async ({ page }) => {
  await page.goto("/");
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
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Stop" }).click();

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
  await page.goto("/");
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
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("blocked", "NotAllowedError"));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Allow microphone" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "The microphone is blocked",
  );

  await page
    .getByRole("alert")
    .getByRole("button", { name: "Report a problem or suggestion" })
    .click();
  await expect(page.getByRole("radio", { name: "A problem" })).toBeChecked();
  await page
    .getByLabel("What happened, or what would help?")
    .fill("Mic stays blocked");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText("Thank you. The team has your message."),
  ).toBeVisible();

  const reports = await page.evaluate(
    () => (window as unknown as { __reports: unknown[] }).__reports,
  );
  expect(reports).toHaveLength(1);
  expect(reports[0]).toMatchObject({
    kind: "problem",
    errorCode: "denied",
    message: "Mic stays blocked",
    appVersion: "0.0.0-recorder-core",
  });
});
