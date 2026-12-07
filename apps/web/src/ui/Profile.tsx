import { useCallback, useEffect, useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { AgreementState } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import {
  CreditChoice,
  NO_OPTIONAL,
  OptionalChoices,
  type Credit,
} from "./ConsentChoices";
import { RequiredTerms } from "./RequiredTerms";

type Loaded = AgreementState | "none" | "failed" | null;

/**
 * The screen at `/profile/agreement-choices`: the terms every volunteer
 * accepts, then change how you are credited and which optional
 * uses you agree to. Recordings already sent keep the choices they were sent
 * with (their consent snapshot); only later ones use the new choices.
 */
export function Profile() {
  const { t } = useLocale();
  const api = useApi();
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [credit, setCredit] = useState<Credit>("anonymous");
  const [displayName, setDisplayName] = useState("");
  const [optional, setOptional] = useState(NO_OPTIONAL);
  const [status, setStatus] = useState<
    "editing" | "sending" | "saved" | "failed"
  >("editing");

  const load = useCallback(async () => {
    const res = await api.request<AgreementState>("/agreement");
    if (!res.ok || !res.data) {
      setLoaded(res.status === 404 ? "none" : "failed");
      return;
    }
    const { choices } = res.data;
    if (choices) {
      setCredit(choices.credit);
      setDisplayName(choices.displayName ?? "");
      setOptional(choices.optional);
    }
    setLoaded(res.data);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loaded === null) return null;
  if (loaded === "none" || loaded === "failed" || !loaded.accepted) {
    const key =
      loaded === "none"
        ? "profile.none"
        : loaded === "failed"
          ? "home.load-failed"
          : "profile.not-accepted";
    return (
      <div className="card space-y-3" data-testid="profile">
        <h2 className="text-xl font-bold">{t("profile.title")}</h2>
        <p role={loaded === "failed" ? "alert" : undefined}>{t(key)}</p>
        {/* The terms can be read before accepting them. */}
        {typeof loaded === "object" && (
          <RequiredTerms texts={loaded.agreement.texts} />
        )}
      </div>
    );
  }

  const ready = credit !== "display-name" || displayName.trim() !== "";

  async function save(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request(
      "/agreement/choices",
      jsonInit("PUT", {
        credit,
        ...(credit === "display-name"
          ? { displayName: displayName.trim() }
          : {}),
        optional,
      }),
    );
    setStatus(res.ok ? "saved" : "failed");
  }

  // Any edit after a save clears the "Saved" line.
  const edited =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setStatus("editing");
      set(value);
    };

  return (
    <form
      onSubmit={save}
      data-testid="profile"
      className="card space-y-5 md:grid md:grid-cols-2 md:gap-x-8 md:gap-y-5 md:space-y-0"
    >
      <h2 className="text-xl font-bold md:col-span-2">{t("profile.title")}</h2>
      <p className="md:col-span-2">
        {t("profile.version")}: <code>{loaded.agreement.version}</code>
      </p>
      <RequiredTerms texts={loaded.agreement.texts} className="md:col-span-2" />
      <h3 className="text-lg font-bold md:col-span-2">
        {t("profile.change-title")}
      </h3>
      <p className="md:col-span-2">{t("profile.intro")}</p>
      <div className="space-y-5">
        <CreditChoice
          credit={credit}
          displayName={displayName}
          onCredit={edited(setCredit)}
          onDisplayName={edited(setDisplayName)}
        />
      </div>
      <OptionalChoices optional={optional} onChange={edited(setOptional)} />
      <div className="space-y-5 md:col-span-2">
        {status === "failed" && (
          <p role="alert" className="notice notice-error">
            {t("profile.failed")}
          </p>
        )}
        {status === "saved" && (
          <p role="status" className="notice notice-ok">
            {t("profile.saved")}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!ready || status === "sending"}
        >
          {t("profile.save")}
        </button>
      </div>
    </form>
  );
}
