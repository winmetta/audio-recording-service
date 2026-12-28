import { dynamoDBAdapter } from "@bjorntech/betterauth-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { magicLink } from "better-auth/plugins";
import { normalizeEmail, roles, type Principal, type Role } from "./domain.js";
import { buildSignInEmail, type Mailer } from "./mailer.js";
import type { AuthPort, Store } from "./ports.js";

export interface AuthConfig {
  store: Store;
  /** A Better Auth database adapter: SQLite, DynamoDB, or memory for tests. */
  database: BetterAuthOptions["database"];
  /** Set for DynamoDB, which removes expired sign-in links itself. */
  expiresByTtl?: boolean;
  secret: string;
  /** Public URL of this API; https turns on secure cookies. */
  baseURL: string;
  /** The web app's origin(s): checked on every sign-in request. */
  trustedOrigins: string[];
  /** Delivers the sign-in email. Local runs use the dev inbox. */
  mailer: Mailer;
  /**
   * Local development only: any address that asks for a link is invited as a
   * contributor on the spot, so a developer can sign in with any email. Never
   * set it for a real deployment: it turns the invitation rule off.
   */
  openSignIn?: boolean;
  /** Refreshes a configured local bootstrap invite and reserves that address. */
  refreshBootstrapInvite?: (email: string, now: Date) => Promise<boolean>;
  now?: () => Date;
}

/** A throwaway in-memory Better Auth database: sessions end when the process does. */
export function memoryAuthDatabase(): BetterAuthOptions["database"] {
  return memoryAdapter({
    user: [],
    session: [],
    account: [],
    verification: [],
  });
}

/**
 * Better Auth's records in their own DynamoDB table (`pk`, `sk`, TTL on `ttl`).
 * No scans: sessions and sign-in links expire through TTL.
 */
export function dynamoAuthDatabase(
  client: DynamoDBDocumentClient,
  tableName: string,
): BetterAuthOptions["database"] {
  return dynamoDBAdapter({
    tableName,
    client,
    ttl: { fields: { session: "expiresAt", verification: "expiresAt" } },
  });
}

export function createAuth(config: AuthConfig) {
  const now = config.now ?? (() => new Date());
  const secure = config.baseURL.startsWith("https://");

  const auth = betterAuth({
    baseURL: config.baseURL,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: config.database,
    ...(config.expiresByTtl ? { verification: { disableCleanup: true } } : {}),
    session: { expiresIn: 60 * 60 * 24 * 7 },
    advanced: { useSecureCookies: secure },
    // Limits are per client IP, from the X-Forwarded-For header, so they need a
    // trusted proxy in front (API Gateway or CloudFront) to be meaningful.
    rateLimit: {
      enabled: true,
      window: 60,
      max: config.openSignIn ? 1000 : 100,
      customRules: {
        // Local runs share one counter (no proxy sets a client address), so the
        // open-sign-in mode relaxes every limit: it would otherwise lock a
        // developer out after five requests for a link or ten link checks.
        "/sign-in/magic-link": {
          window: 300,
          max: config.openSignIn ? 1000 : 5,
        },
        "/magic-link/verify": {
          window: 60,
          max: config.openSignIn ? 1000 : 10,
        },
      },
    },
    user: {
      // The role is stored on the user but only the invitation hook below can
      // set it: `input: false` keeps clients from sending or changing it. The
      // admin plugin is deliberately not used, because its endpoints (set-role,
      // impersonate-user) would let an admin skip the app's role rules.
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "contributor",
          input: false,
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 300,
        // One valid link per email at a time is not enforced by the plugin;
        // the link itself is single-use and short-lived.
        sendMagicLink: async ({ email, url }) => {
          const address = normalizeEmail(email);
          const ctx = await auth.$context;
          const user = await ctx.internalAdapter.findUserByEmail(address);
          await deliverMagicLink(config, address, url, now(), user !== null);
        },
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          // Runs for every way an account can be created, so no sign-in path
          // skips the invitation. The consume is one atomic Store step.
          before: async (user) => {
            const email = normalizeEmail(user.email);
            const invitation = await config.store.consumeInvitation(
              email,
              now().toISOString(),
            );
            if (!invitation) throw new Error("NO_VALID_INVITATION");
            return { data: { ...user, email, role: invitation.role } };
          },
        },
      },
    },
  });
  return auth;
}

/** Send links only to accounts or invitees, except for local open sign-in. */
async function deliverMagicLink(
  config: AuthConfig,
  address: string,
  url: string,
  at: Date,
  hasAccount: boolean,
) {
  if (!hasAccount) {
    const reserved = await config.refreshBootstrapInvite?.(address, at);
    const invited = await config.store.hasValidInvitation(
      address,
      at.toISOString(),
    );
    if (!invited) {
      if (!config.openSignIn || reserved) return;
      await config.store.putInvitation({
        id: crypto.randomUUID(),
        email: address,
        role: "contributor",
        createdBy: "dev-open-sign-in",
        createdAt: at.toISOString(),
        expiresAt: new Date(at.getTime() + 60 * 60 * 1000).toISOString(),
      });
    }
  }
  await config.mailer.send(buildSignInEmail(address, url));
}

export type Auth = ReturnType<typeof createAuth>;

/** Reads the Better Auth session from the cookie; roles come from the stored user. */
export function betterAuthPort(auth: Auth): AuthPort {
  return {
    async authenticate(headers) {
      const session = await auth.api.getSession({ headers });
      if (!session) return null;
      const user = session.user as { id: string; role?: string | null };
      const granted = (user.role ?? "")
        .split(",")
        .map((r) => r.trim())
        .filter((r): r is Role => (roles as readonly string[]).includes(r));
      const principal: Principal = { userId: user.id, roles: granted };
      return principal;
    },
  };
}
