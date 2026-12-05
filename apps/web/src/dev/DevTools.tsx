import { useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { SessionUser } from "../api/types";

type Who = "unknown" | "out" | SessionUser;

/**
 * Development only: a floating strip on every page with who is signed in and a
 * shortcut to the dev inbox, so a developer can see their session at a glance
 * and get from the sign-in page to the email in one click. It also shows how
 * many emails the local API has "sent". Not part of the product and not in
 * production builds (see main.tsx), so its text is plain English and not
 * translated.
 */
export function DevTools() {
  const api = useApi();
  const [count, setCount] = useState(0);
  const [who, setWho] = useState<Who>("unknown");

  useEffect(() => {
    let stopped = false;
    async function poll() {
      const [inbox, session] = await Promise.all([
        api.request<unknown[]>("/dev/inbox"),
        api.request<{ user?: SessionUser } | null>("/auth/get-session"),
      ]);
      if (stopped) return;
      setCount(inbox.ok && inbox.data ? inbox.data.length : 0);
      if (session.ok) setWho(session.data?.user ?? "out");
      else setWho("unknown");
    }
    void poll();
    const timer = setInterval(() => void poll(), 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [api]);

  return (
    <div
      data-testid="dev-tools"
      className="fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-full border-2 border-dashed border-ink bg-sand px-4 py-2 text-sm shadow-lg"
    >
      <span
        data-testid="dev-session"
        className="flex items-center gap-2"
        title={typeof who === "object" ? `User id: ${who.id}` : undefined}
      >
        <span
          aria-hidden="true"
          className={typeof who === "object" ? "text-green-700" : "text-muted"}
        >
          ●
        </span>
        {who === "unknown" && (
          <span className="text-muted">Session unknown</span>
        )}
        {who === "out" && <span>Signed out</span>}
        {typeof who === "object" && (
          <span>
            Signed in as <strong>{who.email}</strong>
            {who.role ? ` (${who.role})` : ""}
          </span>
        )}
      </span>
      <a
        href="/inbox"
        className="flex items-center gap-2 rounded-full border border-ink px-3 py-1 font-semibold hover:bg-sky"
      >
        <span aria-hidden="true">✉</span>
        <span>Dev inbox</span>
        {count > 0 && (
          <span
            aria-label={`${count} ${count === 1 ? "email" : "emails"}`}
            className="rounded-full bg-ink px-2 text-xs text-paper"
          >
            {count}
          </span>
        )}
      </a>
    </div>
  );
}
