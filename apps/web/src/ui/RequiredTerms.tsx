import { useState } from "react";
import { useLocale } from "../i18n/LocaleProvider";
import type { AgreementTexts } from "../api/types";
import { Markdown } from "./Markdown";

/** Each language's own name, so a reader can find theirs. */
const NAMES = { en: "English", my: "မြန်မာ" } as const;

type Lang = keyof typeof NAMES;

/**
 * What every volunteer agrees to by accepting (the required licence): the
 * published agreement text (Markdown, shown as formatted text), on the
 * agreement and again on the Agreement
 * and choices screen. A toggle switches between the English and Myanmar text,
 * independent of the site language: it starts in the site's language and the
 * reader can then read both. The optional uses come after it, and nothing here
 * can be unticked.
 */
export function RequiredTerms({
  texts,
  className = "",
}: {
  texts: AgreementTexts;
  className?: string;
}) {
  const { t, locale } = useLocale();
  const hasMy = texts.my.trim() !== "";
  // Starts in the site's language (English until Myanmar text is published);
  // the reader's own pick then stays, whatever the site language does.
  const [picked, setPicked] = useState<Lang | null>(null);
  const fallback: Lang = locale === "my" && hasMy ? "my" : "en";
  const lang = picked ?? fallback;
  return (
    <section
      aria-labelledby="uses-title"
      data-testid="required-uses"
      className={`space-y-2 ${className}`}
    >
      <h3 id="uses-title" className="font-semibold">
        {t("agreement.uses-title")}
      </h3>
      {hasMy && (
        <div
          role="group"
          aria-label={t("agreement.text-language")}
          className="choice-group"
        >
          {(Object.keys(NAMES) as Lang[]).map((code) => (
            <button
              key={code}
              type="button"
              lang={code}
              className="choice"
              aria-pressed={lang === code}
              onClick={() => setPicked(code)}
            >
              <span aria-hidden="true" className="choice-mark">
                {lang === code ? "✓" : ""}
              </span>
              {NAMES[code]}
            </button>
          ))}
        </div>
      )}
      <div lang={lang}>
        <Markdown>{texts[lang]}</Markdown>
      </div>
      <p className="font-semibold">{t("agreement.uses-not")}</p>
    </section>
  );
}
