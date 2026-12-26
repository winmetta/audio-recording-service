import { useEffect, useMemo, useState } from "react";
import { useApi } from "./api/client";
import { useProfile } from "./api/profile";
import { useSession } from "./api/session";
import { areasOf, isCurator, type RequestView } from "./api/types";
import { useLocale } from "./i18n/LocaleProvider";
import { apiReportSink } from "./report/api-sink";
import {
  areaOfRoute,
  HOME,
  currentRoute,
  navigate,
  routeOfArea,
  useRoute,
} from "./route";
import { browserEnv, checkSupport, type Support } from "./recorder/support";
import { AdminArea } from "./admin/AdminArea";
import { ManageArea } from "./manage/ManageArea";
import { ReviewArea } from "./review/ReviewArea";
import { AccountMenu } from "./ui/AccountMenu";
import { LanguageSwitcher } from "./ui/LanguageSwitcher";
import { ReportDialog } from "./ui/ReportDialog";
import { Profile } from "./ui/Profile";
import { ProfileDetails } from "./ui/ProfileDetails";
import { Requests } from "./ui/Requests";
import { SignIn } from "./ui/SignIn";
import { SiteFooter } from "./ui/SiteFooter";
import { RecordNew } from "./ui/RecordNew";
import { UnsupportedBrowser } from "./ui/UnsupportedBrowser";

export const APP_VERSION = "0.0.0-api-connected";

interface Props {
  /** Tests pass a result; the app checks the real browser. */
  support?: Support;
}

export function App({ support: given }: Props = {}) {
  const { t } = useLocale();
  const api = useApi();
  const { state, signOut } = useSession();
  const support = useMemo(() => given ?? checkSupport(browserEnv()), [given]);
  const sink = useMemo(() => apiReportSink(api), [api]);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const route = useRoute();
  const area = areaOfRoute(route);
  // The request just opened from the list; the address alone is enough to
  // open it again.
  const [opened, setOpened] = useState<RequestView | null>(null);
  const [report, setReport] = useState<{
    errorCode?: string;
    requestId?: string;
  } | null>(null);

  const signedIn = state.status === "in";
  const names = useProfile(state.status === "in" ? state.user.id : null);

  // Every screen after sign-in uses the wide frame and lays itself out for the
  // width it gets; only the sign-in card stays a narrow column.
  const wide = signedIn;

  // An address that is not a screen, or a screen the person may not use,
  // becomes the home screen. It also swaps a short address such as `/admin` for
  // the screen's own path; `navigate` does nothing when the address is already
  // right. The address is read when the effect runs, not taken from the render:
  // a click may have moved it since, and an old copy would undo that click.
  useEffect(() => {
    if (state.status !== "in") return;
    const now = currentRoute();
    const nowArea = now && areaOfRoute(now);
    const unusable =
      now === null ||
      (nowArea !== null && !areasOf(state.user).includes(nowArea));
    navigate(unusable ? HOME : now, { replace: true });
  }, [state, route]);

  async function signOutNow() {
    navigate(HOME, { replace: true });
    setSignOutFailed(!(await signOut()));
  }

  return (
    <>
      <a href="#content" className="skip-link">
        {t("app.skip")}
      </a>
      <div className={`frame ${wide ? "frame-wide" : ""} space-y-6 p-6`}>
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/logo.svg"
              alt=""
              width="44"
              height="44"
              className="shrink-0"
            />
            <h1 className="text-xl leading-tight font-bold sm:text-2xl">
              {t("app.title")}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <LanguageSwitcher />
            {state.status === "in" && (
              <AccountMenu
                user={state.user}
                profile={names.profile}
                onProfile={() => navigate({ name: "profile-details" })}
                onChoices={() =>
                  navigate({ name: "profile-agreement-choices" })
                }
                onSignOut={signOutNow}
              />
            )}
          </div>
        </header>
        {state.status === "in" && areasOf(state.user).length > 1 && (
          <nav className="nav-tabs" aria-label="Areas">
            {areasOf(state.user).map((name) => (
              <button
                key={name}
                type="button"
                aria-current={area === name ? "page" : undefined}
                className="nav-tab"
                onClick={() => navigate(routeOfArea(name))}
              >
                {t(`nav.${name}`)}
              </button>
            ))}
          </nav>
        )}
        {signOutFailed && (
          <p role="alert" className="notice notice-error">
            {t("signin.out-failed")}
          </p>
        )}
        <main id="content" tabIndex={-1} className="space-y-6">
          {!support.ok ? (
            <UnsupportedBrowser reason={support.reason} />
          ) : state.status === "loading" ? null : state.status === "out" ? (
            <SignIn />
          ) : route.name === "profile-details" ? (
            <ProfileDetails
              key={state.user.id}
              email={state.user.email}
              profile={names.profile}
              loadFailed={names.failed}
              onRetry={() => void names.reload()}
              onSaved={names.saved}
              onBack={() => navigate(HOME)}
            />
          ) : route.name === "profile-agreement-choices" ? (
            <Profile />
          ) : area === "admin" && areasOf(state.user).includes("admin") ? (
            <AdminArea />
          ) : area === "manage" && isCurator(state.user) ? (
            <ManageArea />
          ) : route.name === "review-list" && isCurator(state.user) ? (
            <ReviewArea />
          ) : route.name === "record-new" ? (
            <RecordNew
              key={route.requestId}
              requestId={route.requestId}
              opened={opened}
              onReport={(errorCode, requestId) =>
                setReport({ errorCode, requestId })
              }
            />
          ) : (
            <Requests
              onOpen={(request) => {
                setOpened(request);
                navigate({ name: "record-new", requestId: request.id });
              }}
            />
          )}
        </main>
        <SiteFooter onReport={signedIn ? () => setReport({}) : undefined} />
        {report && (
          <ReportDialog
            sink={sink}
            appVersion={APP_VERSION}
            errorCode={report.errorCode}
            requestId={report.requestId}
            onClose={() => setReport(null)}
          />
        )}
      </div>
    </>
  );
}
