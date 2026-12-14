import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The page calls the API under /api on its own origin, so the session cookie
// stays same-site. Better Auth's own routes are /api/auth/*; every other
// /api/* call drops the /api prefix, because the API's routes live at the root.
// The production edge has to apply the same two rules.
const API = process.env.API_URL ?? "http://127.0.0.1:6021";
const proxy = {
  "^/api/auth/": { target: API, changeOrigin: false },
  "^/api/(?!auth/)": {
    target: API,
    changeOrigin: false,
    rewrite: (path: string) => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: "127.0.0.1", port: 6020, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 6020, strictPort: true, proxy },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-support/setup.ts"],
  },
});
