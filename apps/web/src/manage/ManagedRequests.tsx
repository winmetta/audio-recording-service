import { useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { ManagedRequestView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { TargetText } from "../ui/TargetText";

interface Props {
  requests: ManagedRequestView[];
  /** Called after any change, so the list is loaded again. */
  onChanged: () => void;
}

export function ManagedRequests({ requests, onChanged }: Props) {
  const { t } = useLocale();
  if (requests.length === 0) return <p>{t("manage.none")}</p>;
  return (
    <div className="card-grid">
      {requests.map((request) => (
        <ManagedRequest
          key={request.id}
          request={request}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

function ManagedRequest({
  request,
  onChanged,
}: {
  request: ManagedRequestView;
  onChanged: () => void;
}) {
  const { t } = useLocale();
  const api = useApi();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  async function release(userId: string) {
    const res = await api.request(
      `/requests/${request.id}/claims/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    );
    setFailed(!res.ok);
    onChanged();
  }

  async function addInstructions(event: FormEvent) {
    event.preventDefault();
    const res = await api.request(
      `/requests/${request.id}/instructions`,
      jsonInit("POST", { text: text.trim() }),
    );
    setFailed(!res.ok);
    if (res.ok) setText("");
    onChanged();
  }

  const history = request.instructionHistory.slice(0, -1).reverse();
  return (
    <article data-testid="managed-request" className="card space-y-3">
      <TargetText target={request.target} />
      <p className="text-sm">
        {t("manage.version")} {request.instructions.version}:{" "}
        {request.instructions.text}
      </p>
      <p className="text-sm text-muted">
        {request.claims.length} / {request.desiredSpeakers}{" "}
        {t("manage.claimed")}
        {" · "}
        <span aria-hidden="true">{request.open ? "● " : "○ "}</span>
        {request.open ? t("manage.open") : t("manage.closed")}
      </p>
      {history.length > 0 && (
        <details className="text-sm">
          <summary>{t("manage.history")}</summary>
          <ul className="list-disc pl-5">
            {history.map((h) => (
              <li key={h.version}>
                {h.version}: {h.text}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="text-sm">
        <p className="font-semibold">{t("manage.claims")}</p>
        {request.claims.length === 0 && <p>{t("manage.no-claims")}</p>}
        <ul>
          {request.claims.map((userId) => (
            <li key={userId} className="flex items-center gap-3">
              <span>
                {request.userNames?.[userId] && (
                  <>{request.userNames[userId]} · </>
                )}
                <code title={userId}>{userId.slice(0, 8)}</code>
              </span>
              <button
                type="button"
                className="text-action"
                onClick={() => void release(userId)}
              >
                {t("manage.release")}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={addInstructions} className="space-y-2">
        <label className="block text-sm">
          <span className="font-semibold">{t("manage.new-instructions")}</span>
          <textarea
            required
            className="field mt-1"
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-outline">
          {t("manage.save-instructions")}
        </button>
      </form>
      {failed && (
        <p role="alert" className="notice notice-error">
          {t("manage.save-failed")}
        </p>
      )}
    </article>
  );
}
