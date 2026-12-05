import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  webServer: {
    // A production-style build in "test" mode (it also includes the dev inbox page).
    command:
      "npx vite build --mode test --outDir dist-test && npx vite preview --outDir dist-test --port 5199 --strictPort",
    url: "http://localhost:5199",
    reuseExistingServer: false,
  },
  use: {
    baseURL: "http://localhost:5199",
    permissions: ["microphone"],
    launchOptions: {
      // A synthetic microphone and no permission prompt, so the real Chromium
      // MediaRecorder path runs without hardware.
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
