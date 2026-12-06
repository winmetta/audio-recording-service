import { useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import { useLocale } from "../i18n/LocaleProvider";

export function SignIn() {
  const { t } = useLocale();
  const api = useApi();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "editing" | "sending" | "sent" | "too-many" | "failed"
  >("editing");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request(
      "/auth/sign-in/magic-link",
      jsonInit("POST", { email: email.trim(), callbackURL: "/" }),
    );
    if (res.ok) setStatus("sent");
    else setStatus(res.status === 429 ? "too-many" : "failed");
  }

  return (
    <section data-testid="sign-in" className="space-y-4">
      <h2 className="text-xl font-bold">{t("signin.title")}</h2>
      <p>{t("signin.intro")}</p>
      {status === "sent" ? (
        // The same answer whether or not the address was invited.
        <p role="status" className="notice notice-ok">
          {t("signin.sent")}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="font-semibold">{t("signin.email")}</span>
            <input
              type="email"
              required
              autoComplete="email"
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
    </section>
  );
}
