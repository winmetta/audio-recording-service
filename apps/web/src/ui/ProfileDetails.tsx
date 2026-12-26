import { useEffect, useState, type FormEvent } from "react";
import { jsonInit, useApi } from "../api/client";
import type { Profile, UserNameCheck } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";

interface Props {
  email: string;
  /** Null while loading. */
  profile: Profile | null;
  loadFailed: boolean;
  onRetry: () => void;
  onSaved: (profile: Profile) => void;
  onBack: () => void;
}

const reasons = {
  invalid: "names.user-name-invalid",
  reserved: "names.user-name-reserved",
  taken: "names.user-name-taken",
} as const;

const CHECK_DELAY_MS = 300;

/** The screen at `/profile/details`: full name, user name and the email. */
export function ProfileDetails(props: Props) {
  const { t } = useLocale();
  if (props.profile) {
    return <NamesForm {...props} profile={props.profile} />;
  }
  return (
    <div className="card space-y-3" data-testid="profile-details">
      <h2 className="text-xl font-bold">{t("names.title")}</h2>
      {props.loadFailed && (
        <>
          <p role="alert">{t("names.load-failed")}</p>
          <button type="button" className="text-action" onClick={props.onRetry}>
            {t("home.retry")}
          </button>
        </>
      )}
    </div>
  );
}

/** Asks the server about a changed user name once typing pauses. */
function useUserNameCheck(name: string, saved: string) {
  const api = useApi();
  const [checked, setChecked] = useState<
    (UserNameCheck & { name: string }) | null
  >(null);

  useEffect(() => {
    if (name === "" || name === saved) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const res = await api.request<UserNameCheck>(
        `/profile/user-name?value=${encodeURIComponent(name)}`,
      );
      if (!stale && res.ok && res.data) setChecked({ ...res.data, name });
    }, CHECK_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [api, name, saved]);

  // An answer about an earlier spelling says nothing about this one.
  const current = checked?.name === name ? checked : null;
  return { check: current, setCheck: setChecked };
}

function NamesForm({
  email,
  profile,
  onSaved,
  onBack,
}: Props & { profile: Profile }) {
  const { t } = useLocale();
  const api = useApi();
  const [fullName, setFullName] = useState(profile.fullName);
  const [userName, setUserName] = useState(profile.userName);
  const [status, setStatus] = useState<
    "editing" | "sending" | "saved" | "failed"
  >("editing");
  const name = userName.trim();
  const { check, setCheck } = useUserNameCheck(name, profile.userName);
  const problem = check && !check.available ? check : null;

  async function save(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    const res = await api.request<
      Profile & { error?: string; suggestions?: string[] }
    >("/profile", jsonInit("PUT", { fullName, userName: name }));
    if (res.ok && res.data) {
      setFullName(res.data.fullName);
      setUserName(res.data.userName);
      onSaved(res.data);
      return setStatus("saved");
    }
    const reason = res.data?.error?.replace("user-name-", "");
    if (reason && reason in reasons) {
      setCheck({
        name,
        available: false,
        reason: reason as keyof typeof reasons,
        suggestions: res.data?.suggestions,
      });
      return setStatus("editing");
    }
    setStatus("failed");
  }

  // Any edit after a save clears the "Saved" line.
  const edited = (set: (value: string) => void) => (value: string) => {
    setStatus("editing");
    set(value);
  };

  return (
    <form
      onSubmit={save}
      data-testid="profile-details"
      className="card space-y-5"
    >
      <h2 className="text-xl font-bold">{t("names.title")}</h2>
      <label className="block">
        <span className="font-semibold">{t("names.full-name")}</span>
        <input
          required
          className="field mt-1"
          autoComplete="name"
          maxLength={100}
          value={fullName}
          onChange={(e) => edited(setFullName)(e.target.value)}
        />
      </label>
      <div className="space-y-2">
        <p id="user-name-visibility" className="text-sm">
          {t("names.visibility")}
        </p>
        <label className="block">
          <span className="font-semibold">{t("names.user-name")}</span>
          <input
            required
            className="field mt-1"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={30}
            aria-describedby="user-name-visibility user-name-rules"
            aria-invalid={problem !== null}
            value={userName}
            onChange={(e) => edited(setUserName)(e.target.value)}
          />
        </label>
        <p id="user-name-rules" className="text-sm text-muted">
          {t("names.user-name-rules")}
        </p>
        <div aria-live="polite">
          {problem?.reason && (
            <p className="notice notice-error">{t(reasons[problem.reason])}</p>
          )}
          {check?.available && name !== profile.userName && (
            <p className="text-sm">{t("names.user-name-free")}</p>
          )}
          {problem?.suggestions && problem.suggestions.length > 0 && (
            <p className="flex flex-wrap items-center gap-3 text-sm">
              {t("names.try")}
              {problem.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="text-action"
                  onClick={() => edited(setUserName)(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </p>
          )}
        </div>
      </div>
      <div>
        <p className="font-semibold">{t("names.email")}</p>
        <p className="break-all">{email}</p>
        <p className="text-sm text-muted">{t("names.email-fixed")}</p>
      </div>
      {status === "failed" && (
        <p role="alert" className="notice notice-error">
          {t("profile.failed")}
        </p>
      )}
      {status === "saved" && (
        <p role="status" className="notice notice-ok">
          {t("names.saved")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={
            status === "sending" ||
            problem !== null ||
            fullName.trim() === "" ||
            name === ""
          }
        >
          {t("names.save")}
        </button>
        <button type="button" className="text-action" onClick={onBack}>
          {t("names.back")}
        </button>
      </div>
    </form>
  );
}
