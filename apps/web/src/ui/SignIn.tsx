import { useEffect, useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import { useLocale } from "../i18n/LocaleProvider";

/** Win Metta's recording mailbox, for a person who typed the wrong address or was not invited. */
export const CONTACT_ADDRESS = "recording@winmetta.org";
/** How long before the link can be asked for again (the API also limits requests). */
export const RESEND_AFTER_MS = 30_000;

export function SignIn() {
  const { t } = useLocale();
  const api = useApi();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "editing" | "sending" | "sent" | "too-many" | "failed"
  >("editing");
  const [canResend, setCanResend] = useState(false);

  useEffect(() => {
    if (status !== "sent") return;
    setCanResend(false);
    const timer = setTimeout(() => setCanResend(true), RESEND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status]);

  async function request() {
    setStatus("sending");
    const res = await api.request(
      "/auth/sign-in/magic-link",
      jsonInit("POST", { email: email.trim(), callbackURL: "/" }),
    );
    if (res.ok) setStatus("sent");
    else setStatus(res.status === 429 ? "too-many" : "failed");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void request();
  }

  return (
    <section
      data-testid="sign-in"
      className="card mx-auto max-w-md space-y-4 p-6"
    >
      <h2 className="text-xl font-bold">{t("signin.title")}</h2>
      <p>{t("signin.intro")}</p>
      {status === "sent" ? (
        // The same answer whether or not the address was invited.
        <div className="space-y-3">
          <p role="status" className="notice notice-ok">
            {t("signin.sent")}
          </p>
          <p className="text-sm text-muted">
            {t("signin.sent-to")} <strong>{email.trim()}</strong>
          </p>
          <div className="flex flex-wrap items-center gap-x-6">
            <button
              type="button"
              className="text-action"
              onClick={() => setStatus("editing")}
            >
              {t("signin.different")}
            </button>
            {canResend ? (
              <button
                type="button"
                className="text-action"
                onClick={() => void request()}
              >
                {t("signin.resend")}
              </button>
            ) : (
              <span className="text-sm text-muted">
                {t("signin.resend-wait")}
              </span>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="font-semibold">{t("signin.email")}</span>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder={t("signin.email-placeholder")}
              className="field mt-1"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {status === "too-many" && (
            <p role="alert" className="notice notice-error">
              {t("signin.too-many")}
            </p>
          )}
          {status === "failed" && (
            <p role="alert" className="notice notice-error">
              {t("signin.failed")}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={status === "sending"}
          >
            {t("signin.send")}
          </button>
        </form>
      )}
      <p className="text-sm text-muted">
        {t("signin.help")}{" "}
        <a className="text-action" href={`mailto:${CONTACT_ADDRESS}`}>
          {t("signin.contact")}
        </a>
      </p>
    </section>
  );
}
