import { useCallback, useEffect, useState } from "react";
import { useApi } from "../api/client";

interface StoredEmail {
  id: string;
  to: string;
  subject: string;
  text: string;
  sentAt: string;
  links: string[];
}

/**
 * Development only: the email the local API "sent", laid out like a mail
 * client: the list on the left, the open message on the right. A developer
 * reads it and clicks the sign-in link. Not part of the product and not in
 * production builds (see main.tsx), so its text is plain English and not
 * translated.
 */
export function Inbox() {
  const api = useApi();
  const [emails, setEmails] = useState<StoredEmail[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    const res = await api.request<StoredEmail[]>("/dev/inbox");
    if (res.ok && res.data) {
      setEmails(res.data);
      setFailed(false);
    } else {
      setFailed(true);
    }
  }, [api]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [load]);

  // The newest message is open until another is chosen, and a message that was
  // deleted falls back to the newest.
  const open = emails?.find((e) => e.id === chosen) ?? emails?.[0] ?? null;

  useEffect(() => {
    if (open && !read.has(open.id)) setRead(new Set(read).add(open.id));
  }, [open, read]);

  async function clear() {
    await api.request("/dev/inbox", { method: "DELETE" });
    setChosen(null);
    await load();
  }

  return (
    <div className="flex h-screen flex-col" data-testid="inbox">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b bg-sand px-4 py-2 text-sm">
        <h1 className="text-lg font-bold">Dev inbox</h1>
        <span>
          Development only: email the local API would have sent. Refreshes every
          few seconds.
        </span>
        <span className="ml-auto flex gap-4">
          <a className="text-action" href="/">
            Back to the app
          </a>
          <button
            type="button"
            className="text-action"
            onClick={() => void load()}
          >
            Refresh
          </button>
          <button
            type="button"
            className="text-action"
            onClick={() => void clear()}
          >
            Clear inbox
          </button>
        </span>
      </header>
      {failed && (
        <p role="alert" className="p-4">
          The inbox could not be loaded. Is the API running with sign-in (`just
          dev-api-auth`)?
        </p>
      )}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(8rem,35%)_1fr] md:grid-cols-[22rem_1fr] md:grid-rows-1">
        <MessageList
          emails={emails}
          openId={open?.id}
          read={read}
          onChoose={setChosen}
        />
        <MessageView email={open} />
      </div>
    </div>
  );
}

function MessageList({
  emails,
  openId,
  read,
  onChoose,
}: {
  emails: StoredEmail[] | null;
  openId: string | undefined;
  read: ReadonlySet<string>;
  onChoose: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Messages"
      data-testid="inbox-list"
      className="overflow-y-auto border-b md:border-r md:border-b-0"
    >
      {emails?.length === 0 && <p className="p-4 text-muted">No email yet.</p>}
      <ul>
        {emails?.map((email) => {
          const unread = !read.has(email.id) && email.id !== openId;
          const selected = email.id === openId;
          return (
            <li key={email.id}>
              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => onChoose(email.id)}
                className={`block w-full border-b px-4 py-3 text-left ${
                  selected ? "bg-sky" : "hover:bg-sand"
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate ${unread ? "font-bold" : ""}`}>
                    {unread && (
                      <span aria-label="unread" className="mr-1 text-action">
                        ●
                      </span>
                    )}
                    {email.to}
                  </span>
                  <time
                    dateTime={email.sentAt}
                    className="shrink-0 text-xs text-muted"
                  >
                    {shortTime(email.sentAt)}
                  </time>
                </span>
                <span
                  className={`block truncate text-sm ${unread ? "font-semibold" : ""}`}
                >
                  {email.subject}
                </span>
                <span className="block truncate text-xs text-muted">
                  {preview(email)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function MessageView({ email }: { email: StoredEmail | null }) {
  return (
    <section
      aria-label="Message"
      data-testid="inbox-message"
      className="overflow-y-auto p-6"
    >
      {email ? (
        <article className="space-y-4">
          <h2 className="text-xl font-bold">{email.subject}</h2>
          <dl className="grid grid-cols-[4rem_1fr] gap-x-3 text-sm">
            <dt className="text-muted">To</dt>
            <dd>{email.to}</dd>
            <dt className="text-muted">Sent</dt>
            <dd>{new Date(email.sentAt).toLocaleString()}</dd>
          </dl>
          <pre className="whitespace-pre-wrap break-all rounded bg-sky p-4 font-sans text-sm">
            {renderBody(email)}
          </pre>
        </article>
      ) : (
        <p className="text-muted">Select a message to read it.</p>
      )}
    </section>
  );
}

function shortTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** The first line of the body that is not a greeting or a web address. */
function preview(email: StoredEmail): string {
  const line = email.text
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^hello,?$/i.test(l) && !/^https?:\/\//.test(l));
  return line ?? "";
}

/** The plain-text body with each web address turned into a clickable link. */
function renderBody(email: StoredEmail) {
  const parts: (string | { href: string })[] = [];
  let rest = email.text;
  for (const link of email.links) {
    const at = rest.indexOf(link);
    if (at < 0) continue;
    parts.push(rest.slice(0, at), { href: link });
    rest = rest.slice(at + link.length);
  }
  parts.push(rest);
  return parts.map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <a key={index} href={part.href} className="underline">
        {part.href}
      </a>
    ),
  );
}
