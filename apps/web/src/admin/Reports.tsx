import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { ReportGroup, ReportItem } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { LoadFailed, Loading } from "./LoadFailed";

/** Open reports, newest first, with the repeated problems that deserve a look. */
export function Reports() {
  const { t } = useLocale();
  const api = useApi();
  const [reports, setReports] = useState<ReportItem[] | null>(null);
  const [groups, setGroups] = useState<ReportGroup[]>([]);
  const [failed, setFailed] = useState<"load" | "save" | null>(null);

  const load = useCallback(async () => {
    const [r, g] = await Promise.all([
      api.request<ReportItem[]>("/reports?handled=false"),
      api.request<ReportGroup[]>("/reports/groups"),
    ]);
    if (r.ok && g.ok && r.data && g.data) {
      setReports([...r.data].sort((a, b) => b.sentAt.localeCompare(a.sentAt)));
      setGroups(g.data);
      // A save failure stays visible after the list reloads.
      setFailed((f) => (f === "load" ? null : f));
    } else {
      setFailed("load");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handled(id: string) {
    const res = await api.request(
      `/reports/${encodeURIComponent(id)}/handled`,
      {
        method: "POST",
      },
    );
    setFailed(res.ok ? null : "save");
    await load();
  }

  return (
    <section className="space-y-4" data-testid="reports">
      <h3 className="text-lg font-bold">{t("admin.reports")}</h3>
      {failed === "load" && <LoadFailed onRetry={() => void load()} />}
      {failed === "save" && (
        <p role="alert" className="notice notice-error">
          {t("admin.save-failed")}
        </p>
      )}
      {reports === null && failed !== "load" && <Loading />}
      {groups.length > 0 && (
        <div className="notice notice-warn">
          <p className="font-semibold">{t("admin.reports-groups")}</p>
          <ul>
            {groups.map((g) => (
              <li key={`${g.by}-${g.id}-${g.errorCode}`}>
                {t(
                  g.by === "user" ? "admin.group-user" : "admin.group-request",
                )}{" "}
                <code title={g.id}>{g.id.slice(0, 8)}</code>: {g.errorCode},{" "}
                {g.count} {t("admin.group-count")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {reports?.length === 0 && <p>{t("admin.reports-none")}</p>}
      <ul className="card-grid">
        {reports?.map((report) => (
          <li key={report.id} data-testid="report" className="card">
            <p className="status status-todo">
              <span aria-hidden="true">
                {report.kind === "problem" ? "!" : "+"}
              </span>
              {t(
                report.kind === "problem"
                  ? "admin.report-problem"
                  : "admin.report-suggestion",
              )}
              {report.errorCode && <> · {report.errorCode}</>}
            </p>
            <p className="whitespace-pre-wrap">{report.message}</p>
            <p className="text-muted">
              <code title={report.userId}>{report.userId.slice(0, 8)}</code>
              {" · "}
              {new Date(report.sentAt).toLocaleString()}
              {" · "}
              {report.browser} · {report.appVersion}
            </p>
            <button
              type="button"
              className="text-action"
              onClick={() => void handled(report.id)}
            >
              {t("admin.report-handled")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
