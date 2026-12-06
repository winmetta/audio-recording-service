import { useLocale } from "../i18n/LocaleProvider";
import { navigate, useRoute, type Route } from "../route";
import { AgreementAdmin } from "./AgreementAdmin";
import { Invitations } from "./Invitations";
import { Reports } from "./Reports";
import { Uses } from "./Uses";

const tabs = [
  ["admin-invitations", "admin.invitations"],
  ["admin-reports", "admin.reports"],
  ["admin-agreement", "admin.agreement"],
] as const;

/**
 * The admin's page, one section at a time as tabs with their own paths: who
 * may sign in, what people reported, and the agreement.
 */
export function AdminArea() {
  const { t } = useLocale();
  const route = useRoute();
  return (
    <div className="space-y-6" data-testid="admin">
      <div className="space-y-1">
        <h2 className="text-xl font-bold">{t("admin.title")}</h2>
        <p className="text-muted">{t("admin.no-audio")}</p>
      </div>
      <nav className="nav-tabs" aria-label={t("admin.sections")}>
        {tabs.map(([name, label]) => (
          <button
            key={name}
            type="button"
            className="nav-tab"
            aria-current={route.name === name ? "page" : undefined}
            onClick={() => navigate({ name } as Route)}
          >
            {t(label)}
          </button>
        ))}
      </nav>
      {route.name === "admin-reports" ? (
        <Reports />
      ) : route.name === "admin-agreement" ? (
        <div className="space-y-8">
          <AgreementAdmin />
          <Uses />
        </div>
      ) : (
        <Invitations />
      )}
    </div>
  );
}
