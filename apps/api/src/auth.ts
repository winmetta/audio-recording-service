import { betterAuth, type BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { admin, magicLink } from "better-auth/plugins";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { createAccessControl } from "better-auth/plugins/access";
import { normalizeEmail, roles, type Principal, type Role } from "./domain.js";
import type { AuthPort, Store } from "./ports.js";

export interface AuthConfig {
  store: Store;
  /** A Better Auth database adapter: memory for local runs, DynamoDB later. */
  database: BetterAuthOptions["database"];
  secret: string;
  /** Public URL of this API; https turns on secure cookies. */
  baseURL: string;
  /** The web app's origin(s): checked on every sign-in request. */
  trustedOrigins: string[];
  /** Delivers the one-time sign-in link. Local runs print it; email comes later. */
  sendSignInLink: (email: string, url: string) => void | Promise<void>;
  now?: () => Date;
}

// The admin plugin only needs to know the roles exist. Who may approve, upload
// and so on is decided by the application on every request (src/http.ts).
const ac = createAccessControl(defaultStatements);
const pluginRoles = {
  admin: ac.newRole(adminAc.statements),
  curator: ac.newRole({}),
  contributor: ac.newRole({}),
};

/** A throwaway in-memory Better Auth database: sessions end when the process does. */
export function memoryAuthDatabase(): BetterAuthOptions["database"] {
  return memoryAdapter({
    user: [],
    session: [],
    account: [],
    verification: [],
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
    session: { expiresIn: 60 * 60 * 24 * 7 },
    advanced: { useSecureCookies: secure },
    // Limits are per client IP, from the X-Forwarded-For header, so they need a
    // trusted proxy in front (API Gateway or CloudFront) to be meaningful.
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/magic-link": { window: 300, max: 5 },
        "/magic-link/verify": { window: 60, max: 10 },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 300,
        // One valid link per email at a time is not enforced by the plugin;
        // the link itself is single-use and short-lived.
        sendMagicLink: async ({ email, url }) => {
          const address = normalizeEmail(email);
          // Only people who can actually sign in get an email: an existing
          // account or a valid invitation. Anyone else gets the same answer
          // from the endpoint but no mail, so the form cannot be used to spam.
          const ctx = await auth.$context;
          const user = await ctx.internalAdapter.findUserByEmail(address);
          const known =
            user !== null ||
            (await config.store.hasValidInvitation(
              address,
              now().toISOString(),
            ));
          if (known) await config.sendSignInLink(address, url);
        },
      }),
      admin({
        ac,
        roles: pluginRoles,
        defaultRole: "contributor",
        adminRoles: ["admin"],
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
