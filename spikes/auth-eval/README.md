# auth-eval: Better Auth + DynamoDB adapter spike

Stage 2 of [docs/proposal.md](../../docs/proposal.md): a local-only evaluation of
Better Auth with the BjornTech DynamoDB adapter, against DynamoDB Local. It uses
synthetic accounts only, a captured "email" and a mock OAuth provider. Nothing
here touches AWS, Google or a real mailbox. It is a spike, not the application.

Versions (looked up 2026-12-04): `better-auth` 1.7.29,
`@bjorntech/betterauth-dynamodb` 1.3.0, DynamoDB Local image
`amazon/dynamodb-local:3.3.2`, Node 26 (Active LTS), TypeScript 7.0.2, Vitest
5.1.2.

## Run

Docker (Colima) must be running.

```bash
cd spikes/auth-eval
npm ci
npm run db:start
npm test
npm run db:stop
```

Each test file creates its own table, so runs do not interfere.

## What the tests check

| Proposal §11 item | Result |
| --- | --- |
| Invitation enforcement | Pass. A `databaseHooks.user.create.before` hook requires an unused, unexpired invitation for the email and sets the role from it, so no sign-in path can create a user without one. It picks a valid row when an email has several (used, expired or re-issued). |
| Google/email linking | Pass against a mock provider: an invited provider identity creates a user; the same email links to the existing email-link user (one user, one account); an unverified provider email neither links nor signs in. |
| One-time magic-link race | Pass. Eight concurrent verifications of one token produce exactly one session. A used token cannot be reused. |
| Session expiry | Pass (2 second expiry). |
| Disabling an account | Pass. Banning ends the session on the next request and blocks new sign-in; unbanning restores it. |
| Immediate role change | Pass. The next request sees the new role. `admin,curator` works. A non-existent role is rejected. |

## Findings to carry into the design

1. **Admin user list returns an empty list, not an error.** `listUsers` is a
   scan-shaped query. With the adapter's safe default (no hidden scans) it
   returned `{ users: [], total: 0 }` while users existed. The admin screens need
   their own access pattern, or a bounded scan on a table known to stay small.
2. **Invitation use is not atomic with user creation.** The hook marks the
   invitation used before the user row is written. If user creation then fails,
   the invitation is spent. The update is also not conditional on "unused", so
   the one-user-per-email lock is what stops a concurrent second sign-up. The
   real design should consume the invitation conditionally and recover a
   spent-but-unused one.
3. **The mock is not Google.** It is a plain OAuth provider (no ID token), which
   is why `openid` is not requested. Real Google sign-in uses Better Auth's built-in
   Google provider and ID-token handling, so linking and `email_verified`
   behaviour must be re-tested against it once a Google client exists.
4. **Verification rows need `verification.disableCleanup: true`.** The adapter
   rejects Better Auth's range-only cleanup delete; rows expire through DynamoDB
   TTL (adapter README).
5. **Rate limiting is not covered.** Better Auth's database rate limiter has a
   similar scan problem (adapter README). Use API Gateway or a WAF limit.

## Not yet checked

- Real AWS behaviour (IAM, TTL deletion timing, throttling): needs an isolated
  test environment and explicit approval for cloud writes.
- Cookie and CSRF behaviour behind the final CDN and API Gateway routing.
- The last-active-admin protection (an application rule, not a library feature).
- The adapter's cost and item-size profile under realistic load.
