import { useState, type ReactNode } from "react";
import { useLocale } from "../i18n/LocaleProvider";
import type { MessageKey } from "../i18n/messages";
import type { RecorderError } from "../recorder/recorder";
import { useRecorder } from "../recorder/use-recorder";

function errorMessage(error: RecorderError): MessageKey {
  if (error === "unsupported") return "error.other";
  return `error.${error}` as MessageKey;
}

export interface TakeToSend {
  blob: Blob;
  durationMs: number;
}

interface Props {
  /** What the contributor is asked to say, already rendered. */
  target: ReactNode;
  onReport: (errorCode?: string) => void;
  /**
   * Sends the take. It never retries: a failure comes back as the message to
   * show, and the contributor records again.
   */
  onSubmit: (take: TakeToSend) => Promise<{ error: MessageKey } | null>;
}

export function RecorderPanel({ target, onReport, onSubmit }: Props) {
  const { t } = useLocale();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<MessageKey | null>(null);
  const { state, recorder } = useRecorder();
  const busy = state.status === "requesting";
  const recording = state.status === "recording";
  const attrs =
    state.status === "recorded"
      ? {
          "data-mime": state.mimeType,
          "data-duration-ms": Math.round(state.durationMs),
        }
      : {};

  return (
    <section
      className="space-y-5"
      data-testid="recorder"
      data-state={state.status}
      {...attrs}
    >
      <div className="target-panel">
        <p className="text-sm text-muted">{t("recorder.target")}</p>
        <div className="mt-1">{target}</div>
      </div>

      {state.status === "error" && (
        <p role="alert" className="notice notice-error">
          {t(errorMessage(state.error))}{" "}
          <button
            type="button"
            className="text-action"
            onClick={() => onReport(state.error)}
          >
            {t("report.open")}
          </button>
        </p>
      )}
      {busy && <p role="status">{t("recorder.requesting")}</p>}
      {recording && <p role="status">{t("recorder.recording")}</p>}
      {(state.status === "ready" ||
        state.status === "recording" ||
        state.status === "recorded") &&
        state.processingStillOn.length > 0 && (
          <p className="notice notice-warn text-sm">
            {t("recorder.processingWarning")}
          </p>
        )}

      <div className="flex flex-wrap items-center gap-3">
        {state.status === "idle" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void recorder.open()}
          >
            {t("recorder.allowMic")}
          </button>
        )}
        {state.status === "error" && state.error === "too-short" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              recorder.retake();
              recorder.start();
            }}
          >
            {t("recorder.record")}
          </button>
        )}
        {state.status === "error" && state.error !== "too-short" && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void recorder.open()}
          >
            {t("recorder.allowMic")}
          </button>
        )}
        {state.status === "ready" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => recorder.start()}
          >
            {t("recorder.record")}
          </button>
        )}
        {recording && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => recorder.stop()}
          >
            {t("recorder.stop")}
          </button>
        )}
        {state.status === "recorded" && (
          <>
            <button
              type="button"
              className="btn btn-outline"
              disabled={sending}
              onClick={() => {
                setSendError(null);
                recorder.retake();
              }}
            >
              {t("recorder.retake")}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={sending}
              onClick={async () => {
                setSending(true);
                setSendError(null);
                const failure = await onSubmit({
                  blob: state.blob,
                  durationMs: state.durationMs,
                });
                setSending(false);
                if (failure) setSendError(failure.error);
              }}
            >
              {t("recorder.submit")}
            </button>
          </>
        )}
      </div>

      {state.status === "recorded" && (
        <div className="space-y-2">
          <p>{t("recorder.recorded")}</p>
          <audio controls src={state.url} className="w-full" />
          {sending && <p role="status">{t("take.sending")}</p>}
          {sendError && (
            <p role="alert" className="notice notice-error">
              {t(sendError)}{" "}
              <button
                type="button"
                className="text-action"
                onClick={() => onReport("upload-failed")}
              >
                {t("report.open")}
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
