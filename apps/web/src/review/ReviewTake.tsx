import { useState, type FormEvent } from "react";
import { apiUrl, jsonInit, useApi } from "../api/client";
import type { ManagedRequestView, TakeView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { TargetText } from "../ui/TargetText";

interface Props {
  take: TakeView;
  /** The request it answers; null if the request is no longer listed. */
  request: ManagedRequestView | null;
  /** Called after a decision, or when someone else already made one: the queue loads again. */
  onDecided: (outcome: "done" | "already-decided") => void;
}

/** One recording to listen to, with the two decisions a curator can make. */
export function ReviewTake({ take, request, onDecided }: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);

  async function decide(body: {
    decision: "approve" | "retake";
    note?: string;
  }) {
    setBusy(true);
    const res = await api.request(
      `/takes/${encodeURIComponent(take.id)}/decision`,
      jsonInit("POST", body),
    );
    setBusy(false);
    if (res.ok) return onDecided("done");
    if (res.status === 409) return onDecided("already-decided");
    setFailed(true);
  }

  function askForRetake(event: FormEvent) {
    event.preventDefault();
    void decide({ decision: "retake", note: note.trim() });
  }

  const given = request?.instructionHistory.find(
    (i) => i.version === take.requestVersion,
  );
  return (
    <article
      data-testid="review-take"
      className="card md:grid md:grid-cols-2 md:gap-8"
    >
      <div className="space-y-4">
        <div className="target-panel">
          {request ? (
            <TargetText target={request.target} />
          ) : (
            <p className="text-muted">{t("review.unknown-request")}</p>
          )}
        </div>
        {/* The player loads the audio itself: the session cookie goes with it and only a curator is served. */}
        <audio
          controls
          preload="none"
          className="w-full"
          aria-label={t("review.listen")}
          src={apiUrl(`/takes/${encodeURIComponent(take.id)}/audio`)}
        />
        <p className="text-sm text-muted">
          {t("review.from")} {take.userName && <>{take.userName} · </>}
          <code title={take.userId}>{take.userId.slice(0, 8)}</code>
          {" · "}
          {new Date(take.createdAt).toLocaleString()}
          {" · "}
          {t("review.length")} {(take.clientDurationMs / 1000).toFixed(1)}
          {t("review.seconds")}
          {" · "}
          {t(
            take.source === "file"
              ? "review.source-file"
              : "review.source-recorder",
          )}
        </p>
        {given && (
          <p className="text-sm">
            {t("review.instructions")} {given.version}): {given.text}
          </p>
        )}
      </div>
      <div className="mt-6 space-y-4 md:mt-0">
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          disabled={busy}
          onClick={() => void decide({ decision: "approve" })}
        >
          {t("review.approve")}
        </button>
        {asking ? (
          <form
            onSubmit={askForRetake}
            className="space-y-2 border-t border-stone pt-4"
          >
            <label className="block text-sm">
              <span className="font-semibold">{t("review.note")}</span>
              <textarea
                required
                autoFocus
                className="field mt-1"
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                className="btn btn-outline"
                disabled={busy || note.trim() === ""}
              >
                {t("review.send-note")}
              </button>
              <button
                type="button"
                className="text-action"
                onClick={() => setAsking(false)}
              >
                {t("review.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <div className="border-t border-stone pt-4">
            <button
              type="button"
              className="btn btn-outline w-full sm:w-auto"
              disabled={busy}
              onClick={() => setAsking(true)}
            >
              {t("review.retake")}
            </button>
          </div>
        )}
        {failed && (
          <p role="alert" className="notice notice-error">
            {t("review.failed")}
          </p>
        )}
      </div>
    </article>
  );
}
