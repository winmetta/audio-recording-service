import { useCallback, useEffect, useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { AgreementInfo, AgreementState } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { LoadFailed, Loading } from "./LoadFailed";

/** Shows the current agreement version and publishes a new one after a confirmation. */
export function AgreementAdmin() {
  const { t } = useLocale();
  const api = useApi();
  const [current, setCurrent] = useState<AgreementInfo | null | "loading">(
    "loading",
  );
  const [failed, setFailed] = useState<"load" | "save" | null>(null);
  const [version, setVersion] = useState("");
  const [en, setEn] = useState("");
  const [my, setMy] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const load = useCallback(async () => {
    const res = await api.request<AgreementState>("/agreement");
    if (res.ok && res.data) {
      setCurrent(res.data.agreement);
      // A new version usually edits the current text, so start from it (once).
      setEn((typed) => typed || res.data!.agreement.texts.en);
      setMy((typed) => typed || res.data!.agreement.texts.my);
      setFailed(null);
    } else if (res.status === 404) {
      setCurrent(null);
    } else {
      setFailed("load");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  // Acceptances are kept per version, so reusing the version would ask nobody to accept again.
  const sameVersion =
    current !== null &&
    current !== "loading" &&
    current.version === version.trim();

  // Myanmar script block; the API checks the same, so English cannot be pasted twice.
  const hasMyanmar = /[\u1000-\u109F]/.test(my);
  const ready = en.trim() !== "" && my.trim() !== "" && hasMyanmar;

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (sameVersion || !ready) return;
    const res = await api.request(
      "/agreement",
      jsonInit("PUT", {
        version: version.trim(),
        texts: { en: en.trim(), my: my.trim() },
      }),
    );
    setFailed(res.ok ? null : "save");
    if (res.ok) {
      setVersion("");
      setConfirmed(false);
      await load();
    }
  }

  return (
    <section className="space-y-4" data-testid="agreement-admin">
      <h3 className="text-lg font-bold">{t("admin.agreement")}</h3>
      {current === "loading" && failed !== "load" && <Loading />}
      {failed === "load" && <LoadFailed onRetry={() => void load()} />}
      {current === null && <p>{t("admin.agreement-none")}</p>}
      {current && current !== "loading" && (
        <p className="card">
          {t("admin.agreement-current")}: <code>{current.version}</code>
        </p>
      )}
      <form onSubmit={publish} className="card space-y-4 md:max-w-2xl">
        <h4 className="font-semibold">{t("admin.agreement-new")}</h4>
        <label className="block">
          <span className="font-semibold">{t("admin.agreement-version")}</span>
          <input
            required
            maxLength={40}
            className="field mt-1"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
          />
        </label>
        <p className="text-muted">{t("admin.agreement-text-hint")}</p>
        <label className="block">
          <span className="font-semibold">{t("admin.agreement-en")}</span>
          <textarea
            required
            rows={10}
            maxLength={20000}
            lang="en"
            className="field mt-1"
            value={en}
            onChange={(e) => setEn(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="font-semibold">{t("admin.agreement-my")}</span>
          <textarea
            required
            rows={10}
            maxLength={20000}
            lang="my"
            className="field mt-1"
            value={my}
            onChange={(e) => setMy(e.target.value)}
          />
        </label>
        {my.trim() !== "" && !hasMyanmar && (
          <p role="alert" className="notice notice-error">
            {t("admin.agreement-my-missing")}
          </p>
        )}
        <p className="notice notice-warn">{t("admin.agreement-warning")}</p>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          {t("admin.agreement-confirm")}
        </label>
        {sameVersion && (
          <p role="alert" className="notice notice-error">
            {t("admin.agreement-same-version")}
          </p>
        )}
        {failed === "save" && (
          <p role="alert" className="notice notice-error">
            {t("admin.save-failed")}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-danger"
          disabled={!confirmed || sameVersion || !ready}
        >
          {t("admin.agreement-publish")}
        </button>
      </form>
    </section>
  );
}
