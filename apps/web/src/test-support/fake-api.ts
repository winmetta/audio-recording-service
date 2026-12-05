import type { ApiClient, ApiRequestInit, ApiResult } from "../api/client";

type Reply = { status?: number; data?: unknown };
type Route = Reply | ((init: ApiRequestInit) => Reply);

export interface Call {
  method: string;
  path: string;
  init: ApiRequestInit;
}

/** An in-memory ApiClient: routes are "METHOD /path"; anything else is a 404. */
export function fakeApi(routes: Record<string, Route>) {
  const calls: Call[] = [];
  const client: ApiClient = {
    async request<T>(path: string, init: ApiRequestInit = {}) {
      const method = init.method ?? "GET";
      calls.push({ method, path, init });
      const route = routes[`${method} ${path}`];
      const reply: Reply = route
        ? typeof route === "function"
          ? route(init)
          : route
        : { status: 404, data: { error: "not-found" } };
      const status = reply.status ?? 200;
      const result: ApiResult<T> = {
        ok: status >= 200 && status < 300,
        status,
        data: (reply.data ?? null) as T | null,
      };
      return result;
    },
  };
  return { client, calls, routes };
}

export const sampleRequest = {
  id: "r1",
  target: {
    id: "t1",
    spokenLanguage: "pi",
    writtenForms: [
      { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
    ],
    context: "x",
  },
  instructions: { version: 1, text: "Say it once, calmly." },
  desiredSpeakers: 2,
  claimCount: 0,
  mine: false,
  open: true,
};
