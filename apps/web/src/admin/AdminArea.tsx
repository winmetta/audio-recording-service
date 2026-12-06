import { useLocale } from "../i18n/LocaleProvider";
import { AgreementAdmin } from "./AgreementAdmin";
import { Invitations } from "./Invitations";
import { Reports } from "./Reports";
import { Uses } from "./Uses";

/** The admin's page: who may sign in, what people reported, and the agreement version. */
export function AdminArea() {
  const { t } = useLocale();
  return (
    <div className="space-y-8" data-testid="admin">
      <h2 className="text-xl font-bold">{t("admin.title")}</h2>
      <Invitations />
      <Reports />
      <AgreementAdmin />
      <Uses />
    </div>
  );
}
