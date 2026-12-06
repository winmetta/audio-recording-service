import { useLocale } from "../i18n/LocaleProvider";
import { FeedbackIcon } from "./icons";

interface Props {
  /** Reports need a signed-in user: the API attaches who sent it. */
  onReport?: () => void;
}

export function SiteFooter({ onReport }: Props) {
  const { t } = useLocale();
  return (
    <footer className="flex flex-wrap items-center gap-x-6 border-t border-stone pt-4 text-sm">
      <a className="text-action" href="https://app.winmetta.org">
        <img
          src="/winmetta-logo.png"
          alt=""
          width="24"
          height="24"
          className="shrink-0"
        />
        {t("footer.site")}
      </a>
      {onReport && (
        <button
          type="button"
          className="text-action ml-auto"
          onClick={onReport}
        >
          <FeedbackIcon />
          {t("report.open")}
        </button>
      )}
    </footer>
  );
}
