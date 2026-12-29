import { isIP } from "node:net";
import type { BetterAuthOptions } from "better-auth";
import { createApp } from "./app.js";
import { betterAuthPort, createAuth } from "./auth.js";
import { normalizeEmail, type Role } from "./domain.js";
import type { Mailer } from "./mailer.js";
import type { BlobStore, Store } from "./ports.js";
import { inviteFirst } from "./seed.js";

export interface ProductionConfig {
  /** The web app's https origin; the API is served under its `/api` path. */
  publicOrigin: string;
  /** Signs sessions and sign-in links: at least 32 characters. */
  secret: string;
  /** May sign in without an invitation from an admin, to be the first admin. */
  bootstrapAdminEmail?: string;
}

export interface ProductionServices {
  store: Store;
  blobs: BlobStore;
  authDatabase: BetterAuthOptions["database"];
  /** Set for DynamoDB, which removes expired sign-in links itself. */
  expiresByTtl: boolean;
  mailer: Mailer;
}

/**
 * How long after its invitation is used a first admin with no account may try
 * again: longer than any request that could still be creating the account.
 */
const RETRY_AFTER_MS = 5 * 60 * 1000;

/**
 * The API as real users reach it: sign-in by invitation only. There is no
 * header auth, open sign-in, dev inbox, sample data or draft agreement here.
 */
export async function createProductionApp(
  config: ProductionConfig,
  services: ProductionServices,
): Promise<(request: Request) => Promise<Response>> {
  checkConfig(config);
  const { store, blobs, mailer } = services;
  const admins = new Map<string, Role>();
  if (config.bootstrapAdminEmail)
    admins.set(normalizeEmail(config.bootstrapAdminEmail), "admin");
  // Withdraws the unused invitation of an address no longer configured.
  await store.reconcileBootstrapInvitations(admins, new Date().toISOString());
  const auth = createAuth({
    store,
    database: services.authDatabase,
    expiresByTtl: services.expiresByTtl,
    secret: config.secret,
    baseURL: config.publicOrigin,
    trustedOrigins: [config.publicOrigin],
    mailer,
    async refreshBootstrapInvite(email, now) {
      const role = admins.get(email);
      if (!role) return false;
      // Only asked for an address with no account, so an invitation used a
      // while ago belongs to a sign-in that failed part way.
      const stale = new Date(now.getTime() - RETRY_AFTER_MS);
      await inviteFirst(store, email, role, now, stale);
      return true;
    },
  });
  const app = createApp({
    store,
    blobs,
    auth: betterAuthPort(auth),
    authHandler: auth.handler,
    trustedOrigins: [config.publicOrigin],
  });
  return async (request) => app.fetch(fromCloudFront(request));
}

function checkConfig({ publicOrigin, secret }: ProductionConfig): void {
  const url = URL.parse(publicOrigin);
  if (url?.protocol !== "https:" || url.origin !== publicOrigin)
    throw new Error("The public origin must be https://host, with no path");
  if (secret.length < 32)
    throw new Error("The auth secret must be at least 32 characters");
}

/**
 * Adapts a request forwarded by CloudFront. Paths arrive under `/api`, which
 * only Better Auth's own routes keep. The client address, used for rate limits,
 * comes from the header CloudFront sets: a client can write `X-Forwarded-For`
 * itself. That holds only while nothing but CloudFront can reach the function.
 */
export function fromCloudFront(request: Request): Request {
  const url = new URL(request.url);
  if (
    url.pathname.startsWith("/api/") &&
    !url.pathname.startsWith("/api/auth/")
  )
    url.pathname = url.pathname.slice("/api".length);
  const forwarded = new Request(url, request);
  const address = viewerIp(request.headers.get("cloudfront-viewer-address"));
  if (address) forwarded.headers.set("x-forwarded-for", address);
  else forwarded.headers.delete("x-forwarded-for");
  return forwarded;
}

/** The address from `ip:port`; an IPv6 address arrives without brackets. */
function viewerIp(value: string | null): string | null {
  const ip = /^(.+):\d+$/.exec(value ?? "")?.[1] ?? "";
  return isIP(ip) ? ip : null;
}
