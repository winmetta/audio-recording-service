# apps/api: recording service API

The local recording API is a Hono HTTP API for targets, requests, claiming,
agreement acceptance, take upload and reports. By default, application records
and Better Auth data are stored in SQLite and original recordings on private
local disk. Application records and recording files use `Store` and `BlobStore`
from `src/ports.ts`. Better Auth uses `AuthConfig.database` in `src/auth.ts`.

## AWS storage

`src/dynamo-store.ts` implements `Store` on DynamoDB, `src/s3-blob-store.ts`
implements `BlobStore` on S3, and Better Auth uses the
`@bjorntech/betterauth-dynamodb` adapter in its own table. Nothing runs in AWS.
The server uses all three against local stand-ins with `STORAGE=aws-local`
(Docker needed):

```bash
just dev-standins    # DynamoDB Local on 6025, S3Mock on 6028
just dev-api-aws     # like `just dev-api`, on the stand-ins
just dev-standins-stop
```

These run `npm run dev-standins:start`, `STORAGE=aws-local npm run dev` with the
settings of `just dev-api`, and `npm run dev-standins:stop`. The server creates
its tables and bucket, and refuses any endpoint that is not on this machine. The
stand-ins keep data in memory, so it is lost when they stop. Without `STORAGE`
the server uses SQLite and local disk, as before.

`just test-aws` runs the API tests on the same code, on separate containers
(ports 6026 and 6027): `npm run standins:start`, `npm run test:aws` and
`npm run standins:stop`.

- **One table** with string keys `pk` (collection) and `sk` (record key).
- **Conditional writes.** Each record has a version. A change is saved only if
  the version is the one that was read; otherwise it reads and decides again.
  Changes that touch several records (user names, idempotency keys, the current
  agreement) are one transaction.
- **Take lists** by user and by status query their own partitions, which hold
  copies of the takes written in the same transaction, so a list reads only what
  it returns and is current after a decision.
- **Other lists** (requests, targets, reports, invitations) read a whole
  collection and filter in memory. They grow slowly. Lists are not paged yet, so
  the approved takes are still read in full.
- **Sign-in records** have a second table with TTL on `ttl`, which removes
  expired sessions and links without a scan.
- **Write once.** S3 puts use `If-None-Match: *`, so a recording is never
  overwritten. S3Mock stands in for this; real S3 is not yet verified.

## Run

```bash
cd apps/api
npm ci
npm test
DEV_AUTH=1 npm run dev   # http://127.0.0.1:6021
```

The server needs one of two local modes and refuses to start without either:

- **Better Auth sign-in**: set
  `BETTER_AUTH_SECRET` (32 or more characters) and `BOOTSTRAP_ADMIN_EMAIL`, the
  address of the first admin. Request a link with
  `POST /api/auth/sign-in/magic-link` (`{"email": "..."}`, sent from the web
  origin); the email goes to the **dev inbox** (`GET /dev/inbox`, local modes
  only; the web app shows it at `/inbox`) instead of being sent. Opening the
  link sets the session cookie. Accounts and sessions persist across restarts.
  Keep the same auth secret and
  origin when restarting. The developer inbox stays in memory.
  `just dev-api` runs this with a fixed local-only secret and `BETTER_AUTH_URL`
  set to the web app's address, so the link in the email opens through the web
  app's `/api` forwarding and the cookie lands on the web origin. Locally any
  address may ask for a link and signs in as a contributor (`openSignIn`; set
  `OPEN_SIGN_IN=0` to try the real invitation rule, which also brings back the
  limits: 5 link requests per 5 minutes, 10 link checks and 100 requests per
  minute; open mode raises each to 1000); the first admin is still
  `admin@example.test`, and `BOOTSTRAP_CURATOR_EMAIL` (`curator@example.test` in
  `just dev-api`) pre-invites the first curator the same way, for 24 hours.
  Bootstrap invitations
  are renewed on restart or when a configured address requests a link after an
  unused invitation expires. Used invitations and administrator cancellations
  stay closed. An unused grant
  revoked by removing its bootstrap address can be reissued when that address
  is restored. Choose an unused address if an existing account has a different
  role.
  Both local modes start with one synthetic sample request
  to claim (`src/seed.ts`).
- **`DEV_AUTH=1`**: header auth for quick checks, described next.

`DEV_AUTH=1`: the dev server trusts the `x-dev-user` and
`x-dev-roles` headers (for example `x-dev-roles: curator,admin`) and listens only
on `127.0.0.1`. It refuses to start without the flag. It is for a developer's own
machine only. Stop it with Ctrl-C. Recordings are written under the git-ignored
`apps/api/data/` directory. Each auth mode and API
port has its own directory, for example `data/open-sign-in/6021/`. Invitation-
only runs use `data/invite-only/` and have separate accounts and sessions. Set
`LOCAL_DATA_DIR` to use another parent directory. Use synthetic data only.
Prior in-memory records have no persistent database to migrate. Old files in
`data/blobs/` are left in place without being attached to new records.

If a first sign-in was interrupted after consuming a bootstrap invitation,
stop the local API and restart the same mode and port once with
`RECOVER_BOOTSTRAP_INVITES=1` (for example,
`RECOVER_BOOTSTRAP_INVITES=1 just dev-api`). SQLite reopens a consumed bootstrap
invitation only if the account is absent. Administrator cancellations stay closed.

## Endpoints

| Method and path                                                                                                                | Who                           | What                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                                                                                  | anyone                        | Liveness.                                                                                                                                                                                            |
| `GET /profile`, `PUT /profile`                                                                                                 | signed in                     | Your own full name and user name. The first read gives a unique neutral user name such as `volunteer-k7m4p`. A taken name gets 409 with two suggestions.                                             |
| `GET /profile/user-name?value=`                                                                                                | signed in                     | Whether a user name is free, checked while typing.                                                                                                                                                   |
| `POST /targets`, `GET /targets`                                                                                                | curator                       | Create and list pronunciation targets.                                                                                                                                                               |
| `POST /requests`                                                                                                               | curator                       | Create a request for a target (instructions, speakers wanted, open to claim, assignees).                                                                                                             |
| `GET /requests?view=available\|mine\|all`                                                                                      | signed in (`all`: curator)    | Available, my assignments, or everything. Contributors see counts, not who else claimed.                                                                                                             |
| `POST /requests/:id/claim`, `DELETE /requests/:id/claim`                                                                       | signed in                     | Claim and release. A claim is atomic, so concurrent claimers cannot exceed the speakers wanted.                                                                                                      |
| `DELETE /requests/:id/claims/:userId`                                                                                          | curator                       | Release a stale claim.                                                                                                                                                                               |
| `POST /requests/:id/assign`                                                                                                    | curator                       | Assign a contributor directly.                                                                                                                                                                       |
| `POST /requests/:id/instructions`                                                                                              | curator                       | Add a new instructions version; history is kept.                                                                                                                                                     |
| `GET /agreement`, `POST /agreement/accept`                                                                                     | signed in                     | Read the current agreement, accept it (age confirmation, credit choice, separate optional choices that default to no).                                                                               |
| `PUT /agreement/choices`                                                                                                       | signed in                     | Change credit and optional choices after accepting. Takes already sent keep their consent snapshot; later takes use the new choices. `GET /agreement` returns the person's current choices.          |
| `GET /uses`                                                                                                                    | admin                         | Counts of approved takes each optional use may include, through the consent filter (`src/consent.ts`). Counts only, no audio.                                                                        |
| `PUT /agreement`                                                                                                               | admin                         | Publish a new agreement version with its English and Myanmar text (both required; the Myanmar text must contain Myanmar script); everyone must accept it again. `GET /agreement` returns both texts. |
| `POST /requests/:id/takes`                                                                                                     | assigned, claimant or curator | Upload one WebM/Opus take as the raw body.                                                                                                                                                           |
| `GET /takes/mine`                                                                                                              | signed in                     | My takes (metadata only), with the status and, once decided, the date and the note, but not which curator decided.                                                                                   |
| `GET /takes?status=submitted\|approved\|needs-retake`                                                                          | curator                       | The review queue (default `submitted`), oldest first. Metadata only.                                                                                                                                 |
| `GET /takes/:id/audio`                                                                                                         | curator                       | The original recording, `private, no-store` and `nosniff`.                                                                                                                                           |
| `POST /takes/:id/decision`                                                                                                     | curator                       | `{ "decision": "approve" }` or `{ "decision": "retake", "note": "..." }` (a note is required). A take is decided once; a second decision gets 409.                                                   |
| `POST /api/auth/sign-in/magic-link`, `GET /api/auth/magic-link/verify`, `GET /api/auth/get-session`, `POST /api/auth/sign-out` | anyone                        | Better Auth's own endpoints. A link is emailed only to an existing user or a valid invitation; everyone gets the same answer.                                                                        |
| `POST /invitations`, `GET /invitations`, `DELETE /invitations/:id`                                                             | admin                         | Invite by email and role (expires in 1 to 30 days, 7 by default), list, cancel. A resend is a new invitation.                                                                                        |
| `POST /reports`                                                                                                                | signed in                     | "Report a problem or suggestion".                                                                                                                                                                    |
| `GET /reports`, `POST /reports/:id/handled`, `GET /reports/groups`                                                             | admin                         | Read, mark handled, and see repeated problems by person and by request.                                                                                                                              |

Errors are JSON `{ "error": "<code>" }`. Unexpected errors return an id and log
the details, never the internals.

## Decisions in this slice

- **Roles are checked on every request** from the principal the auth returns
  at that moment, not from anything the client sends. Curator includes
  contributor. Admin grants no editorial access on its own.
- **Names.** A user name is 3 to 30 Latin letters, digits, dots, hyphens and
  underscores, unique ignoring case, with staff-like words reserved. Renaming is
  not limited and frees the old name. Curators get the user name with the user
  id on takes (`userName`) and requests (`userNames`), never the full name or
  email. The email is not stored with the profile and cannot be changed.
- **Upload rules.** A take needs an assignment, a claim or the curator role, and
  an accepted current agreement (accepting an older version does not count). Only
  curators may upload a file (`x-take-source: file`); contributors record in the
  browser. The server checks the type, the WebM magic number, the size (4 MB)
  and the reported duration (0.3 to 30 s).
- **No retries.** The upload is one request. The `Idempotency-Key` header only
  stops a double click from creating two takes (the repeat returns the first
  take and removes the extra file). A failed upload tells the contributor to
  record again.
- **Blob first, record last.** If the database write fails, the stored file is
  removed, so no record points at a missing file and no orphan is left.
- **Private audio.** Only a curator can fetch a recording
  (`GET /takes/:id/audio`); an admin alone cannot, and a contributor hears their
  own take only in the browser before sending it. The blob location never
  appears in a response, and the audio is never cached.
- **Pilot review** (proposal §5). One curator's decision settles a take, and a
  curator may decide on their own take. "Approved" is not publication: there is
  no catalog yet, and no processing, review cycles, unpublishing or comments.
  The decision is a single conditional write, so two curators racing get one
  winner and a 409.
- **Reports** carry no audio. The reporter is always the signed-in user, never
  a body field.

## Sign-in decisions

- **Better Auth owns sessions and sign-in links; the app owns invitations.**
  Invitations live in the `Store`, so using one is a single atomic step
  (`consumeInvitation`): two sign-ins racing on one invitation get one winner.
  This fixes the spike's finding that the consume was not conditional. The
  database hook runs for every way an account can be created, so no sign-in path
  skips the invitation, and the role comes from the invitation, never the client.
  If creating the account fails after the invitation was used, the admin issues
  a new one.
- **No mail to strangers.** The link is sent only to an existing user or a valid
  invitation, so the sign-in form cannot be used to send mail to anyone.
- **Roles are read from the stored user on every request**, so a role change
  takes effect at the next request, not the next sign-in. Only the invitation
  can set a role: Better Auth's admin plugin is not used, since its endpoints
  (set-role, impersonate-user) would let an admin skip these rules. Disabling an
  account is not built yet and will be an app endpoint.
- **Cross-site protection.** State-changing requests with an `Origin` header
  other than the web app's get 403 (Better Auth does the same for its own
  endpoints). Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when the API
  URL is https.
- **Rate limits** on sign-in links (5 per 5 minutes) and link verification, per
  client IP from `X-Forwarded-For`. That needs a trusted proxy in front; running
  locally with no proxy, all callers share one counter.
- **Only email links for now.** Google sign-in needs the explicit security design
  the proposal asks for (matching a verified identity to the invitation) and real
  credentials, so it is not wired in.

## Running in Lambda

`npm run build` bundles `src/lambda.ts` for the stack in
[`infra/`](../../infra/README.md). `src/lambda.ts` is the production entry
point; `src/server.ts` is for local development only. `src/production.ts` holds
what the Lambda function serves: sign-in by invitation, with no header auth,
open sign-in, dev inbox, sample data or draft agreement. It takes the client
address from CloudFront's `CloudFront-Viewer-Address` header and strips `/api`
from paths other than `/api/auth/*`. The function must be reachable only through
CloudFront, and CloudFront must forward that header. An admin publishes the
first agreement.

Settings, all environment variables:

- `PUBLIC_ORIGIN`: the web app's `https://` origin, with no path.
- `APP_TABLE`: DynamoDB table for app data.
- `AUTH_TABLE`: DynamoDB table for sign-in data, with TTL on `ttl`.
- `RECORDINGS_BUCKET`: private S3 bucket for recordings.
- `AUTH_SECRET_PARAMETER`: name of the SSM SecureString holding the secret
  (32 characters or more).
- `SES_FROM` and `SES_REPLY_TO`: sender and reply-to addresses.
- `BOOTSTRAP_ADMIN_EMAIL` (optional): may sign in without an invitation, to be
  the first admin. An address that already has an account keeps its role.

The first admin asks for a sign-in link like anyone else. If that sign-in fails
after the invitation is used and leaves no account, asking again five minutes
later sends a new link. Once one admin is in, they invite the others. Nothing in
the service removes or disables an account yet, so the last admin cannot be
removed through it.

## Not done yet

- **Invitation email.** Creating an invitation sends nothing: tell the person to
  ask for a sign-in link.
- **Running in AWS.** The stack is written but not applied, so nothing has been
  checked against real AWS. Applying it needs approval. There is no deploy
  workflow yet.
- **A list of accounts** for admins. The adapter does not scan, so it will need
  its own index.
- **Real duration.** The duration is reported by the browser. The processing
  stage measures the file itself.
- Other formats for curator file uploads, pending claims expiry, batches and
  CSV import, admin view and reset of user names, the approval workflow, the
  public catalog, notifications and account closure.
