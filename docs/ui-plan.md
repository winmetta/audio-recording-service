# UI plan, screen by screen

Status: **draft, maintainer's first answers folded in 2026-12-05 (§13).** Built
so far (2026-12-05, unreviewed): the shell (skip link, header, account menu with
sign out, footer, wide frame for curator and admin areas) and the sign-in
screen. An "Agreement and choices" screen at `/profile/agreement-choices`
(2026-12-06) shows the terms every volunteer accepts and lets people change
their credit and optional uses. Not built yet: the full Profile screen and user
names (the account menu item is called "Agreement and choices" and shows the
email, because the API has no full name yet), the
identity line shows role and email, and the footer has no draft notice. It plans
the redesign of each screen on top of the rules in
[design-guidelines.md](design-guidelines.md). The first pass (guidelines §17)
only restyled the screens through shared classes; this plan is the actual design
of each one.

How to read it: each screen has **Who and goal**, **Content in order**, a rough
**Layout**, the **Components** it uses, its **States**, and **Burmese and 375
px** notes. **Decisions** lists what only the maintainer can settle. Wireframes
are text sketches, not final design. Copy quoted below is today's wording from
`apps/web/src/i18n/messages.ts`; proposed new wording is marked _new_ and needs
review, and Burmese needs native readers before it ships.

## 0. Shell (every screen)

**Goal:** orient the person and always offer a way out and a way to ask for
help.

**Layout today:** logo and title on the start side, language switch (hidden
while only English ships) and Sign out on the end side, area tabs below,
content, then the report link.

**Plan:**

- Header: logo (44 px) and title on the start side. On the end side, in order:
  the language switch (once Burmese ships), then the **account menu** button.
  **The header shows no role, name or email (decided 2026-12-06)**: the identity
  line, such as "Curator · Maung Kyi Shein", appears only at the top of the
  account menu. Sign out lives in the account menu (decided 2026-12-05). The
  title is "Win Metta Recording" with a capital R.
- Tabs only for people with more than one area, current one underlined.
- Footer (decided 2026-12-05): the report link, a link to Win Metta, and the
  draft notice while the agreement is a draft. Today the report link floats
  after the content.
- A skip link ("Skip to content") as the first focusable item (decided
  2026-12-05).
- Column (decided 2026-12-05): every signed-in list screen uses the **wide
  column**, about 960 px: the Record home, Manage requests, Review and Admin.
  Request and take cards sit in a grid, one column on a phone and two from 768
  px. **Changed 2026-12-06:** the recorder and the agreement use the wide column
  too, with two columns from 768 px (target left, controls right; credit and age
  left, optional uses right). Sign-in is a narrow card. The header and tabs
  align to the frame width.
- Footer links carry an icon before their words: the Win Metta logo for
  app.winmetta.org, aligned to the start, and a speech bubble for the report
  link, aligned to the end (changed 2026-12-06), decorative and hidden from
  screen readers.

## 0b. Account menu and profile

**Who and goal:** any signed-in person. Goal: see who they are signed in as,
change their details, and sign out.

**Decided 2026-12-05:** no profile picture and no phone number. The profile
holds a **full name** (one field, not first and last), a unique **user name**
and the **email**. Nothing is uploaded, so no storage is needed.

**Account menu (top right):** a button showing a small circle with the person's
initials (drawn from their name, not an uploaded picture) and a chevron. It
opens a menu with:

1. The identity line, "Curator · Maung Kyi Shein" (role, then full name), and
   the user name and email under it (always inside the menu, and the only place
   on a phone).
2. **Profile**: opens the profile screen.
3. **Sign out**.

It is a real button with `aria-expanded`, opens on click or Enter, closes with
Esc or a click outside, and returns focus to the button.

**Profile screen:** full name (required), user name (required, prefilled, see
below), email (shown; not editable at first, see below), "Save" and "Back".

**User name (decided 2026-12-05):** a unique name the person can choose. By
default it is generated from the full name unless they pick a different one.

- **Generation (Latin full name):** lower-case the full name, join the words
  with hyphens, keep letters and digits ("Maung Kyi Shein" gives
  `maung-kyi-shein`). If it is taken, add a short number (`maung-kyi-shein-2`).
  The field is prefilled at first sign-in and the person can edit it before
  saving.
- **Generation (Burmese-script full name), decided 2026-12-05: convert with
  MLR** (Myanmar Lossless Romanization, the `winmetta/mlr` standard that the
  platform already uses; its `encode` turns Burmese Unicode into plain ASCII,
  for example အောင် into `aung`). Then make the result a valid user name: join
  the syllables and the words with hyphens, drop the tone signs `:` and `.` and
  the `|` separator, lower-case it, and keep only the allowed characters. The
  same uniqueness suffix and the same edit-before-saving apply. Notes:
  - MLR is case-sensitive and lossless, but a user name is case-insensitive, so
    the result is for identifying a person, not for converting back; two names
    that differ only by case get a number.
  - A name MLR cannot encode (other scripts, or characters outside Burmese and
    Pāḷi) falls back to a neutral `volunteer-` name plus a few characters, which
    the person can replace.
  - The conversion runs in the browser when the profile is first filled in, so
    the API only checks the final name against the rules and for uniqueness.
  - Titles such as ဦး, ဒေါ် and မောင် will be romanized like any other word;
    whether to drop them is an open question below.
- **Rules (proposed):** 3 to 30 characters, Latin letters, digits, hyphen,
  underscore and dot, no spaces, case-insensitive uniqueness, checked as the
  person types ("That name is taken", with two suggestions) and again on save. A
  short list of reserved words cannot be chosen (admin, curator, winmetta,
  support, and similar), so nobody can pose as staff.
- **Changing it:** allowed in the profile. The user id never changes, so history
  stays attached to the person. Proposed: an admin can see the previous names,
  and can reset a name that is offensive or misleading.
- The user name is not the credit display name in the agreement. Credit controls
  what is published; the user name is what staff see.

**Who sees what (decided 2026-12-05):**

- **Curators identify a contributor by user id plus user name**, for example
  `maung-kyi-shein · 3f9a2c1e`, wherever a take or claim is shown (Review and
  Manage requests). They see neither the full name nor the email. A curator who
  needs to contact someone asks an admin.
- **Admins** see full name, user name, user id and email (they manage
  invitations and can reset names); they have no audio access.
- **The person** sees all of their own details.
- Because the user name is generated from the full name by default, a person who
  wants to stay anonymous to curators must pick a different one. The profile and
  the agreement screen say so in one plain sentence (_new_).
- The credit choice (anonymous, name, display name) still controls public credit
  on published recordings.

**Still to settle before building:**

1. **Changing email.** Sign-in is by email link and an invitation is tied to an
   address, so changing it needs a link sent to the new address and a
   confirmation, and an admin sees the change. Proposed default: email shown but
   not editable until that is built.
2. **MLR in this app:** `@winmetta/mlr` is not on npm yet. The platform vendors
   a copy in `packages/mlr` and syncs it from `winmetta/mlr` with a check
   script. This repo needs the same: either a vendored copy with a sync check,
   or wait for the npm release. Not decided. I also have not yet run the codec
   on real names, so the generated examples must be confirmed by tests with
   native readers before the screen ships.
3. **Honorific titles:** drop ဦး, ဒေါ်, မောင်, မ and similar from the generated
   name, or keep them? Proposed default: keep them, since the person can edit
   and a wrong guess about what is a title is worse than a long name.
4. **Rename limits:** none, or something like once a week to keep staff
   follow-ups reliable?
5. The proposal's data rules do not yet mention storing a full name or a user
   name, or showing the user name to curators; add that and tell volunteers on
   the agreement screen before a pilot (counsel review).
6. Public repository: fixtures and screenshots use synthetic names only.

**Components:** a menu button, `.card`, `.field` with inline availability
status, `.btn-primary`, `.text-action`, `.notice-ok`.

**States:** loading the profile, user name available, taken (with suggestions),
invalid (which rule), saved ("Saved" status), failed save with a next step.

## 0c. Responsive behavior (rule for every screen)

One rule set, so each screen's notes only list exceptions.

- **Mobile first.** Design at 375 px, check 320 px, then let wider screens add
  space and columns, never the reverse.
- **Three widths** (Tailwind defaults):
  - below 640 px: phone. One column, full-width cards, header holds logo, short
    title and the account button only.
  - 640 px and up: tablet and small laptop. Card lists use two columns from 768
    px.
  - 960 px and up: the wide frame is full width (960 px) on every signed-in
    screen. Review, the recorder and the agreement use two columns from 768 px.
- **One reading order.** On a phone a two-column screen stacks in the order a
  person needs it: Review is target, audio, facts, then the decision. Visual
  order never differs from tab and screen-reader order.
- **No horizontal scroll** at any width, with long Burmese or Pāḷi words, and at
  200% zoom. Rows use `flex-wrap`; nothing has a fixed width that can exceed the
  screen. A browser test checks `scrollWidth <= clientWidth` at 320 and 375 px
  for every screen.
- **Touch first.** Every control is at least 44 px tall and wide with space
  between neighbours. Nothing depends on hover or on a small icon alone. Hover
  styles apply only where hover exists (`@media (hover: hover)`).
- **Navigation:** the area tabs stay visible and wrap to a second line rather
  than scroll sideways, so no area is hidden. Menus open in place and close with
  Esc or a tap outside.
- **Dialogs** (report, confirmations): centred with a 1 rem margin at every
  width and up to 36 rem wide, like the platform feedback dialog; a long one
  scrolls inside itself. Always a visible Close and Esc.
- **Recorder on a phone:** the main control (Allow microphone, Record, Stop,
  Submit) sits where a thumb reaches without scrolling and stays visible when
  the keyboard is closed; the level meter and timer sit above it, the text to
  say stays in view.
- **Text:** body text never below 16 px; the text being recorded is the largest
  on the page. Burmese gets the looser line height and is checked at every width
  because it runs longer than English.
- **Orientation:** a phone in landscape keeps working; nothing is locked to
  portrait.
- **Test matrix before a screen is done:** 320, 375, 768 and 1280 px, English
  and Burmese (once reviewed), keyboard only, 200% zoom.

## 0d. Screen addresses (built 2026-12-06)

Every screen has its own path, so a page can be reloaded, bookmarked or shared,
and the browser's Back and Forward buttons work. The app reads the path itself
(`apps/web/src/route.ts`), with no router library.

| Path                         | Screen                                  | Who      |
| ---------------------------- | --------------------------------------- | -------- |
| `/record/list`               | Record home (the home screen)           | everyone |
| `/record/new/<request id>`   | Agreement, recorder and send for a take | everyone |
| `/manage/list`               | Manage requests                         | curators |
| `/manage/new-request`        | Manage requests with New request open   | curators |
| `/manage/new-target`         | Manage requests with New target open    | curators |
| `/review/list`               | Review                                  | curators |
| `/admin/invitations`         | Admin, Invitations tab (`/admin` too)   | admins   |
| `/admin/reports`             | Admin, Reports tab                      | admins   |
| `/admin/agreement`           | Admin, Agreement tab and permitted uses | admins   |
| `/profile/agreement-choices` | Agreement and choices (`/profile` too)  | everyone |

Rules: `/`, an unknown path and a screen the person may not use all become
`/record/list` (the address is replaced, so Back does not loop). A
`/record/new/<id>` for a request that is not the person's own goes back to the
list. A signed-out visitor sees sign-in at whatever path they opened; the magic
link returns to `/`. Hosting needs the same fallback as the dev server: every
path serves `index.html` (to decide with the hosting plan).

`/admin` alone shows the first tab and the app replaces it with
`/admin/invitations`, and `/profile` becomes `/profile/agreement-choices`, which
today holds the accepted terms and the consent choices; names come with the full
Profile screen (§0b, which would get its own path under `/profile`). A change
applies to recordings sent afterwards; each sent take keeps the choices it was
sent with.

## 1. Sign-in

**Who and goal:** an invited volunteer, curator or admin, arriving from an
invitation. One goal: get a sign-in link.

**Content in order:**

1. "Win Metta Recording" with the logo, in the page header above the card.
2. Heading "Sign in" and one sentence: recording is by invitation, and we email
   a one-time link.
3. Email field with a visible label and a placeholder example.
4. Primary button "Email me a link".
5. A quiet help line under the form for a real mistake, not a security message:
   "Check that you typed the email address your invitation was sent to. Not
   invited yet? Contact Win Metta" with the contact address
   `recording@winmetta.org` as a mail link (_new_, decided 2026-12-05).

**Layout:** one centred card on a calm page, narrower than the app column. The
logo is in the page header, not repeated in the card.

**Components:** `.card`, `.field`, `.btn-primary`, `.notice-ok` and
`.notice-error`, `.text-action`.

**States:**

- _Sending:_ button disabled, label unchanged, a polite status line.
- _Sent:_ the form is replaced by a confirmation that keeps the email address
  visible, says to open the link on this device, that it works once and expires
  in a few minutes, and offers "Use a different address" and "Send again" (after
  a short wait). The wording stays the same whether or not the address was
  invited, so nobody can learn who is invited.
- _Throttle:_ the API already limits sign-in link requests to 5 per 5 minutes
  per client IP (`apps/api/src/auth.ts`) and answers 429, which the screen shows
  as "Too many tries." Security rests on that limit and on the neutral answer,
  not on hiding the help line.
- _Too many tries / failed:_ error notice that says what to do next.

**Burmese and 375 px:** the intro is the longest text; test it at 375 px in
Burmese. The button label must fit one line or wrap cleanly.

## 2. Unsupported browser

**Who and goal:** someone on Safari, iPhone or an old browser. Goal: reach a
browser that works.

**Content:** "Please open this page in Chrome", the plain explanation (Chromium
browsers on a computer or Android phone; on an iPhone use a computer), and a
"Copy link" action that confirms "Link copied. Paste it into Chrome."

**Plan:** show this before the sign-in form so nobody signs in and then fails. A
short numbered list of two steps (_new_): copy the link, open Chrome and paste.
The secure-address problem (`insecure-context`) gets its own plain message.

**Components:** `.card`, `.btn-primary` for Copy link, `.notice-ok`.

## 3. Record (home)

**Who and goal:** a contributor. Goal: see what is asked of them and start
recording.

**Content in order:**

1. A short greeting line (_new_), no counts or progress bars.
2. **Needs your attention first:** a take a curator sent back, with the
   curator's note and a "Record again" button.
3. **Your recordings:** requests the person claimed, each a card with the text
   to say, the instructions, and one "Record" button.
4. **Available to record:** open requests, each with "Claim".
5. **Recordings you sent:** a quiet history with status and date.

Moving "sent back" to the top changes the old order, which put sent recordings
first. The reason: it is the only item that needs action. **Built 2026-12-06**:
the page now shows Needs your attention, Your recordings, Available to record
and Recordings you sent, in that order. **Also built 2026-12-06:** a greeting
line (generic until names exist), a loading line, the empty-home hint and a Try
again action on load errors.

**Layout:**

```text
  [Needs your attention]      sent-back card, note, Record again
  Your recordings             cards: text, instructions, [Record]
  Available to record         cards: text, instructions, [Claim]
  Recordings you sent         plain rows: text, date, status
```

**Components:** `.card` (one per request), `.target-panel` is _not_ used here
(it is for the recorder), `.status` for take status, `.btn-primary` for the
single next action and `.btn-outline` for Claim. Only one filled button per
card.

**States:**

- _Loading:_ a polite "Loading your requests…" line, layout still.
- _Empty:_ "You have no recordings to make right now." plus a hint when nothing
  is available either: "New requests appear here when a curator opens them."
- _Error:_ message plus a "Try again" action (today: "Please reload the page").
- _Claim lost:_ keep the list, show the notice that someone just took it.

**Burmese and 375 px:** target text is the largest text on the screen and may be
long Burmese or Pāḷi; it wraps and is never truncated. Cards are full width.

## 4. Agreement ("Before you record")

**Who and goal:** a first-time contributor, or anyone after a new agreement
version. Goal: understand what they agree to, then continue.

**Content in order:**

1. Heading "Before you record" and the **draft notice**, kept visible while the
   wording has not been reviewed by counsel or Burmese readers.
2. **What you agree to by accepting** (built 2026-12-06): what the required
   licence covers, in plain words (private to Win Metta and its partners, credit
   as chosen, no payment), and a line saying that without a tick Win Metta will
   not publish the recordings, train models, make synthetic voices or release
   datasets. It is draft wording for counsel and Burmese readers.
3. Age confirmation.
4. How to be credited: anonymously, with name, or with a display name (the
   display-name field appears only for that choice).
5. A clearly separated group "Optional. Leave unticked if you do not agree.",
   with four plain checkboxes: model training, voice synthesis, dataset release
   and public release under CC BY-NC 4.0 (added 2026-12-06). Never pre-ticked.
6. "Accept and continue".

**Plan:** group the form into three titled steps (age, credit, optional uses) so
it reads as one decision at a time. Each optional use gets a one-line plain
explanation of what it permits and says declining has no effect on whether the
recording is accepted (_new_, needs counsel). Show the agreement version on the
page.

**Agreement text is Markdown (built 2026-12-06):** each version's English and
Myanmar text is stored as Markdown and shown as formatted text (paragraphs,
lists, bold, links). It is turned into elements, never inserted as HTML: raw
HTML is shown as text, images are dropped, and an unsafe link loses its address.

**Agreement language (built 2026-12-06):** above the published text a two-button
toggle (English, မြန်မာ) lets the reader switch between the two texts. It is
independent of the site language: it starts in the site's language, English
until the Myanmar text is published, and the reader's own pick then stays. It is
shown on the agreement and on Agreement and choices. The Burmese language name
needs native-reader review.

**Components:** `fieldset` and `legend`, `.field`, the credit choice as a
vertical `.choice-group-stacked` of buttons (built 2026-12-05), native
checkboxes with 44 px labels, `.notice-warn` for the draft notice,
`.btn-primary`.

**States:** _changed_ (the agreement was updated, please read and accept again)
as a `.notice-warn` above the form; _failed_ as an error notice; _none
published_ as a plain notice with a way back.

**Burmese and 375 px:** this is the longest legal text in the app and the one
most needing native review. Check wrapping of checkbox labels at 375 px.

## 5. Recorder (take flow)

**Who and goal:** a contributor saying one phrase. Goal: a good take, sent
without worry.

**Content in order:** the text to say in a prominent panel, then the controls
for the current state, then a quiet "Back to the list".

**States and what the screen shows:**

| State                  | Shows                                                                       | Main action                               |
| ---------------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| Ready                  | Text, "Allow microphone"                                                    | Allow microphone                          |
| Waiting for permission | "Waiting for microphone permission…"                                        | none                                      |
| Ready to record        | Text, quiet-room tip (_new_)                                                | Record                                    |
| Recording              | "Recording…" with a visible timer (_new_)                                   | Stop                                      |
| Recorded               | "Listen to your recording, then submit it or record again." with the player | Submit recording; Record again is outline |
| Sending                | "Sending…"                                                                  | none, disabled                            |
| Sent                   | Thank you, back to the list                                                 | Back to the list                          |
| Error                  | Reason and next step, report link                                           | Try again                                 |

**Plan:**

- The **Record** button is red, as on most recording tools (decided 2026-12-05):
  a filled red `.btn-record` with a white dot before the word. It is the one
  place red means "start", so it is the main action of its state, never used for
  deleting, and it keeps its word so colour is not the only signal. Stop is the
  same button turned into a square symbol with the word "Stop". Red text on
  white must still reach 4.5:1 (`--danger` does).
- **Built 2026-12-05:** red Record and Stop (`.btn-record`), the dot, word and
  timer, and the leave warning (Back to the list asks first; closing the tab
  shows the browser's own prompt). **Level meter built 2026-12-06** (see
  below). **Microphone-help list built 2026-12-06** (see below).
- Make the recording state obvious without colour alone: a red dot with the word
  "Recording", plus the timer. No animation beyond the dot.
- **Level meter (decided 2026-12-05):** a live bar that moves with the
  microphone's loudness while someone is recording. It sits under the
  "Recording" dot and timer. It is behind a **feature flag that is on by
  default**, so it can be switched off if it ever risks recording quality.
  Rules: it reads the same microphone stream through a separate analyser and
  never sits in the path that is recorded; the meter never touches the
  recorder's input (a test checks that the recorder receives the same stream
  with the meter on and off, and that the recorded blob has the same type and a
  matching decoded length); the bar has a text label and an accessible value
  ("Input level"), so loudness is not colour alone; it respects reduced motion
  by updating without smoothing; and if the analyser fails the recording
  continues and the bar is simply hidden. Built as `recorder/level-meter.ts`:
  the flag is the build setting `VITE_LEVEL_METER=off`; the word beside the bar
  is Quiet, Good or Too loud (below about -42 dB and above about -5 dB). Not yet
  tuned with real microphones.
- "Submit recording" is the only filled button on the Recorded state.
- Blocked-microphone help becomes a short numbered list of steps with the
  browser's own wording. Built as `recorder/mic-help.ts`: a blocked, missing or
  busy microphone each get an intro line and numbered steps. The Chrome wording
  ("Site settings", "Allow") is from memory of current Chrome and has not been
  checked against the browser: check it and the Burmese text before the pilot.
- Leaving the screen during recording asks first and says the take will be lost.
- The processing-warning (echo cancellation and noise suppression left on) stays
  a `.notice-warn`, shown before recording, not after.

**Components:** `.target-panel`, `.btn-primary`, `.btn-outline`, `.notice-*`,
native `<audio controls>`.

**Burmese and 375 px:** the target panel and the Record or Stop button sit
within thumb reach; test with the keyboard open on Android.

## 6. Report a problem or suggestion

**Who and goal:** anyone signed in. Goal: tell the team something without
friction.

**Borrowed from the platform feedback form**
(`winmetta-platform/docs/feedback.md` and its dialog), so volunteers meet the
same thing on both sites:

- **Placement:** no floating button, ever. A quiet "Report a problem or
  suggestion" link in the footer on every screen, and a quiet aside link at the
  end of the content it concerns: after the main action, never between a title
  and its action (for example under an error notice, at the bottom end of a
  request card, or under a take on the Review screen). The platform's "Something
  wrong?" wording is for a specific card; ours is the same short link.
- **Prefill:** the link carries what it is about, and the dialog shows an
  "About: ..." line so the person sees what will be sent: the screen (Record,
  Recorder, Review...), the app version, an error code if one was just shown,
  and the opaque request id when the report is about one request. Nothing the
  person typed elsewhere, and no audio, is sent.
- **Look:** the platform's native `<dialog>`: centred, up to 36 rem wide, 1 rem
  radius, soft shadow, 45% dark backdrop, and a 1 rem margin on a phone (not
  full screen). A heading, a short note, a "What is it?" choice (A problem, A
  suggestion), a message field (1 to 2,000 characters), "Send" as the one filled
  button and "Cancel" as an outline button. Focus returns to the link that
  opened it; Esc closes it.
- **Wording** (reuse the platform's, translated later by the same readers): the
  note "Tell us what needs correcting. Please leave out personal details."; the
  states "Sending..." and "Thank you. Your feedback has been sent."; the error
  "We could not send your feedback. Your message is still here. Please try again
  or send it by email." Because the person is signed in, there is no email
  field: "We will reply to your account email" (admins can see it, curators
  cannot).
- **Spam guards:** as on the platform, a hidden empty field and "Send" enabled
  after about 3 seconds, since the API also throttles.
- **Mailbox fallback (optional, as needed):** a plain `mailto:` link to
  `recording@winmetta.org` that works with no JavaScript and appears in the
  error state as "Send by email instead". It is prefilled the way the platform
  prefills its mailto: subject "[Win Metta recording] Report" and a body with
  "Screen:", "Version:" and "Code:" lines, never the typed message unless the
  person wrote it there. The dialog sends through the app's own report API
  first; the mailbox is only the fallback.

**Components:** native `<dialog>`, `.field`, `.btn-primary`, `.btn-outline`,
`.text-action`, `.notice-ok`, `.notice-error`.

## 7. Manage requests (curator)

**Who and goal:** a curator. Goal: define what gets recorded and watch claims.

**Content in order:**

1. **Requests:** a list of cards, each with the target text, how many speakers
   are wanted and claimed, open or not open, the current instructions version,
   and earlier versions, claims and a Release action.
2. **New request:** a form (target, instructions, speakers, open to claim).
3. **New target:** a form (spoken language, one or more written forms each with
   text, language and script, pronunciation and context, tradition).

**Plan:**

- Put "New request" and "New target" behind two buttons above the list ("New
  request", "New target") that open the form in place, instead of two long forms
  stacked under the list (_new_).
- A request card shows facts as plain muted text and one action row; "Release"
  is a text action, not a button.
- Written forms: each form is its own bordered group with "Remove this form" as
  a text action; "Add another written form" below them.
- Target text is shown in its own `lang`, in the large panel type.
- Empty state keeps today's guidance: create a target, then a request.

**Built 2026-12-06:** New request and New target buttons above the list open
their form in place (press again or Cancel to close; a created target or request
closes it), request cards in a two-column grid with an open or closed symbol,
and `.card` forms. Release and the written-form actions were already text
actions. Not built: contributor user names in the claims list (ids are shown
until names exist).

**Components:** `.card`, `fieldset`, `.field`, `.btn-primary` (one per form),
`.text-action`, `.status` for open or closed.

**Burmese and 375 px:** forms are single column; the script and language pickers
sit on their own line. Curator screens are used on a computer first but must
still work on a phone.

## 8. Review (curator)

**Who and goal:** a curator deciding on one take at a time. Goal: listen,
decide, move on.

**Content in order:**

1. The target text in the large panel.
2. The audio player, first and large.
3. Facts as one muted line: contributor user name and user id, date, length,
   source.
4. The instructions that were given, with the version.
5. Two clearly different decisions.

**Plan:**

- The two decisions are separated, not side by side as equals: **Approve** is
  the filled button; **Ask for another take** opens a note field (required, and
  it says the contributor will read it) with its own "Send note" button. Today
  both sit one above the other with similar weight.
- After a decision, move to the next take and show "Saved" as a status message;
  do not leave the curator on a finished card (_new_).
- Say plainly if another curator already decided.
- Never show a full name or an email address to a curator.

**Built 2026-12-06:** one take at a time with a count of those waiting, the
target and a full-width player on the left, the decision on the right on wide
screens, Approve filled, "Ask for another take" opening the note form with Send
note and Cancel, and a Saved notice after a decision. Not built: contributor
user names (the id is shown until names exist) and a Try again on load errors.

**Components:** `.card`, `.target-panel`, native `<audio controls>`,
`.btn-primary`, `.btn-outline`, `.field`, `.notice-*`.

**Layout:** a two-column layout on wide screens (audio and target left, decision
right) is the main reason for a wider curator column.

## 9. Admin (admin)

**Who and goal:** an admin. Goal: invite people, handle reports, publish the
agreement. Admins get no audio access, and the screens say so.

Three sections, as tabs inside Admin so each is short, each with its own path
(built 2026-12-06): **Invitations**, **Reports**, **Agreement** (which also
shows the permitted-use counts). Every list shows a loading line and, when it
cannot load, an error with "Try again". Cards in a two-column grid on wide
screens replace the old rows.

**Invitations:** a form (email, role, valid days) with "Invite", then a list
with a status (_Waiting, Used, Cancelled, Expired_) and "Cancel invitation" as a
text action. Keep the existing note that nothing is emailed yet: tell the person
to open the app and enter their address, and make it a `.notice-warn`.

**Reports:** a list newest first, each with kind (Problem or Suggestion), the
message, who and when, and "Mark as handled". Repeated problems are grouped
(same person, same request) above the list.

**Agreement:** the current version and how it is shown to people. Publishing a
new version is a deliberate action: a warning that everyone must accept again,
an "I understand" checkbox that enables "Publish", and the same-version check.
Style the publish action as `.btn-danger`, since it forces every volunteer to
re-accept (_new_).

**Components:** `.field`, `.btn-primary`, `.btn-danger`, `.text-action`,
`.status`, `.notice-warn`.

## 10. Dev-only screens

The floating dev strip and the dev inbox are not user screens and are not
redesigned. They must not ship in a production build.

## 11. Cross-cutting work

- **Loading states:** every list gets a polite loading line (today several
  render nothing).
- **Error messages:** each error gets a next step and, where a request can be
  retried, a "Try again" text action.
- **Language switch:** stays hidden until Burmese is reviewed. When it ships it
  goes in the header as a compact select, and switching never loses typed text
  or a recording.
- **Burmese check:** one pass over every screen in Burmese once reviewed: line
  height, long labels, wrapping, digits.
- **Accessibility pass:** keyboard-only run of every flow and one screen reader
  run before a pilot.
- **Tests:** a label or structure change updates the matching tests; add a test
  for any rule that has broken before (for example "no horizontal scroll at 375
  px").

## 12. Proposed order of work

1. **Shell and sign-in.** Every volunteer sees them first; small, and sets the
   tone for the rest.
2. **Unsupported browser.** Tiny and shares the card and notice parts.
3. **Record home and agreement.** The contributor's main path.
4. **Recorder.** The riskiest screen, so do it with real microphone testing.
5. **Review.** The curator's daily screen.
6. **Manage requests.**
7. **Admin.**
8. **Burmese pass, 375 px pass, accessibility pass** once Burmese text is
   reviewed.

Each step is its own PR with before and after screenshots at desktop and 375 px.

## 13. Decisions

Answered by the maintainer on 2026-12-05 ("for now" means revisit after a
pilot):

- Sign-in help line: yes, worded for a real user's typing mistake. Security
  rests on the throttle, not on withholding help.
- Record home: a sent-back take with the curator's note moves to the top (for
  now).
- Recorder: a visible "Recording" dot and timer, a warning before leaving
  mid-take, and a red Record button.
- Review: Approve is the filled button; "Ask for another take" opens a note
  field (for now).
- Admin: split into tabs; Publish agreement is styled as dangerous (for now).

- Wider column for curator and admin screens: yes.
- Skip link: yes. Footer: yes. Header identity line: **dropped 2026-12-06**; the
  role and name show only inside the account menu.
- Account menu at the top right with Profile and Sign out. **No profile picture
  and no phone number.** Profile is full name, user name and email.
- Users get a unique user name, generated from the full name by default and
  changeable. Curators identify a contributor by user id plus user name; they do
  not see the full name or email. Admins see everything.
- Burmese-script full names are converted to a user name with MLR (then cleaned
  to the allowed characters); a name MLR cannot encode falls back to a neutral
  `volunteer-` name. The person can always edit it.
- Responsive behavior rule added (section 0c).
- Report dialog borrows placement, prefill, wording and look from the platform
  feedback form, with `recording@winmetta.org` as an optional mailto fallback.
- Sign-in shows `recording@winmetta.org` as the contact address.
- Level meter: yes, behind a feature flag that is on by default.
- Copy marked _new_ stays as written for now; review it while building and after
  the beta review with other Win Metta members.

Still open:

1. How an email change is verified, and whether it is editable at first.
2. Any limit on how often a user name can change.
3. The feature-flag mechanism (a build-time setting is the simplest; a runtime
   setting from the API would let an admin switch it off without a release).
4. Proposal and agreement wording about storing a full name and user name and
   showing the user name to curators (counsel review).
