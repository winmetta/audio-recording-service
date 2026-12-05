import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { DevTools } from "./dev/DevTools";
import { Inbox } from "./dev/Inbox";
import { LocaleProvider } from "./i18n/LocaleProvider";
import "./index.css";

// The dev inbox exists only in development and test builds: a production build
// replaces this condition with false and drops the page.
const showInbox =
  (import.meta.env.DEV || import.meta.env.MODE === "test") &&
  window.location.pathname === "/inbox";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {showInbox ? (
      <Inbox />
    ) : (
      <LocaleProvider>
        <App />
        {/* Development servers only: a production build drops it. */}
        {import.meta.env.DEV && <DevTools />}
      </LocaleProvider>
    )}
  </StrictMode>,
);
