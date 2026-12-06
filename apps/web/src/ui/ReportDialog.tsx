import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale } from "../i18n/LocaleProvider";
import {
  buildReport,
  type ReportKind,
  type ReportSink,
} from "../report/report";

interface Props {
  sink: ReportSink;
  appVersion: string;
  /** Pre-fills the cause when the dialog is opened from an error. */
  errorCode?: string;
  requestId?: string;
  onClose: () => void;
}

export function ReportDialog({
  sink,
  appVersion,
  errorCode,
  requestId,
  onClose,
}: Props) {
  const { t } = useLocale();
  const [kind, setKind] = useState<ReportKind>(
    errorCode ? "problem" : "suggestion",
  );
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  // A modal popup: centred over a dimmed page, focus kept inside, Esc closes
  // it, and focus goes back to the control that opened it.
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    if (element && typeof element.showModal === "function") {
      if (!element.open) element.showModal();
    } else element?.setAttribute("open", "");
    return () => {
      if (element?.open && typeof element.close === "function") element.close();
      opener?.focus?.();
    };
  }, []);
  const [status, setStatus] = useState<
    "editing" | "sending" | "sent" | "failed"
  >("editing");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    try {
      await sink.send(
        buildReport(
          { kind, message, errorCode, requestId },
          { appVersion, userAgent: navigator.userAgent },
        ),
      );
      setStatus("sent");
    } catch {
      // No automatic retry: the contributor can press Send again.
      setStatus("failed");
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="report-title"
      className="report-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={submit} className="space-y-4">
        <h2 id="report-title" className="text-xl font-bold">
          {t("report.title")}
        </h2>
        {status === "sent" ? (
          <>
            <p role="status">{t("report.thanks")}</p>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              OK
            </button>
          </>
        ) : (
          <>
            <div
              role="group"
              aria-labelledby="report-kind"
              className="space-y-1"
            >
              <p id="report-kind" className="font-semibold">
                {t("report.kind")}
              </p>
              <div className="choice-group">
                {(["problem", "suggestion"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="choice"
                    aria-pressed={kind === value}
                    onClick={() => setKind(value)}
                  >
                    <span aria-hidden="true" className="choice-mark">
                      {kind === value ? "✓" : ""}
                    </span>
                    {t(
                      value === "problem"
                        ? "report.kind.problem"
                        : "report.kind.suggestion",
                    )}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="font-semibold">{t("report.message")}</span>
              <textarea
                className="field mt-1"
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {status === "failed" && (
              <p role="alert" className="notice notice-error">
                {t("report.failed")}
              </p>
            )}
            <div className="flex gap-3">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={status === "sending" || message.trim() === ""}
              >
                {t("report.send")}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={onClose}
              >
                {t("report.cancel")}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
