import { useLocale } from "../i18n/LocaleProvider";

export type Credit = "anonymous" | "name" | "display-name";

export interface Optional {
  modelTraining: boolean;
  voiceSynthesis: boolean;
  datasetRelease: boolean;
  publicRelease: boolean;
}

export const NO_OPTIONAL: Optional = {
  modelTraining: false,
  voiceSynthesis: false,
  datasetRelease: false,
  publicRelease: false,
};

const choices = [
  ["modelTraining", "agreement.model-training"],
  ["voiceSynthesis", "agreement.voice-synthesis"],
  ["datasetRelease", "agreement.dataset-release"],
  ["publicRelease", "agreement.public-release"],
] as const;

interface CreditProps {
  credit: Credit;
  displayName: string;
  onCredit: (credit: Credit) => void;
  onDisplayName: (name: string) => void;
}

/** How the person is credited, shared by the agreement and the Profile screen. */
export function CreditChoice({
  credit,
  displayName,
  onCredit,
  onDisplayName,
}: CreditProps) {
  const { t } = useLocale();
  return (
    <>
      <div role="group" aria-labelledby="credit-label" className="space-y-1">
        <p id="credit-label" className="font-semibold">
          {t("agreement.credit")}
        </p>
        <div className="choice-group choice-group-stacked">
          {(["anonymous", "name", "display-name"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="choice"
              aria-pressed={credit === value}
              onClick={() => onCredit(value)}
            >
              <span aria-hidden="true" className="choice-mark">
                {credit === value ? "✓" : ""}
              </span>
              {t(`agreement.credit.${value}`)}
            </button>
          ))}
        </div>
      </div>
      {credit === "display-name" && (
        <label className="block">
          <span className="font-semibold">{t("agreement.display-name")}</span>
          <input
            className="field mt-1"
            value={displayName}
            maxLength={80}
            onChange={(event) => onDisplayName(event.target.value)}
          />
        </label>
      )}
    </>
  );
}

interface OptionalProps {
  optional: Optional;
  onChange: (optional: Optional) => void;
  /** Say that later changes apply only to recordings sent afterwards. */
  later?: boolean;
}

/** The four separate optional uses, each unticked until the person ticks it. */
export function OptionalChoices({ optional, onChange, later }: OptionalProps) {
  const { t } = useLocale();
  return (
    <fieldset className="space-y-1">
      <legend className="font-semibold">{t("agreement.optional")}</legend>
      {later && <p className="text-muted">{t("agreement.optional-later")}</p>}
      {choices.map(([field, key]) => (
        <label key={field} className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={optional[field]}
            onChange={(event) =>
              onChange({ ...optional, [field]: event.target.checked })
            }
          />
          {t(key)}
        </label>
      ))}
    </fieldset>
  );
}
