import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { ManagedRequestView, TargetOption } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { ManagedRequests } from "./ManagedRequests";
import { RequestForm } from "./RequestForm";
import { TargetForm } from "./TargetForm";

/** The curator's page: every request, and forms for new targets and requests. */
export function ManageArea() {
  const { t } = useLocale();
  const api = useApi();
  const [requests, setRequests] = useState<ManagedRequestView[] | null>(null);
  const [targets, setTargets] = useState<TargetOption[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const [r, g] = await Promise.all([
      api.request<ManagedRequestView[]>("/requests?view=all"),
      api.request<TargetOption[]>("/targets"),
    ]);
    if (r.ok && g.ok && r.data && g.data) {
      setRequests(r.data);
      setTargets(g.data);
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
        {t("manage.load-failed")}
      </p>
    );
  if (!requests || !targets) return null;

  return (
    <div className="space-y-8" data-testid="manage">
      <h2 className="text-xl font-bold">{t("manage.title")}</h2>
      <section className="space-y-3">
        <h3 className="text-lg font-bold">{t("manage.requests")}</h3>
        <ManagedRequests requests={requests} onChanged={() => void load()} />
      </section>
      <RequestForm targets={targets} onCreated={() => void load()} />
      <TargetForm onCreated={() => void load()} />
    </div>
  );
}
