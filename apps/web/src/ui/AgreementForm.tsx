import { useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import { useLocale } from "../i18n/LocaleProvider";
import {
  CreditChoice,
  NO_OPTIONAL,
  OptionalChoices,
  type Credit,
} from "./ConsentChoices";

interface Props {
  agreementVersion: string;
  onAccepted: () => void;
  /** The agreement changed while the form was open: load the new one. */
  onChanged: () => void;
}

/**
 * The release a contributor accepts before recording. The wording is a draft
 * until counsel and Burmese readers have reviewed it (proposal §7), and the
 * form says so. The optional uses are separate and start unticked.
 */
export function AgreementForm({
  agreementVersion,
  onAccepted,
  onChanged,
}: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [age, setAge] = useState(false);
  const [credit, setCredit] = useState<Credit>("anonymous");
  const [displayName, setDisplayName] = useState("");
  const [optional, setOptional] = useState(NO_OPTIONAL);
  const [status, setStatus] = useState<"editing" | "sending" | "failed">(
    "editing",
  );

  const needsName = credit === "display-name";
  const ready = age && (!needsName || displayName.trim() !== "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request(
      "/agreement/accept",
      jsonInit("POST", {
        agreementVersion,
        ageConfirmed: true,
        credit,
        ...(needsName ? { displayName: displayName.trim() } : {}),
        optional,
      }),
    );
    if (res.ok) return onAccepted();
    if (res.status === 409) return onChanged();
    setStatus("failed");
  }

  return (
    <form
      onSubmit={submit}
      data-testid="agreement"
      className="card space-y-5 md:grid md:grid-cols-2 md:gap-x-8 md:gap-y-5 md:space-y-0"
    >
      <h2 className="text-xl font-bold md:col-span-2">
        {t("agreement.title")}
      </h2>
      <p role="note" className="font-semibold md:col-span-2">
        {t("agreement.draft")}
      </p>
      <section
        aria-labelledby="uses-title"
        data-testid="required-uses"
        className="space-y-2 md:col-span-2"
      >
        <h3 id="uses-title" className="font-semibold">
          {t("agreement.uses-title")}
        </h3>
        <p>{t("agreement.uses-intro")}</p>
        <ul className="list-disc space-y-1 ps-6">
          <li>{t("agreement.uses-1")}</li>
          <li>{t("agreement.uses-2")}</li>
          <li>{t("agreement.uses-3")}</li>
        </ul>
        <p className="font-semibold">{t("agreement.uses-not")}</p>
      </section>
      <div className="space-y-5">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={age}
            onChange={(event) => setAge(event.target.checked)}
          />
          {t("agreement.age")}
        </label>
        <CreditChoice
          credit={credit}
          displayName={displayName}
          onCredit={setCredit}
          onDisplayName={setDisplayName}
        />
      </div>
      <OptionalChoices optional={optional} onChange={setOptional} later />
      <div className="space-y-5 md:col-span-2">
        {status === "failed" && (
          <p role="alert" className="notice notice-error">
            {t("agreement.failed")}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!ready || status === "sending"}
        >
          {t("agreement.accept")}
        </button>
      </div>
    </form>
  );
}
