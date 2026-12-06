import { useEffect, useId, useRef, useState } from "react";
import type { SessionUser } from "../api/types";
import { areasOf } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";

/** The highest role names the person's hat: admin, then curator, then contributor. */
export function roleOf(user: SessionUser): "admin" | "curator" | "contributor" {
  const areas = areasOf(user);
  if (areas.includes("admin")) return "admin";
  if (areas.includes("manage") || areas.includes("review")) return "curator";
  return "contributor";
}

interface Props {
  user: SessionUser;
  onProfile: () => void;
  onSignOut: () => void;
}

/**
 * The top-right account menu: who is signed in (role and email, only inside
 * the menu, not in the header), and Sign out.
 */
export function AccountMenu({ user, onProfile, onSignOut }: Props) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const identity = `${t(`role.${roleOf(user)}`)} · ${user.email}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  return (
    <div className="flex items-center gap-3">
      <div className="relative" ref={root}>
        <button
          ref={button}
          type="button"
          className="account-button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={t("account.menu")}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true">{user.email.slice(0, 1).toUpperCase()}</span>
        </button>
        {open && (
          <div id={panelId} className="account-panel">
            <p className="text-sm text-muted">{t("account.signed-in-as")}</p>
            <p className="font-semibold break-all">{identity}</p>
            <button
              type="button"
              className="text-action block"
              onClick={() => {
                setOpen(false);
                onProfile();
              }}
            >
              {t("account.profile")}
            </button>
            <button
              type="button"
              className="text-action"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              {t("signin.out")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
