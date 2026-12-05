import { useState } from "react";
import { useLocale } from "../i18n/LocaleProvider";
import type { UnsupportedReason } from "../recorder/support";

export function UnsupportedBrowser({ reason }: { reason: UnsupportedReason }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
  }

  return (
    <section
      data-testid="unsupported"
      className="space-y-4 rounded-lg bg-sand p-6"
    >
      <h1 className="text-2xl font-bold">{t("unsupported.title")}</h1>
      <p>{t("unsupported.body")}</p>
      {reason === "insecure-context" && (
        <p>{t("unsupported.insecure-context")}</p>
      )}
      <p>
        <button type="button" className="text-action" onClick={copyLink}>
          {t("unsupported.copy")}
        </button>
      </p>
      {copied && <p role="status">{t("unsupported.copied")}</p>}
    </section>
  );
}
