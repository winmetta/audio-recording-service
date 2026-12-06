import { useEffect, useId, useRef, useState } from "react";
import { useApi } from "../api/client";
import type { SessionUser } from "../api/types";

type Who = "unknown" | "out" | SessionUser;

/** Addresses the local API signs in, for the quick-fill list. */
export const EXAMPLE_EMAILS = [
  { email: "curator@example.test", role: "curator" },
  { email: "admin@example.test", role: "admin" },
  { email: "contributor@example.test", role: "contributor" },
] as const;

/**
 * Types an address into the sign-in field the way a person would, so the form
 * (a controlled React input) sees it. Returns false when no such field is on
 * the page.
 */
function fillSignInEmail(email: string): boolean {
  const input = document.querySelector<HTMLInputElement>('input[type="email"]');
  if (!input) return false;
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  set?.call(input, email);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  return true;
}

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
  const [picking, setPicking] = useState(false);
  const [missing, setMissing] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!picking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setPicking(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [picking]);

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
      ref={root}
      className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 flex w-max max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full border-2 border-dashed border-ink bg-sand px-4 py-2 text-sm shadow-lg"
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
        {typeof who !== "object" && (
          <button
            type="button"
            className="font-semibold underline decoration-dotted underline-offset-4 hover:text-brand-strong"
            aria-expanded={picking}
            aria-controls={listId}
            onClick={() => {
              setMissing(false);
              setPicking(!picking);
            }}
          >
            {who === "unknown" ? "Session unknown" : "Signed out"}
          </button>
        )}
        {typeof who === "object" && (
          <span>
            Signed in as <strong>{who.email}</strong>
            {who.role ? ` (${who.role})` : ""}
          </span>
        )}
      </span>
      {picking && typeof who !== "object" && (
        <div
          id={listId}
          role="group"
          aria-label="Example sign-in emails"
          className="absolute bottom-full left-0 mb-2 w-72 max-w-[calc(100vw-2rem)] space-y-1 rounded-2xl border-2 border-dashed border-ink bg-sand p-3 shadow-lg"
        >
          <p className="text-xs text-muted">Fill the sign-in email with:</p>
          {EXAMPLE_EMAILS.map(({ email, role }) => (
            <button
              key={email}
              type="button"
              className="block w-full rounded-lg px-2 py-1 text-start hover:bg-sky"
              onClick={() => {
                if (fillSignInEmail(email)) setPicking(false);
                else setMissing(true);
              }}
            >
              <strong>{email}</strong>{" "}
              <span className="text-muted">({role})</span>
            </button>
          ))}
          {missing && (
            <p role="status" className="text-xs">
              Open the sign-in form first.
            </p>
          )}
        </div>
      )}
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
