import { useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { TargetOption } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";

interface Props {
  targets: TargetOption[];
  onCreated: () => void;
  onCancel?: () => void;
}

/** Creates a recording request for a target. */
export function RequestForm({ targets, onCreated, onCancel }: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [targetId, setTargetId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [desired, setDesired] = useState(2);
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<"editing" | "sending" | "failed">(
    "editing",
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request(
      "/requests",
      jsonInit("POST", {
        targetId,
        instructions: instructions.trim(),
        desiredSpeakers: desired,
        open,
        assignees: [],
      }),
    );
    if (!res.ok) return setStatus("failed");
    setInstructions("");
    setStatus("editing");
    onCreated();
  }

  if (targets.length === 0) {
    return <p className="notice notice-warn">{t("manage.no-targets")}</p>;
  }

  return (
    <form
      onSubmit={submit}
      data-testid="request-form"
      className="card space-y-4"
    >
      <h3 className="text-lg font-bold">{t("manage.new-request")}</h3>
      <label className="block">
        <span className="font-semibold">{t("manage.target")}</span>
        <select
          required
          className="field mt-1 w-full"
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
        >
          <option value="">{t("manage.pick-target")}</option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.writtenForms[0]?.text ?? target.id}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-semibold">{t("manage.instructions")}</span>
        <textarea
          required
          className="field mt-1"
          value={instructions}
          maxLength={2000}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </label>
      <label className="block">
        <span className="font-semibold">{t("manage.desired")}</span>
        <input
          type="number"
          min={1}
          max={20}
          className="field mt-1 w-24"
          value={desired}
          onChange={(e) => setDesired(Number(e.target.value))}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={open}
          onChange={(e) => setOpen(e.target.checked)}
        />
        {t("manage.open-label")}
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
          disabled={status === "sending" || targetId === ""}
        >
          {t("manage.create-request")}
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
