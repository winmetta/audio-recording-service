import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { ManagedRequestView, TargetOption } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { navigate, useRoute } from "../route";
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
  // Which form is open is part of the address.
  const route = useRoute();
  const form =
    route.name === "manage-new-request"
      ? "request"
      : route.name === "manage-new-target"
        ? "target"
        : null;
  const setForm = (which: "request" | "target" | null) =>
    navigate({
      name:
        which === "request"
          ? "manage-new-request"
          : which === "target"
            ? "manage-new-target"
            : "manage-list",
    });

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

  const toggle = (which: "request" | "target") =>
    setForm(form === which ? null : which);
  const created = () => {
    setForm(null);
    void load();
  };

  return (
    <div className="space-y-6" data-testid="manage">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t("manage.title")}</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={form === "request"}
            onClick={() => toggle("request")}
          >
            {t("manage.new-request")}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            aria-expanded={form === "target"}
            onClick={() => toggle("target")}
          >
            {t("manage.new-target")}
          </button>
        </div>
      </div>
      {form === "request" && (
        <RequestForm
          targets={targets}
          onCreated={created}
          onCancel={() => setForm(null)}
        />
      )}
      {form === "target" && (
        <TargetForm onCreated={created} onCancel={() => setForm(null)} />
      )}
      <section className="space-y-3">
        <h3 className="text-lg font-bold">{t("manage.requests")}</h3>
        <ManagedRequests requests={requests} onChanged={() => void load()} />
      </section>
    </div>
  );
}
