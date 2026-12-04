import { randomBytes } from "node:crypto";
import { dynamoDBAdapter } from "@bjorntech/betterauth-dynamodb";
import { betterAuth } from "better-auth";
import { admin, genericOAuth, magicLink } from "better-auth/plugins";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { createAccessControl } from "better-auth/plugins/access";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export interface SentLink {
  email: string;
  url: string;
  token: string;
}

export interface AuthOptions {
  tableName: string;
  client: DynamoDBDocumentClient;
  /** Captured instead of emailing: the local "email capture". */
  sentLinks: SentLink[];
  sessionExpiresInSeconds?: number;
  /** A local mock OIDC provider standing in for Google. */
  mockOidcUrl?: string;
}

const INVITATION_MODEL = "invitation";
const roles = ["contributor", "curator", "admin"] as const;

// Recording roles carry no admin-plugin permissions: the audio rules (who may
// approve, upload, etc.) belong to the application, not to this plugin.
const ac = createAccessControl(defaultStatements);
const adminPluginRoles = {
  admin: ac.newRole(adminAc.statements),
  curator: ac.newRole({}),
  contributor: ac.newRole({}),
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function createAuth(options: AuthOptions) {
  return betterAuth({
    baseURL: "http://localhost:3000",
    // Random per instance: no secret is committed, and sessions do not outlive the process.
    secret: randomBytes(32).toString("hex"),
    database: dynamoDBAdapter({
      tableName: options.tableName,
      client: options.client,
      ttl: { fields: { session: "expiresAt", verification: "expiresAt" } },
    }),
    // Required with adapter-managed TTL (see the adapter README).
    verification: { disableCleanup: true },
    session: { expiresIn: options.sessionExpiresInSeconds ?? 60 * 60 * 24 * 7 },
    plugins: [
      ...(options.mockOidcUrl
        ? [
            genericOAuth({
              config: [
                {
                  providerId: "mock",
                  clientId: "mock-client",
                  clientSecret: "mock-secret",
                  authorizationUrl: `${options.mockOidcUrl}/authorize`,
                  tokenUrl: `${options.mockOidcUrl}/token`,
                  userInfoUrl: `${options.mockOidcUrl}/userinfo`,
                  scopes: ["email", "profile"],
                },
              ],
            }),
          ]
        : []),
      magicLink({
        expiresIn: 300,
        sendMagicLink: ({ email, url, token }) => {
          options.sentLinks.push({ email, url, token });
        },
      }),
      admin({
        ac,
        roles: adminPluginRoles,
        defaultRole: "contributor",
        adminRoles: ["admin"],
      }),
      {
        id: "invitation-gate",
        schema: {
          [INVITATION_MODEL]: {
            fields: {
              email: { type: "string", required: true },
              role: { type: "string", required: true },
              expiresAt: { type: "date", required: true },
              usedAt: { type: "date", required: false },
            },
          },
        },
        init(ctx) {
          return {
            options: {
              databaseHooks: {
                user: {
                  create: {
                    // Runs for every way of creating a user (magic link,
                    // later Google), so no sign-in path can skip the invitation.
                    before: async (user) => {
                      const email = normalizeEmail(user.email);
                      // An email can have several invitation rows (used, expired,
                      // re-issued): pick one that is still valid.
                      const invites = await ctx.adapter.findMany<{
                        id: string;
                        role: string;
                        expiresAt: Date;
                        usedAt?: Date | null;
                      }>({
                        model: INVITATION_MODEL,
                        where: [{ field: "email", value: email }],
                      });
                      const now = new Date();
                      const invite = invites.find(
                        (i) => !i.usedAt && i.expiresAt > now,
                      );
                      if (!invite) throw new Error("NO_VALID_INVITATION");
                      const used = await ctx.adapter.update({
                        model: INVITATION_MODEL,
                        where: [{ field: "id", value: invite.id }],
                        update: { usedAt: new Date() },
                      });
                      if (!used) throw new Error("NO_VALID_INVITATION");
                      return { data: { ...user, email, role: invite.role } };
                    },
                  },
                },
              },
            },
          };
        },
      },
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export { roles };
