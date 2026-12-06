import { useMemo, useState } from "react";
import { useApi } from "./api/client";
import { useSession } from "./api/session";
import { areasOf, isCurator, type Area, type RequestView } from "./api/types";
import { useLocale } from "./i18n/LocaleProvider";
import { apiReportSink } from "./report/api-sink";
import { browserEnv, checkSupport, type Support } from "./recorder/support";
import { AdminArea } from "./admin/AdminArea";
import { ManageArea } from "./manage/ManageArea";
import { ReviewArea } from "./review/ReviewArea";
import { AccountMenu } from "./ui/AccountMenu";
import { LanguageSwitcher } from "./ui/LanguageSwitcher";
import { ReportDialog } from "./ui/ReportDialog";
import { Requests } from "./ui/Requests";
import { SignIn } from "./ui/SignIn";
import { SiteFooter } from "./ui/SiteFooter";
import { TakeFlow } from "./ui/TakeFlow";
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
  const [area, setArea] = useState<Area>("record");
  const [taking, setTaking] = useState<RequestView | null>(null);
  const [report, setReport] = useState<{
    errorCode?: string;
    requestId?: string;
  } | null>(null);

  const signedIn = state.status === "in";

  // Lists and curator areas use the wide frame; the recorder and the agreement
  // keep a reading-width column.
  const wide = signedIn && !(area === "record" && taking);

  async function signOutNow() {
    setTaking(null);
    setArea("record");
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
              <AccountMenu user={state.user} onSignOut={signOutNow} />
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
                onClick={() => {
                  setTaking(null);
                  setArea(name);
                }}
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
          ) : area === "admin" && areasOf(state.user).includes("admin") ? (
            <AdminArea />
          ) : area === "manage" && isCurator(state.user) ? (
            <ManageArea />
          ) : area === "review" && isCurator(state.user) ? (
            <ReviewArea />
          ) : taking ? (
            <TakeFlow
              request={taking}
              onDone={() => setTaking(null)}
              onReport={(errorCode, requestId) =>
                setReport({ errorCode, requestId })
              }
            />
          ) : (
            <Requests onOpen={setTaking} />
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
