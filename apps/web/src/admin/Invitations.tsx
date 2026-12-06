import { useCallback, useEffect, useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { InvitationView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { LoadFailed, Loading } from "./LoadFailed";

const ROLES = ["contributor", "curator", "admin"] as const;

/** Invite people by email and role, and cancel an invitation that is still waiting. */
export function Invitations() {
  const { t } = useLocale();
  const api = useApi();
  const [list, setList] = useState<InvitationView[] | null>(null);
  const [failed, setFailed] = useState<"load" | "save" | null>(null);

  const load = useCallback(async () => {
    const res = await api.request<InvitationView[]>("/invitations");
    if (res.ok && res.data) {
      setList(res.data);
      // A save failure stays visible after the list reloads.
      setFailed((f) => (f === "load" ? null : f));
    } else {
      setFailed("load");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel(id: string) {
    const res = await api.request(`/invitations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setFailed(res.ok ? null : "save");
    await load();
  }

  return (
    <section className="space-y-4" data-testid="invitations">
      <h3 className="text-lg font-bold">{t("admin.invitations")}</h3>
      <p className="notice notice-warn">{t("admin.invite-note")}</p>
      <InviteForm
        onInvited={() => void load()}
        onFailed={(f) => setFailed(f ? "save" : null)}
      />
      {failed === "load" && <LoadFailed onRetry={() => void load()} />}
      {failed === "save" && (
        <p role="alert" className="notice notice-error">
          {t("admin.save-failed")}
        </p>
      )}
      {list === null && failed !== "load" && <Loading />}
      {list?.length === 0 && <p>{t("admin.invite-none")}</p>}
      <ul className="card-grid">
        {list?.map((invitation) => (
          <InvitationRow
            key={invitation.id}
            invitation={invitation}
            onCancel={() => void cancel(invitation.id)}
          />
        ))}
      </ul>
    </section>
  );
}

function InviteForm({
  onInvited,
  onFailed,
}: {
  onInvited: () => void;
  onFailed: (failed: boolean) => void;
}) {
  const { t } = useLocale();
  const api = useApi();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("contributor");
  const [days, setDays] = useState(7);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    const res = await api.request(
      "/invitations",
      jsonInit("POST", { email: email.trim(), role, expiresInDays: days }),
    );
    setSending(false);
    onFailed(!res.ok);
    if (res.ok) {
      setEmail("");
      // Back to the least privilege, so the next invitation is not a curator by accident.
      setRole("contributor");
      onInvited();
    }
  }

  return (
    <form
      onSubmit={submit}
      data-testid="invite-form"
      className="card flex flex-wrap items-end gap-4"
    >
      <label className="block">
        <span className="font-semibold">{t("admin.invite-email")}</span>
        <input
          type="email"
          required
          className="field mt-1"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="block">
        <span className="font-semibold">{t("admin.invite-role")}</span>
        <select
          className="field mt-1"
          value={role}
          onChange={(e) => setRole(e.target.value as typeof role)}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {t(`role.${r}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-semibold">{t("admin.invite-days")}</span>
        <input
          type="number"
          min={1}
          max={30}
          className="field mt-1 w-20"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        />
      </label>
      <button type="submit" className="btn btn-primary" disabled={sending}>
        {t("admin.invite-send")}
      </button>
    </form>
  );
}

function statusOf(invitation: InvitationView): string {
  if (invitation.cancelledAt) return "admin.invite-cancelled";
  if (invitation.usedAt) return "admin.invite-used";
  if (new Date(invitation.expiresAt).getTime() < Date.now())
    return "admin.invite-expired";
  return "admin.invite-pending";
}

function InvitationRow({
  invitation,
  onCancel,
}: {
  invitation: InvitationView;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const status = statusOf(invitation);
  return (
    <li
      data-testid="invitation"
      className="card flex flex-wrap items-center gap-x-4 gap-y-1"
    >
      <span className="font-semibold break-all">{invitation.email}</span>
      <span>{t(`role.${invitation.role}` as "role.admin")}</span>
      <span
        className={`status ${
          status === "admin.invite-used"
            ? "status-ok"
            : status === "admin.invite-pending"
              ? "status-todo"
              : "text-muted"
        }`}
      >
        <span aria-hidden="true">
          {status === "admin.invite-used"
            ? "✓"
            : status === "admin.invite-pending"
              ? "•"
              : "–"}
        </span>
        {t(status as "admin.invite-used")}
      </span>
      {status === "admin.invite-pending" && (
        <span className="text-muted">
          {t("admin.invite-expires")}{" "}
          {new Date(invitation.expiresAt).toLocaleDateString()}
        </span>
      )}
      {status === "admin.invite-pending" && (
        <button type="button" className="text-action" onClick={onCancel}>
          {t("admin.invite-cancel")}
        </button>
      )}
    </li>
  );
}
