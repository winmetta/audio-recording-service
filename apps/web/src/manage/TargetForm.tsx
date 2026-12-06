import { useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import { useLocale } from "../i18n/LocaleProvider";

const LANGUAGES = ["pi", "my", "en"] as const;
const SCRIPTS = ["Latn", "Mymr"] as const;
const MAX_FORMS = 3;

interface Form {
  text: string;
  language: (typeof LANGUAGES)[number];
  script: (typeof SCRIPTS)[number];
}

const blank = (): Form => ({ text: "", language: "pi", script: "Latn" });

/** Creates a pronunciation target: what is said, in one or more written forms. */
export function TargetForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel?: () => void;
}) {
  const { t } = useLocale();
  const api = useApi();
  const [spoken, setSpoken] = useState<Form["language"]>("pi");
  const [forms, setForms] = useState<Form[]>([blank()]);
  const [context, setContext] = useState("");
  const [tradition, setTradition] = useState("");
  const [status, setStatus] = useState<"editing" | "sending" | "failed">(
    "editing",
  );

  const change = (index: number, patch: Partial<Form>) =>
    setForms(forms.map((f, i) => (i === index ? { ...f, ...patch } : f)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request(
      "/targets",
      jsonInit("POST", {
        spokenLanguage: spoken,
        writtenForms: forms.map((f) => ({ ...f, text: f.text.trim() })),
        context: context.trim(),
        ...(tradition.trim() ? { tradition: tradition.trim() } : {}),
      }),
    );
    if (!res.ok) return setStatus("failed");
    setForms([blank()]);
    setContext("");
    setTradition("");
    setStatus("editing");
    onCreated();
  }

  return (
    <form
      onSubmit={submit}
      data-testid="target-form"
      className="card space-y-4"
    >
      <h3 className="text-lg font-bold">{t("manage.new-target")}</h3>
      <label className="block">
        <span className="font-semibold">{t("manage.spoken")}</span>
        <select
          className="field mt-1"
          value={spoken}
          onChange={(e) => setSpoken(e.target.value as Form["language"])}
        >
          {LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {t(`lang.${code}`)}
            </option>
          ))}
        </select>
      </label>
      {forms.map((form, index) => (
        <fieldset
          key={index}
          className="space-y-2 rounded-xl border border-stone p-3"
        >
          <legend className="px-1 font-semibold">
            {t("manage.written-form")} {index + 1}
          </legend>
          <label className="block">
            <span>{t("manage.form-text")}</span>
            <input
              required
              className="field mt-1"
              value={form.text}
              maxLength={500}
              onChange={(e) => change(index, { text: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-4">
            <label>
              <span className="block">{t("manage.form-language")}</span>
              <select
                className="field w-auto"
                value={form.language}
                onChange={(e) =>
                  change(index, {
                    language: e.target.value as Form["language"],
                  })
                }
              >
                {LANGUAGES.map((code) => (
                  <option key={code} value={code}>
                    {t(`lang.${code}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="block">{t("manage.form-script")}</span>
              <select
                className="field w-auto"
                value={form.script}
                onChange={(e) =>
                  change(index, { script: e.target.value as Form["script"] })
                }
              >
                {SCRIPTS.map((code) => (
                  <option key={code} value={code}>
                    {t(`script.${code}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {forms.length > 1 && (
            <button
              type="button"
              className="text-action text-sm"
              onClick={() => setForms(forms.filter((_, i) => i !== index))}
            >
              {t("manage.remove-form")}
            </button>
          )}
        </fieldset>
      ))}
      {forms.length < MAX_FORMS && (
        <button
          type="button"
          className="text-action"
          onClick={() => setForms([...forms, blank()])}
        >
          {t("manage.add-form")}
        </button>
      )}
      <label className="block">
        <span className="font-semibold">{t("manage.context")}</span>
        <textarea
          required
          className="field mt-1"
          value={context}
          maxLength={1000}
          onChange={(e) => setContext(e.target.value)}
        />
      </label>
      <label className="block">
        <span className="font-semibold">{t("manage.tradition")}</span>
        <input
          className="field mt-1"
          value={tradition}
          maxLength={100}
          onChange={(e) => setTradition(e.target.value)}
        />
      </label>
      {status === "failed" && (
        <p role="alert" className="notice notice-error">
          {t("manage.save-failed")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={status === "sending"}
        >
          {t("manage.create-target")}
        </button>
        {onCancel && (
          <button type="button" className="text-action" onClick={onCancel}>
            {t("manage.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
