import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, memoryReportSink } from "./App";
import { LocaleProvider } from "./i18n/LocaleProvider";
import "./index.css";

// Development and test builds only: lets the browser tests read the reports the app "sent".
if (import.meta.env.DEV || import.meta.env.MODE === "test") {
  (window as unknown as { __reports: unknown }).__reports =
    memoryReportSink.sent;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </StrictMode>,
);
