import { useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { MyTake, RequestView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { TargetText } from "./TargetText";

interface Props {
  /** The contributor's own requests: where a target and the "Record again" button come from. */
  requests: RequestView[];
  onOpen: (request: RequestView) => void;
  /** From `useMyTakes`: null while loading. */
  takes: MyTake[] | null;
  failed: boolean;
  /**
   * "attention" is the sent-back takes that still need a new recording, shown
   * first on the home page; "history" is every other take, shown last.
   */
  part: "attention" | "history";
}

/** Loads the contributor's own takes once, for both parts of the page. */
export function useMyTakes() {
  const api = useApi();
  const [takes, setTakes] = useState<MyTake[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void (async () => {
      const res = await api.request<MyTake[]>("/takes/mine");
      if (res.ok && res.data) setTakes(res.data);
      else setFailed(true);
    })();
  }, [api]);
  return { takes, failed };
}

/** The recordings the contributor sent, and what a curator decided about each. */
export function Submissions({ requests, onOpen, takes, failed, part }: Props) {
  const { t } = useLocale();

  if (failed)
    return part === "attention" ? (
      <p role="alert" className="notice notice-error">
        {t("home.submissions-failed")}
      </p>
    ) : null;
  if (!takes || takes.length === 0) return null;

  const newest = [...takes].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  // A sent-back take is only asking for work while it is the latest one for its request.
  const latestFor = new Map<string, string>();
  for (const take of newest)
    if (!latestFor.has(take.requestId)) latestFor.set(take.requestId, take.id);
  const asksForWork = (take: MyTake) =>
    take.status === "needs-retake" && latestFor.get(take.requestId) === take.id;

  const shown = newest.filter((take) =>
    part === "attention" ? asksForWork(take) : !asksForWork(take),
  );
  if (shown.length === 0) return null;

  return (
    <section
      className="space-y-3"
      data-testid={part === "attention" ? "attention" : "submissions"}
    >
      <h2 className="text-xl font-bold">
        {t(part === "attention" ? "home.attention" : "home.submissions")}
      </h2>
      <div className="card-grid">
        {shown.map((take) => (
          <Submission
            key={take.id}
            take={take}
            request={requests.find((r) => r.id === take.requestId) ?? null}
            latest={latestFor.get(take.requestId) === take.id}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
}

function Submission({
  take,
  request,
  latest,
  onOpen,
}: {
  take: MyTake;
  request: RequestView | null;
  latest: boolean;
  onOpen: (request: RequestView) => void;
}) {
  const { t } = useLocale();
  const sentBack = take.status === "needs-retake";
  const status =
    sentBack && !latest ? "home.status-replaced" : `home.status-${take.status}`;
  return (
    <article data-testid="submission" className="card">
      {request && <TargetText target={request.target} />}
      <p className="text-sm text-muted">
        {t("home.sent-on")} {new Date(take.createdAt).toLocaleDateString()}
      </p>
      <p
        className={`status ${take.status === "approved" ? "status-ok" : "status-todo"}`}
      >
        <span aria-hidden="true">
          {take.status === "approved" ? "✓" : sentBack ? "↻" : "…"}
        </span>
        {t(status as "home.status-approved")}
      </p>
      {sentBack && latest && take.decision?.note && (
        <p>
          <span className="font-semibold">{t("home.curator-note")}:</span>{" "}
          {take.decision.note}
        </p>
      )}
      {sentBack && latest && request && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onOpen(request)}
        >
          {t("home.record-again")}
        </button>
      )}
    </article>
  );
}
