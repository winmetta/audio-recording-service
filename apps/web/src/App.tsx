import { useMemo, useState } from "react";
import { useLocale } from "./i18n/LocaleProvider";
import type { Report, ReportSink } from "./report/report";
import { browserEnv, checkSupport } from "./recorder/support";
import { LanguageSwitcher } from "./ui/LanguageSwitcher";
import { RecorderPanel } from "./ui/RecorderPanel";
import { ReportDialog } from "./ui/ReportDialog";
import { UnsupportedBrowser } from "./ui/UnsupportedBrowser";

export const APP_VERSION = "0.0.0-recorder-core";

/** Keeps reports in memory until the API exists. */
export const memoryReportSink: ReportSink & { sent: Report[] } = {
  sent: [],
  async send(report) {
    this.sent.push(report);
  },
};

// Synthetic sample: a public-domain Pāḷi phrase, until requests come from the server.
const SAMPLE_TARGET = "Namo tassa bhagavato";

export function App() {
  const { t } = useLocale();
  const support = useMemo(() => checkSupport(browserEnv()), []);
  const [report, setReport] = useState<{ errorCode?: string } | null>(null);

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("app.title")}</h1>
        <LanguageSwitcher />
      </header>
      {support.ok ? (
        <RecorderPanel
          target={SAMPLE_TARGET}
          onReport={(errorCode) => setReport({ errorCode })}
        />
      ) : (
        <UnsupportedBrowser reason={support.reason} />
      )}
      <p>
        <button
          type="button"
          className="text-action"
          onClick={() => setReport({})}
        >
          {t("report.open")}
        </button>
      </p>
      {report && (
        <ReportDialog
          sink={memoryReportSink}
          appVersion={APP_VERSION}
          errorCode={report.errorCode}
          onClose={() => setReport(null)}
        />
      )}
    </main>
  );
}
