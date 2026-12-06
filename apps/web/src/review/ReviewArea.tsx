import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { ManagedRequestView, TakeView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { ReviewTake } from "./ReviewTake";

/** The curator's queue: recordings waiting for a decision, oldest first. */
export function ReviewArea() {
  const { t } = useLocale();
  const api = useApi();
  const [takes, setTakes] = useState<TakeView[] | null>(null);
  const [requests, setRequests] = useState<ManagedRequestView[]>([]);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState(false);

  const load = useCallback(async () => {
    const [takeRes, requestRes] = await Promise.all([
      api.request<TakeView[]>("/takes?status=submitted"),
      api.request<ManagedRequestView[]>("/requests?view=all"),
    ]);
    if (takeRes.ok && takeRes.data && requestRes.ok && requestRes.data) {
      setTakes(takeRes.data);
      setRequests(requestRes.data);
      setFailed(false);
    } else {
      setFailed(true);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed)
    return (
      <p role="alert" className="notice notice-error">
        {t("review.load-failed")}
      </p>
    );
  if (!takes) return null;

  return (
    <div className="space-y-4" data-testid="review">
      <h2 className="text-xl font-bold">{t("review.title")}</h2>
      {notice && <p role="status">{t("review.already-decided")}</p>}
      {takes.length === 0 && <p>{t("review.none")}</p>}
      {takes.map((take) => (
        <ReviewTake
          key={take.id}
          take={take}
          request={requests.find((r) => r.id === take.requestId) ?? null}
          onDecided={(outcome) => {
            setNotice(outcome === "already-decided");
            void load();
          }}
        />
      ))}
    </div>
  );
}
