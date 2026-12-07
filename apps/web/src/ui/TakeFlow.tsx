import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { AgreementState, RequestView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { AgreementForm } from "./AgreementForm";
import { RecorderPanel, type TakeToSend } from "./RecorderPanel";
import { TargetText } from "./TargetText";
import { uploadTake } from "./upload";

interface Props {
  request: RequestView;
  onDone: () => void;
  onReport: (errorCode?: string, requestId?: string) => void;
}

/** Agreement first if it is not accepted yet, then recording and sending one take. */
export function TakeFlow({ request, onDone, onReport }: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [agreement, setAgreement] = useState<
    AgreementState | "none" | "failed" | null
  >(null);
  const [sent, setSent] = useState(false);
  const [changed, setChanged] = useState<"form" | "take" | null>(null);
  const [unsent, setUnsent] = useState(false);

  // Closing or reloading the tab with an unsent take loses it: ask first.
  useEffect(() => {
    if (!unsent) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsent]);

  const load = useCallback(async () => {
    const res = await api.request<AgreementState>("/agreement");
    if (res.ok && res.data) setAgreement(res.data);
    else setAgreement(res.status === 404 ? "none" : "failed");
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(take: TakeToSend) {
    const result = await uploadTake(api, request.id, take);
    if (result.kind === "sent") setSent(true);
    if (result.kind === "agreement-changed") {
      // The recording goes with the recorder when the form replaces it, so say
      // so plainly: it was not sent and has to be recorded again.
      setChanged("take");
      await load();
    }
    return result.kind === "failed" ? { error: result.error } : null;
  }

  const back = (
    <button
      type="button"
      className="text-action"
      onClick={() => {
        if (unsent && !window.confirm(t("take.leave"))) return;
        onDone();
      }}
    >
      {t("home.back")}
    </button>
  );

  if (sent) {
    return (
      <div className="space-y-4" data-testid="take-sent">
        <p role="status" className="notice notice-ok">
          {t("take.thanks")}
        </p>
        {back}
      </div>
    );
  }
  if (agreement === null) return null;
  if (agreement === "none" || agreement === "failed") {
    return (
      <div className="space-y-4">
        <p role="alert" className="notice notice-error">
          {t(agreement === "none" ? "agreement.none" : "home.load-failed")}
        </p>
        {back}
      </div>
    );
  }
  if (!agreement.accepted) {
    return (
      <div className="space-y-4">
        {changed && (
          <p role="alert" className="notice notice-error">
            {t(
              changed === "take"
                ? "agreement.changed-take"
                : "agreement.changed",
            )}
          </p>
        )}
        <AgreementForm
          agreementVersion={agreement.agreement.version}
          texts={agreement.agreement.texts}
          onAccepted={() => {
            setChanged(null);
            void load();
          }}
          onChanged={() => {
            setChanged("form");
            void load();
          }}
        />
        {back}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <RecorderPanel
        target={<TargetText target={request.target} />}
        onReport={(code) => onReport(code, request.id)}
        onUnsent={setUnsent}
        onSubmit={send}
      />
      {back}
    </div>
  );
}
