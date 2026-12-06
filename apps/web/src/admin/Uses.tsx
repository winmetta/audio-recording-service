import { useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { UseCounts } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { Loading } from "./LoadFailed";

const rows = [
  ["modelTraining", "admin.uses-model-training"],
  ["voiceSynthesis", "admin.uses-voice-synthesis"],
  ["datasetRelease", "admin.uses-dataset-release"],
  ["publicRelease", "admin.uses-public-release"],
] as const;

/** Counts of approved recordings each optional use may include (never the audio). */
export function Uses() {
  const { t } = useLocale();
  const api = useApi();
  const [counts, setCounts] = useState<UseCounts | "failed" | null>(null);

  useEffect(() => {
    void api.request<UseCounts>("/uses").then((res) => {
      setCounts(res.ok && res.data ? res.data : "failed");
    });
  }, [api]);

  return (
    <section className="space-y-4" data-testid="uses">
      <h3 className="text-lg font-bold">{t("admin.uses")}</h3>
      <p className="text-muted">{t("admin.uses-intro")}</p>
      {counts === null && <Loading />}
      {counts === "failed" && (
        <p role="alert" className="notice notice-error">
          {t("admin.load-failed")}
        </p>
      )}
      {counts !== null && counts !== "failed" && (
        <dl className="card md:max-w-2xl">
          <div className="flex justify-between gap-4">
            <dt>{t("admin.uses-approved")}</dt>
            <dd className="font-semibold">{counts.approved}</dd>
          </div>
          {rows.map(([use, key]) => (
            <div key={use} className="flex justify-between gap-4">
              <dt>{t(key)}</dt>
              <dd className="font-semibold">{counts.uses[use]}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
