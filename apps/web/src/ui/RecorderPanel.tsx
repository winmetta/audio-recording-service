import { useEffect, useState, type ReactNode } from "react";
import { useLocale } from "../i18n/LocaleProvider";
import type { MessageKey } from "../i18n/messages";
import type { Recorder, RecorderError } from "../recorder/recorder";
import { MIC_HELP } from "../recorder/mic-help";
import { useRecorder } from "../recorder/use-recorder";

function errorMessage(error: RecorderError): MessageKey {
  if (error === "unsupported") return "error.other";
  return `error.${error}` as MessageKey;
}

/** m:ss for a running or finished take. */
function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** A red dot, the word and a timer, so recording is clear without colour. */
function RecordingIndicator({ startedAt }: { startedAt: number }) {
  const { t } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  return (
    <p role="status" className="flex items-center gap-2 font-semibold">
      <span
        aria-hidden="true"
        className="inline-block size-3 rounded-full"
        style={{ background: "var(--danger)" }}
      />
      {t("recorder.recording")}
      <span className="font-normal text-muted tabular-nums">
        {clock(now - startedAt)}
      </span>
    </p>
  );
}

/** Below this the voice is too quiet to judge; above this it may distort. */
const QUIET = 0.3;
const LOUD = 0.92;

/**
 * A live bar for the microphone's loudness while recording, with the word for
 * it so colour is not the only signal. Hidden when the browser gave no meter.
 * It updates without smoothing (reduced motion removes the transition).
 */
function LevelBar({ recorder }: { recorder: Recorder }) {
  const { t } = useLocale();
  const [level, setLevel] = useState<number | null>(() => recorder.getLevel());
  useEffect(() => {
    const id = setInterval(() => setLevel(recorder.getLevel()), 80);
    return () => clearInterval(id);
  }, [recorder]);
  if (level === null) return null;
  const word =
    level >= LOUD
      ? "recorder.level-loud"
      : level < QUIET
        ? "recorder.level-quiet"
        : "recorder.level-good";
  return (
    <div className="space-y-1" data-testid="level">
      <p id="level-label" className="text-sm text-muted">
        {t("recorder.level")}: <span className="font-semibold">{t(word)}</span>
      </p>
      <div
        role="meter"
        aria-labelledby="level-label"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level * 100)}
        aria-valuetext={t(word)}
        className="h-3 overflow-hidden rounded-full bg-sand"
      >
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${Math.round(level * 100)}%`,
            background: level >= LOUD ? "var(--danger)" : "var(--brand)",
          }}
        />
      </div>
    </div>
  );
}

export interface TakeToSend {
  blob: Blob;
  durationMs: number;
}

interface Props {
  /** What the contributor is asked to say, already rendered. */
  target: ReactNode;
  onReport: (errorCode?: string) => void;
  /** True while there is a take (recording or recorded) that is not sent. */
  onUnsent?: (unsent: boolean) => void;
  /**
   * Sends the take. It never retries: a failure comes back as the message to
   * show, and the contributor records again.
   */
  onSubmit: (take: TakeToSend) => Promise<{ error: MessageKey } | null>;
}

export function RecorderPanel({ target, onReport, onUnsent, onSubmit }: Props) {
  const { t } = useLocale();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<MessageKey | null>(null);
  const { state, recorder } = useRecorder();
  const unsent = state.status === "recording" || state.status === "recorded";
  useEffect(() => {
    onUnsent?.(unsent);
    return () => onUnsent?.(false);
  }, [unsent, onUnsent]);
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
      className="space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-8 md:space-y-0"
      data-testid="recorder"
      data-state={state.status}
      {...attrs}
    >
      <div className="target-panel">
        <p className="text-sm text-muted">{t("recorder.target")}</p>
        <div className="mt-1">{target}</div>
      </div>

      <div className="space-y-5">
        {state.status === "error" && (
          <div role="alert" className="notice notice-error space-y-2">
            <p>{t(errorMessage(state.error))}</p>
            {MIC_HELP[state.error] && (
              <ol className="list-decimal space-y-1 ps-6 font-normal">
                {MIC_HELP[state.error]!.map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ol>
            )}
            <button
              type="button"
              className="text-action"
              onClick={() => onReport(state.error)}
            >
              {t("report.open")}
            </button>
          </div>
        )}
        {busy && <p role="status">{t("recorder.requesting")}</p>}
        {state.status === "recording" && (
          <>
            <RecordingIndicator startedAt={state.startedAt} />
            <LevelBar recorder={recorder} />
          </>
        )}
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
              className="btn btn-record"
              onClick={() => {
                recorder.retake();
                recorder.start();
              }}
            >
              <span aria-hidden="true" className="record-dot" />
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
              className="btn btn-record"
              onClick={() => recorder.start()}
            >
              <span aria-hidden="true" className="record-dot" />
              {t("recorder.record")}
            </button>
          )}
          {recording && (
            <button
              type="button"
              className="btn btn-record"
              onClick={() => recorder.stop()}
            >
              <span aria-hidden="true" className="record-square" />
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
      </div>
    </section>
  );
}
