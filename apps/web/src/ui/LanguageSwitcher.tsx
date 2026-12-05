import { useLocale } from "../i18n/LocaleProvider";

/**
 * Lets the volunteer change the interface language at any time. It renders
 * nothing while only one language is available, so no dead control is shown.
 */
export function LanguageSwitcher() {
  const { locale, available, setLocale, t } = useLocale();
  if (available.length < 2) return null;
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span>{t("language.label")}</span>
      <select
        className="rounded border px-2 py-1"
        value={locale}
        onChange={(event) => setLocale(event.target.value)}
      >
        {available.map(({ code, name }) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
