# apps/api: recording service API

Stage 3 of [docs/proposal.md](../../docs/proposal.md), local API slice: a Hono
HTTP API for targets, requests, claiming, agreement acceptance, take upload and
reports. It runs on Node today and is shaped to move to AWS Lambda later. Data
lives in memory and original recordings on local disk, behind small interfaces
(`src/ports.ts`), so a real database and S3 slot in without touching the routes.

## Run

```bash
cd apps/api
npm ci
npm test
DEV_AUTH=1 npm run dev   # http://127.0.0.1:8787, data resets on restart
```

`DEV_AUTH=1` is required: the dev server trusts the `x-dev-user` and
`x-dev-roles` headers (for example `x-dev-roles: curator,admin`) and listens only
on `127.0.0.1`. It refuses to start without the flag. It is for a developer's own
machine only. Stop it with Ctrl-C. Recordings are written to `apps/api/data/`
(git-ignored).

## Endpoints

| Method and path | Who | What |
| --- | --- | --- |
| `GET /health` | anyone | Liveness. |
| `POST /targets`, `GET /targets` | curator | Create and list pronunciation targets. |
| `POST /requests` | curator | Create a request for a target (instructions, speakers wanted, open to claim, assignees). |
| `GET /requests?view=available\|mine\|all` | signed in (`all`: curator) | Available, my assignments, or everything. Contributors see counts, not who else claimed. |
| `POST /requests/:id/claim`, `DELETE /requests/:id/claim` | signed in | Claim and release. A claim is atomic, so concurrent claimers cannot exceed the speakers wanted. |
| `DELETE /requests/:id/claims/:userId` | curator | Release a stale claim. |
| `POST /requests/:id/assign` | curator | Assign a contributor directly. |
| `POST /requests/:id/instructions` | curator | Add a new instructions version; history is kept. |
| `GET /agreement`, `POST /agreement/accept` | signed in | Read the current agreement, accept it (age confirmation, credit choice, separate optional choices that default to no). |
| `PUT /agreement` | admin | Publish a new agreement version; everyone must accept it again. |
| `POST /requests/:id/takes` | assigned, claimant or curator | Upload one WebM/Opus take as the raw body. |
| `GET /takes/mine` | signed in | My takes (metadata only). |
| `POST /reports` | signed in | "Report a problem or suggestion". |
| `GET /reports`, `POST /reports/:id/handled`, `GET /reports/groups` | admin | Read, mark handled, and see repeated problems by person and by request. |

Errors are JSON `{ "error": "<code>" }`. Unexpected errors return an id and log
the details, never the internals.

## Decisions in this slice

- **Roles are checked on every request** from the principal the auth returns
  at that moment, not from anything the client sends. Curator includes
  contributor. Admin grants no editorial access on its own.
- **Upload rules.** A take needs an assignment, a claim or the curator role, and
  an accepted current agreement (accepting an older version does not count). Only
  curators may upload a file (`x-take-source: file`); contributors record in the
  browser. The server checks the type, the WebM magic number, the size (5 MB)
  and the reported duration (0.3 to 30 s).
- **No retries.** The upload is one request. The `Idempotency-Key` header only
  stops a double click from creating two takes (the repeat returns the first
  take and removes the extra file). A failed upload tells the contributor to
  record again.
- **Blob first, record last.** If the database write fails, the stored file is
  removed, so no record points at a missing file and no orphan is left.
- **Private audio.** There is no endpoint that returns a recording, and the blob
  location never appears in a response. Curator listening comes with the review
  stage.
- **Reports** carry no audio. The reporter is always the signed-in user, never
  a body field.

## Not done yet

- **Real auth.** The auth is an interface (`AuthPort`); Better Auth with the
  DynamoDB adapter (see `spikes/auth-eval`) plugs in next, with the findings from
  that spike.
- **Real storage.** DynamoDB and S3 implementations of the `Store` and
  `BlobStore` interfaces, with conditional writes for claim and take creation.
- **Real duration.** The duration is reported by the browser. The processing
  stage measures the file itself.
- Other formats for curator file uploads, pending claims expiry, batches and
  CSV import, the approval workflow, the public catalog, notifications and
  account closure.
