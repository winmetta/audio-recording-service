/**
 * A "Report a problem or suggestion" message for the admin (proposal §6). It
 * carries no audio and no account details; the server attaches the signed-in
 * contributor when it stores the report.
 */
export type ReportKind = "problem" | "suggestion";

export interface ReportInput {
  kind: ReportKind;
  /** What happened, in the contributor's words. */
  message: string;
  /** Machine-readable cause when the app knows it, e.g. "denied". */
  errorCode?: string;
  /** The request or target being recorded, when there is one. */
  requestId?: string;
}

export interface Report extends ReportInput {
  appVersion: string;
  /** Coarse browser label such as "Chrome 130", not the full user-agent. */
  browser: string;
  sentAt: string;
}

export const MAX_MESSAGE_LENGTH = 2000;

/** Chrome, Edge and similar report their major version in the UA string. */
export function coarseBrowser(userAgent: string): string {
  const edge = /Edg\/(\d+)/.exec(userAgent);
  if (edge) return `Edge ${edge[1]}`;
  const chrome = /Chrome\/(\d+)/.exec(userAgent);
  if (chrome) return `Chrome ${chrome[1]}`;
  const firefox = /Firefox\/(\d+)/.exec(userAgent);
  if (firefox) return `Firefox ${firefox[1]}`;
  if (/Safari\//.test(userAgent)) return "Safari";
  return "Unknown";
}

export function buildReport(
  input: ReportInput,
  env: { appVersion: string; userAgent: string; now?: Date },
): Report {
  return {
    ...input,
    message: input.message.trim().slice(0, MAX_MESSAGE_LENGTH),
    appVersion: env.appVersion,
    browser: coarseBrowser(env.userAgent),
    sentAt: (env.now ?? new Date()).toISOString(),
  };
}

/** Where a finished report goes. The API-backed sink comes with the server. */
export interface ReportSink {
  send(report: Report): Promise<void>;
}
