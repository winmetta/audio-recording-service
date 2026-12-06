import { afterEach } from "vitest";

// Screens read their address from the page, so every test starts at "/".
afterEach(() => {
  window.history.replaceState(null, "", "/");
});
