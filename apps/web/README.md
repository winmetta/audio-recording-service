# apps/web: recording web app

The browser recorder connects to the local API ([apps/api](../api/README.md)).
It is a Vite, React and Tailwind single-page app for Chromium browsers.
A volunteer signs in with an emailed link, claims a request, accepts the
agreement, records, listens and
sends one take, and can send a report. Everything runs locally with SQLite and
private disk storage.

## Run

```bash
cd apps/web
npm ci
npm run dev          # http://localhost:6020
npm test             # unit tests (Vitest, happy-dom)
npm run test:browser # real Chromium with a synthetic microphone (Playwright)
npm run build
```

To use the whole app locally, start the API with real sign-in, then the web
app, each in its own terminal (from the repository root):

```bash
just dev-api   # API with Better Auth; email goes to the dev inbox
just dev-web        # the app at http://localhost:6020, open it in Chrome
```

Sign in with any email address (locally every address may sign in, as a
contributor; `admin@example.test` is the first admin). Click the floating
"Dev inbox" link at the bottom centre (or open <http://localhost:6020/inbox>),
read the email (a mail-client layout: the list on the left, the message on the right)
and click the sign-in link, then claim the sample request. The page
calls the API under `/api` on its own origin and Vite forwards it, so the
session cookie stays same-site. Better Auth's routes are `/api/auth/*`; every
other `/api/*` call drops the `/api` prefix. A production edge must apply the
same two rules (see `vite.config.ts`).

Each screen has its own path (`/record/list`, `/record/new/<request id>`,
`/manage/list`, `/manage/new-request`, `/manage/new-target`, `/review/list`,
`/admin/invitations`, `/admin/reports`, `/admin/agreement`,
`/profile/details`, `/profile/agreement-choices`). The app reads the
path itself in `src/route.ts`. A production edge must also serve `index.html`
for every path that is not a file or `/api/*`, as the dev and preview servers
do.

To try the curator screens, sign in as `curator@example.test` (the first
curator, invited for 24 hours on the first `just dev-api` run) and open
"Manage requests" in the header. Any other address signs in as a contributor
and sees no such link. Sign in as `admin@example.test` (the first admin) for the
"Admin" link: invitations, reports and the agreement version. An admin alone
cannot open "Manage requests"; a person who is both curator and admin gets both.
Curators also get "Review": recordings sent by contributors wait there to be
played, approved or sent back with a note.

Stop the servers before finishing (Ctrl-C in each terminal). If a server was
left running somewhere else and `just dev-api` says the port is in use,
`just dev-web-stop` stops the web server and `just dev-api-stop` stops the API.
`just stop` stops both on ports 6020 and 6021 if they belong to this checkout.
A coding
agent must not use those ports: it runs `just dev-api 6024 6023` and
`just dev-web 6023 6024`, and stops them with `just stop 6023 6024`, so your
running servers stay untouched.

## What is here

| Path                                       | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/recorder/support.ts`                  | Feature detection (secure page, `getUserMedia`, `MediaRecorder`, WebM/Opus), the capture constraints and the check that speech processing really is off.                                                                                                                                                                                                                                                                                                                   |
| `src/recorder/recorder.ts`                 | The recording state machine: idle, requesting, ready, recording, recorded, error. No retries: a failure is an error state and the contributor records again.                                                                                                                                                                                                                                                                                                               |
| `src/recorder/level-meter.ts`              | The input level meter: a separate analyser on the microphone stream, a dead end that is never in the recorded path, shown as "Input level" while recording. On by default; build with `VITE_LEVEL_METER=off` to remove it. If the browser cannot make one, the bar is hidden and recording carries on.                                                                                                                                                                     |
| `src/recorder/mic-errors.ts`               | Maps microphone failures to denied, no device, busy or other. `mic-help.ts` lists the numbered steps shown under the first three.                                                                                                                                                                                                                                                                                                                                          |
| `src/report/report.ts`                     | The "Report a problem or suggestion" message: kind, text, cause, app version, coarse browser and time. No audio, no account data.                                                                                                                                                                                                                                                                                                                                          |
| `src/api/`                                 | The one API client (swapped in tests), the session hook and response types.                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/dev/DevTools.tsx`                     | A floating strip on every page of the dev server: who is signed in (email and role, or "Signed out", which opens a list of example addresses that fill the sign-in email) and a "Dev inbox" link with the email count, so the sign-in page is one click from the email. Shown by the dev server only: not in the browser-test build and not in production.                                                                                                                 |
| `src/dev/Inbox.tsx`                        | The dev inbox page at `/inbox`, laid out like a mail client: message list on the left, the open message (recipient, subject, body, clickable sign-in link) on the right. Development and test builds only; a production build drops it.                                                                                                                                                                                                                                    |
| `src/manage/`                              | The curator's "Manage requests" area: create a target (spoken language, one to three written forms, context), create a request for it, list every request with its claims, release a claim, and add a new instructions version (earlier versions stay visible). Shown only to curators; the API checks the role again on every call.                                                                                                                                       |
| `src/admin/`                               | The admin's "Admin" area, as three tabs with their own paths (Invitations, Reports, Agreement): invite people by email and role and cancel a waiting invitation (nothing is emailed yet); open reports with the repeated problems (same person or request and cause) and "Mark as handled"; the current agreement version and publishing a new one, behind a confirmation because everyone must accept again. Shown only to admins; the API checks the role on every call. |
| `src/review/`                              | The curator's "Review" area: recordings waiting for a decision, oldest first. Each shows the target, the instructions given (the version the contributor saw), who sent it and how long it is, a player for the original, "Approve", and "Ask for another take" with a required note. The player loads the audio itself, so only a signed-in curator is served.                                                                                                            |
| `src/ui/Submissions.tsx`                   | "Recordings you sent" on the contributor's home page: each sent take with its status (waiting, approved, or "please record this again" with the curator's note and a "Record again" button). Once a newer take exists for the same request, the older sent-back one stops asking. It never shows which curator decided.                                                                                                                                                    |
| `src/ui/Markdown.tsx`                      | Renders the agreement text, which is stored as Markdown, with `react-markdown`: elements only, no raw HTML, no images, safe links.                                                                                                                                                                                                                                                                                                                                         |
| `src/ui/ProfileDetails.tsx`                | "Profile" at `/profile/details` (`/profile` too): full name, unique user name and the read-only email. Curators see only the user name.                                                                                                                                                                                                                                                                                                                                    |
| `src/ui/Profile.tsx`                       | "Agreement and choices" at `/profile/agreement-choices`, opened from the account menu: shows the terms every volunteer accepts and the version, and lets you change how you are credited and which optional uses you agree to. Recordings already sent keep the choices they had (their consent snapshot); later ones use the new choices.                                                                                                                                 |
| `src/ui/`                                  | Sign-in, the request lists with claim, the agreement form, the take flow (agreement, then recorder, then one upload), the recorder panel, the "open this in Chrome" page and the report dialog.                                                                                                                                                                                                                                                                            |
| `src/report/api-sink.ts`                   | Sends a report to the API; a failure is shown, never retried.                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/i18n/messages.ts`                     | Message keys and a locale registry. English only: Burmese strings wait for review by native readers.                                                                                                                                                                                                                                                                                                                                                                       |
| `src/i18n/locale.ts`, `LocaleProvider.tsx` | The language setting: starts from the saved choice, else the browser's language, else English; sets the page `lang`; remembers the choice on the device.                                                                                                                                                                                                                                                                                                                   |
| `src/ui/LanguageSwitcher.tsx`              | The language control in the header (also on the "open this in Chrome" page). It shows only when two or more languages are available.                                                                                                                                                                                                                                                                                                                                       |

## Decisions in this slice

- Plain (not `exact`) constraints turn echo cancellation, automatic gain and noise
  suppression off, and the app checks what the browser actually applied. If a
  browser leaves one on, the app warns and still records.
- Support is detected by feature, not browser name. WebM/Opus is the one
  recording format, so Safari-family browsers (every browser on iPhone) see the
  "open this in Chrome" page.
- A take shorter than 300 ms or longer than 30 s is handled: too short is
  rejected, and recording stops at the maximum.
- Reports go to the API (`src/report/api-sink.ts`); a failure is shown and
  never retried.
- The browser tests build the app in `test` mode and serve it with `vite preview`.
  Chromium runs with `--use-fake-device-for-media-stream`, so the real
  `MediaRecorder` produces real WebM/Opus. The first test checks the file starts
  with the WebM (EBML) magic number.
- `@playwright/test` is pinned to an exact version (1.65.2, checked 2026-12-05)
  that matches `winmetta-platform`, so both use the same Chromium build on a
  developer machine. Update it together with that repository.

- **Language setting.** Only a language with a complete catalog is ever offered,
  and the type checker rejects a catalog with a missing key, so a half-translated
  screen cannot ship. Switching keeps the page, the recording and any form text
  (the provider sits above the screens). With English alone the control is
  hidden. To add Burmese after native-reader review: add `my` to `locales`,
  `messages` and `localeNames`, then check the font, line breaking and a 375 px
  layout. Saving the choice with the account comes with sign-in.

- **Connected to the API.** Sign-in is the emailed one-time link and always
  gives the same answer, invited or not. Who is signed in comes from the server's
  session cookie; the page stores nothing. A take is one upload with an
  idempotency key, so a double click cannot create two; a failed upload is
  never retried and the contributor records again. If the agreement changes
  before a take is sent, the API refuses it, the form comes back with a note,
  and the contributor accepts and records again.
- **Every POST and PUT states its body's SHA-256** in `x-amz-content-sha256`
  (`src/api/client.ts`), which CloudFront will need to sign requests to the
  API's function URL. The local API ignores it.
- **The agreement text is a draft.** The form says so and shows no legal wording.
  The three optional uses (model training, voice synthesis, dataset release)
  start unticked.
- **Reports need a sign-in** because the API records who sent them, so the
  report link is hidden when signed out.

## Tests

Unit tests use a fake API. The browser tests stub the API at the network level
so the real fetch, `MediaRecorder` and upload bytes run (they check the upload's
headers and the WebM bytes). Neither proves the two sides agree: that was checked
by hand against the running servers (sign in by link, claim, accept, record,
send, report, sign out). An automated version is a follow-up.

## Not done yet

Assigning contributors to a request (no user list yet), notifications when a
decision is made (the contributor sees it on their home page, not by email),
publication and the catalog, audio processing, unpublishing, comments,
review of the agreement wording (the admin screen publishes the English and
Myanmar text with each version, but counsel and native readers have not
reviewed it), emailing invitations, disabling an account, a real email for sign-in
links, a language and account setting saved with the account, an anonymous
report path for people who cannot sign in, the Burmese
strings and font checks, and testing on Android and with real phones.
