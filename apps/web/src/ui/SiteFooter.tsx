import { useLocale } from "../i18n/LocaleProvider";
import { ExternalLinkIcon, FeedbackIcon } from "./icons";

interface Props {
  /** Reports need a signed-in user: the API attaches who sent it. */
  onReport?: () => void;
}

export function SiteFooter({ onReport }: Props) {
  const { t } = useLocale();
  return (
    <footer className="flex flex-wrap items-center gap-x-6 border-t border-stone pt-4 text-sm">
      {onReport && (
        <button type="button" className="text-action" onClick={onReport}>
          <FeedbackIcon />
          {t("report.open")}
        </button>
      )}
      <a className="text-action" href="https://app.winmetta.org">
        <ExternalLinkIcon />
        {t("footer.site")}
      </a>
    </footer>
  );
}
