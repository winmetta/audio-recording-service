import { useLocale } from "../i18n/LocaleProvider";

/** A list that could not load, with a way to ask again. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useLocale();
  return (
    <div role="alert" className="notice notice-error space-y-1">
      <p>{t("admin.load-failed")}</p>
      <button type="button" className="text-action" onClick={onRetry}>
        {t("home.retry")}
      </button>
    </div>
  );
}

/** The polite line shown while a list loads. */
export function Loading() {
  const { t } = useLocale();
  return (
    <p role="status" className="text-muted">
      {t("admin.loading")}
    </p>
  );
}
