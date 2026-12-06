import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";

export interface ApiResult<T> {
  ok: boolean;
  /** 0 when the request never got an answer (offline, server down). */
  status: number;
  data: T | null;
}

export interface ApiRequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit;
}

/**
 * The only way the app talks to the server, so tests can swap it. Paths start
 * with the API's own route (`/requests`); Better Auth's are under `/auth`.
 * Everything goes to `/api` on the page's own origin: the dev server and the
 * production edge forward it, so the session cookie never crosses sites.
 */
export interface ApiClient {
  request<T = unknown>(
    path: string,
    init?: ApiRequestInit,
  ): Promise<ApiResult<T>>;
}

/** The browser address of an API route, for an element that loads it itself (an audio player). */
export const apiUrl = (path: string) => `/api${path}`;

export const fetchApi: ApiClient = {
  async request<T>(path: string, init: ApiRequestInit = {}) {
    try {
      const res = await fetch(apiUrl(path), {
        method: init.method ?? "GET",
        headers: init.headers,
        body: init.body,
        credentials: "same-origin",
      });
      const text = await res.text();
      let data: T | null = null;
      try {
        data = text ? (JSON.parse(text) as T) : null;
      } catch {
        data = null;
      }
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    }
  },
};

export function jsonInit(method: string, body: unknown): ApiRequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

const ApiContext = createContext<ApiClient>(fetchApi);

export function ApiProvider({
  client,
  children,
}: {
  client: ApiClient;
  children: ReactNode;
}) {
  return createElement(ApiContext.Provider, { value: client }, children);
}

export function useApi(): ApiClient {
  return useContext(ApiContext);
}
