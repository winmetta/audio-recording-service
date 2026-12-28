import { createHash } from "node:crypto";
import type { Page, Route } from "@playwright/test";

export interface Captured {
  takes: { headers: Record<string, string>; body: Buffer }[];
  reports: Record<string, unknown>[];
  magicLinks: Record<string, unknown>[];
  accepted: Record<string, unknown>[];
  targets: Record<string, unknown>[];
  requests: Record<string, unknown>[];
}

interface Options {
  signedIn?: boolean;
  /** The signed-in user's role; contributor when omitted. */
  role?: string;
  /** The request already claimed by this user. */
  claimed?: boolean;
  agreementAccepted?: boolean;
  /** Status the take upload answers with. */
  takeStatus?: number;
  /** The signed-in user's own takes, as GET /takes/mine answers. */
  myTakes?: unknown[];
  /** What the dev inbox holds. */
  emails?: unknown[];
}

const target = {
  id: "t1",
  spokenLanguage: "pi",
  writtenForms: [
    { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
  ],
  context: "synthetic sample",
};

/**
 * Stands in for the API at the network level, so the real browser code (fetch,
 * MediaRecorder, the request bodies) runs without a server. It checks nothing
 * about the API itself: the API's own tests do that.
 */
export async function stubApi(page: Page, options: Options = {}) {
  const state = { ...options };
  const captured: Captured = {
    takes: [],
    reports: [],
    magicLinks: [],
    accepted: [],
    targets: [],
    requests: [],
  };
  const json = (route: Route, data: unknown, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  const view = (mine: boolean) => ({
    id: "r1",
    target,
    instructions: { version: 1, text: "Say it once, calmly." },
    desiredSpeakers: 2,
    claimCount: mine ? 1 : 0,
    mine,
    open: true,
  });

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    const call = `${request.method()} ${pathname}${search}`;
    // As CloudFront will: refuse a POST or PUT that misstates its body's hash.
    if (request.method() === "POST" || request.method() === "PUT") {
      const sent = createHash("sha256")
        .update(request.postDataBuffer() ?? "")
        .digest("hex");
      if (request.headers()["x-amz-content-sha256"] !== sent)
        return json(route, { error: "body-hash", call }, 403);
    }
    switch (call) {
      case "GET /api/dev/inbox":
        return json(route, state.emails ?? []);
      case "GET /api/auth/get-session":
        return json(
          route,
          state.signedIn
            ? {
                user: {
                  id: "u1",
                  email: "alice@example.test",
                  role: state.role ?? "contributor",
                },
              }
            : null,
        );
      case "POST /api/auth/sign-in/magic-link":
        captured.magicLinks.push(request.postDataJSON());
        return json(route, { status: true });
      case "POST /api/auth/sign-out":
        state.signedIn = false;
        return json(route, { success: true });
      case "GET /api/targets":
        return json(route, captured.targets);
      case "POST /api/targets": {
        const target = {
          id: `t${captured.targets.length + 1}`,
          ...request.postDataJSON(),
        };
        captured.targets.push(target);
        return json(route, target, 201);
      }
      case "GET /api/requests?view=all":
        return json(route, captured.requests);
      case "POST /api/requests": {
        const input = request.postDataJSON();
        const target = captured.targets.find((t) => t.id === input.targetId);
        captured.requests.push({
          id: `r${captured.requests.length + 1}`,
          target,
          instructions: { version: 1, text: input.instructions },
          instructionHistory: [
            { version: 1, text: input.instructions, createdAt: "now" },
          ],
          desiredSpeakers: input.desiredSpeakers,
          claimCount: 0,
          claims: [],
          assignees: [],
          mine: false,
          open: input.open,
        });
        return json(route, captured.requests.at(-1), 201);
      }
      case "GET /api/takes/mine":
        return json(route, state.myTakes ?? []);
      case "GET /api/requests?view=mine":
        return json(route, state.claimed ? [view(true)] : []);
      case "GET /api/requests?view=available":
        return json(route, state.claimed ? [] : [view(false)]);
      case "POST /api/requests/r1/claim":
        state.claimed = true;
        return json(route, { status: "claimed" }, 201);
      case "GET /api/agreement":
        return json(route, {
          agreement: {
            version: "v1",
            texts: {
              en: "You give Win Metta a licence to use your recordings.",
              my: "မြန်မာ",
            },
          },
          accepted: Boolean(state.agreementAccepted),
        });
      case "POST /api/agreement/accept":
        captured.accepted.push(request.postDataJSON());
        state.agreementAccepted = true;
        return json(route, { accepted: true }, 201);
      case "POST /api/requests/r1/takes": {
        captured.takes.push({
          headers: request.headers(),
          body: request.postDataBuffer() ?? Buffer.alloc(0),
        });
        const status = state.takeStatus ?? 201;
        if (status === 403) {
          // The agreement changed: the take is refused until it is accepted again.
          state.agreementAccepted = false;
          return json(route, { error: "agreement-not-accepted" }, 403);
        }
        return json(
          route,
          status >= 400 ? { error: "boom" } : { id: "take1" },
          status,
        );
      }
      case "POST /api/reports":
        captured.reports.push(request.postDataJSON());
        return json(route, { id: "rep1" }, 201);
      default:
        return json(route, { error: "not-stubbed", call }, 404);
    }
  });
  return captured;
}
