import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { RequestView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { Submissions, useMyTakes } from "./Submissions";
import { TargetText } from "./TargetText";

interface Props {
  onOpen: (request: RequestView) => void;
}

/** The contributor's own recordings and the open requests they can claim. */
export function Requests({ onOpen }: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [mine, setMine] = useState<RequestView[] | null>(null);
  const [available, setAvailable] = useState<RequestView[] | null>(null);
  const [error, setError] = useState<"load" | "claim" | null>(null);
  const { takes, failed } = useMyTakes();
  const sent = { requests: mine ?? [], onOpen, takes, failed };

  const load = useCallback(async () => {
    const [m, a] = await Promise.all([
      api.request<RequestView[]>("/requests?view=mine"),
      api.request<RequestView[]>("/requests?view=available"),
    ]);
    if (m.ok && a.ok && m.data && a.data) {
      setMine(m.data);
      setAvailable(a.data);
      return true;
    }
    setError("load");
    return false;
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  async function claim(id: string) {
    const res = await api.request(`/requests/${id}/claim`, { method: "POST" });
    const refreshed = await load();
    // A lost race (409) is normal: say so after refreshing the list.
    if (refreshed) setError(res.ok ? null : "claim");
  }

  if (error === "load")
    return (
      <p role="alert" className="notice notice-error">
        {t("home.load-failed")}{" "}
        <button
          type="button"
          className="text-action"
          onClick={() => {
            setError(null);
            void load();
          }}
        >
          {t("home.retry")}
        </button>
      </p>
    );
  if (!mine || !available)
    return (
      <p role="status" className="text-muted">
        {t("home.loading")}
      </p>
    );

  return (
    <div className="space-y-8" data-testid="requests">
      <p className="text-muted">{t("home.greeting")}</p>
      {error === "claim" && (
        <p role="alert" className="notice notice-error">
          {t("home.claim-failed")}
        </p>
      )}
      <Submissions {...sent} part="attention" />
      <section className="space-y-3">
        <h2 className="text-xl font-bold">{t("home.mine")}</h2>
        {mine.length === 0 && <p>{t("home.none-mine")}</p>}
        <div className="card-grid">
          {mine.map((request) => (
            <RequestCard key={request.id} request={request}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onOpen(request)}
              >
                {t("home.record")}
              </button>
            </RequestCard>
          ))}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">{t("home.available")}</h2>
        {available.length === 0 && (
          <p>
            {t(
              mine.length === 0 ? "home.none-anywhere" : "home.none-available",
            )}
          </p>
        )}
        <div className="card-grid">
          {available.map((request) => (
            <RequestCard key={request.id} request={request}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => void claim(request.id)}
              >
                {t("home.claim")}
              </button>
            </RequestCard>
          ))}
        </div>
      </section>
      <Submissions {...sent} part="history" />
    </div>
  );
}

function RequestCard({
  request,
  children,
}: {
  request: RequestView;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  return (
    <article className="card">
      <TargetText target={request.target} />
      <p className="text-sm text-muted">
        {t("home.instructions")}: {request.instructions.text}
      </p>
      {children}
    </article>
  );
}
