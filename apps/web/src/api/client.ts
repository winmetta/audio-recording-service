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
  body?: string | Blob;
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

/**
 * The SHA-256 of a POST or PUT body, empty included. CloudFront signs requests
 * to the API's function URL and needs the viewer to state the body's hash:
 * https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html
 */
async function bodyHash(body: string | Blob = ""): Promise<string> {
  const bytes =
    typeof body === "string"
      ? new TextEncoder().encode(body)
      : await body.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function headersFor({ method, headers, body }: ApiRequestInit) {
  if (method !== "POST" && method !== "PUT") return headers;
  return { ...headers, "x-amz-content-sha256": await bodyHash(body) };
}

export const fetchApi: ApiClient = {
  async request<T>(path: string, init: ApiRequestInit = {}) {
    try {
      const res = await fetch(apiUrl(path), {
        method: init.method ?? "GET",
        headers: await headersFor(init),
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
