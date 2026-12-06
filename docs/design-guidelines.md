# Design guidelines

Status: **baseline draft, 2026-12-05, first pass applied (see §17: gaps listed
there are done; the rest still stand).** It records what the recording web app
(`apps/web`) does today and marks each gap as **Gap**, so the maintainer can
mark it up before any UI change. Nothing here has been validated by the Tech
Lead or by volunteers yet.

The organization's [design guide](../../winmetta-platform/docs/design-guide.md)
wins wherever the two disagree: its brand colours, "only things that do
something may look like they do something" and "calm by design" rules apply
here. This file only adds what is specific to the recorder. When a rule here and
the code disagree, fix whichever is wrong in the same change.

## 1. Principles

1. **Calm and legible.** Nothing pulls attention for its own sake. No streaks,
   counts that invite comparison, badges for achievement, autoplay or animation
   beyond a short transition.
2. **A volunteer always knows the next step.** Every screen says what to do
   next, and every error says what the person can do, never only what went
   wrong.
3. **The same thing looks and reads the same everywhere.** Before adding a
   control, find the existing one for the same action and reuse it.
4. **Respect the Dhamma and the speaker.** Pāḷi and Burmese text is shown
   exactly as the curator wrote it, with correct diacritics (Theravāda, Pāḷi),
   never paraphrased, never in Zawgyi.
5. **Low cost, low maintenance.** Native controls, Tailwind utilities and a few
   shared classes. No component library.
6. **Privacy by default.** Screens never show more of a person than the task
   needs (a curator sees a contributor's user name and id, never their full name
   or email).

## 2. Colour

Tokens are in `apps/web/src/index.css` (`@theme`). Use the token, never a hex
value.

| Token        | Value     | Role                                                       |
| ------------ | --------- | ---------------------------------------------------------- |
| `ink`        | `#121210` | Text, primary button fill, borders of controls             |
| `paper`      | `#ffffff` | Page background, text on ink                               |
| `sand`       | `#ede7df` | Neutral surfaces: warnings, secondary panels               |
| `sky`        | `#d9e8f1` | Highlighted surfaces: confirmations, selected, information |
| `sky-strong` | `#bdd2dc` | Stronger sky: hover or selected edge                       |
| `muted`      | `#55575a` | Secondary text (about 7:1 on paper)                        |

Rules:

- Ink on paper is the default. Use `text-muted` only for secondary text, not for
  anything a person must act on.
- Verify any new foreground and background pair: at least 4.5:1 for normal text,
  3:1 for the boundary of a control.
- Information is never carried by colour alone: status keeps its words, and an
  error keeps its text.
- **Gap:** there are no semantic error or success colours yet. Errors are plain
  text (see §8). Decide whether to adopt the org guide's `--danger` role (red
  text with a bar on the start side) for errors and destructive actions.
- **Gap:** the org guide also has `--brand`, `--brand-strong`, `--border-strong`
  and `stone`. The recorder defines none of them yet. Adopt only the ones a
  screen needs.
- The page uses the light palette only. Dark mode is out of scope, as in the org
  guide.

## 3. Type

- Font: `system-ui, sans-serif` (set on `body`). The font stack must render
  Burmese (Myanmar Unicode block U+1000 to U+109F) on every supported OS; check
  it before shipping Burmese.
- Sizes in use today:

| Use                        | Classes                                             |
| -------------------------- | --------------------------------------------------- |
| Page title (`h1`)          | `text-2xl font-bold`                                |
| Section title (`h2`)       | `text-xl font-bold`                                 |
| Subsection (`h3`)          | `text-lg font-bold`                                 |
| Body                       | default (`text-base`)                               |
| Field label                | `font-semibold`, often with `text-sm`               |
| Secondary text             | `text-sm text-muted`                                |
| Target text being recorded | `text-2xl font-semibold`, one line per written form |

- One `h1` per page, and headings go down one level at a time. Pick a level for
  the structure, never for its size.
- **Target text is the content of the app.** It is large, has its own `lang`
  (`my-Mymr`, `pi-Mymr`, `pi-Latn`), is never truncated, and wraps rather than
  scrolls. Burmese needs more line height than Latin: **Gap:** set a looser
  `leading` for Burmese text and check it.
- Set `lang` on any text whose language differs from the interface.
- Sentence case everywhere.

## 4. Spacing and layout

- The page frame is `.frame` (`mx-auto max-w-xl`, 576 px) with `p-6` and
  `space-y-6` between its children. `.frame-wide` (60rem, 960 px) is used for
  every signed-in screen, the recorder and the agreement included (changed
  2026-12-06); only the sign-in card keeps the 576 px column. A screen lays
  itself out for the width it gets: cards use `.card-grid` (one column on a
  phone, two from 768 px), and the recorder and the agreement use two columns
  from 768 px.
- Inside a screen, use `space-y-4` between sections and `space-y-3` or
  `space-y-2` inside a card or form. A row of items is `flex flex-wrap` with
  `gap-2` or `gap-3`.
- Spacing comes from the container's `space-y-*` and `gap-*`, not from margins
  on single elements. **Gap:** labels use `mt-1` on the field below them (19
  uses); move that to a shared field class.
- Content never scrolls sideways. Check every screen at 375 px width, including
  with long Burmese text.
- Controls are at least 44 px tall and wide. **Gap:** `.btn` is `py-2` (about 40
  px) and text actions have no minimum size. Raise both to `min-h-11`.
- Resolved 2026-12-05: curator, admin and list screens use the wider frame (see
  above). Review's two-column layout is still to build.

## 5. Buttons and actions

The org guide's decision order applies: show a fact (plain text), go to another
page (link), submit or start something (framed button), act on what is on screen
(text action).

| Look        | Class               | Used for today                                                                                      |
| ----------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| Filled      | `.btn .btn-primary` | The one main action of a screen or form (Approve, Record, Send); the current area in the navigation |
| Outline     | `.btn`              | Other actions (Ask for another take, area navigation)                                               |
| Text action | `.text-action`      | Sign out, Report a problem, small in-place actions                                                  |
| Disabled    | `.btn:disabled`     | 50% opacity, `not-allowed` cursor                                                                   |

Rules:

- At most one filled button per form or card.
- A control that is unavailable is hidden, or disabled with a visible reason.
- Words stay the accessible name. Never an icon alone.
- **Gap:** there is no destructive variant. Nothing in the app deletes yet, but
  withdrawing a recording or declining an agreement will need one (the org
  guide's `.btn-danger`: red outline and text, never for a harmless action).
- **Gap:** Approve (filled) and Ask for another take (outline) are close in
  weight, yet they are opposite decisions. Separate them in space and wording,
  not only in fill.
- **Gap:** the area navigation reuses button styles (`btn` and
  `btn btn-primary`) and so looks like a row of actions. Give navigation its own
  look (tabs or an underline) with `aria-current="page"`.

## 6. Forms

- A visible label above each field (`<label>` wrapping the text and the
  control). A placeholder is an example, never the label.
- Required fields are marked in words, not only with an asterisk, and use the
  native `required` attribute.
- Text fields: `w-full rounded border p-2`. **Gap:** add a visible
  `focus-visible` style, a 3:1 border and a `min-h-11`.
- **Never use the browser's plain radio buttons** (`<input type="radio">`): the
  circles are small and hard to hit on a phone, and they look different on every
  system (decided 2026-12-05). Pick one of these instead, the same way the
  platform does:
  - **Two or three short options:** joined choice buttons, `.choice-group` with
    `.choice` buttons and `aria-pressed`, inside a `role="group"` that has a
    visible label. Each is at least 44 px tall, wraps instead of overflowing,
    and the selected one shows a check mark as well as its colour. Example: "A
    problem" and "A suggestion" in the report popup.
  - **Four or more options, or long labels:** a native `<select class="field">`
    (the phone opens its own picker). A short list that should stay visible,
    such as lessons, may use a vertical stack of the same `.choice` buttons with
    start-aligned text that may wrap.
  - **On or off:** a checkbox with a 44 px label, or a switch, never two radios
    for yes and no.
  - **Long labels:** the agreement form's credit choice uses the vertical stack,
    `.choice-group` with `.choice-group-stacked` (done 2026-12-05).
- Enter submits. Nothing is sent on every keystroke.
- Optional choices that grant a use (the three optional uses in the agreement
  form) are **never pre-ticked**, and each states plainly what it permits.
- The agreement wording is a **draft, not legal advice**, until counsel and
  native readers have reviewed it. A screen showing it says so.
- Error text sits next to the field it concerns, with `aria-invalid="true"` on
  the field and `aria-describedby` pointing at the message. **Gap:** most errors
  today are one `role="alert"` line below the form.

## 7. Cards and surfaces

- A card groups one request, one take or one submission: `rounded-lg p-4` on
  `bg-sand` or `bg-sky`.
- **Gap:** the choice between `bg-sand` and `bg-sky` is inconsistent. Proposed
  rule: **sand** for ordinary content and warnings, **sky** for a confirmation
  or the current selection, **white with a border** for a form. Settle it before
  changing the code.
- A card has one title, then its facts as plain muted text, then at most one
  filled action.
- Never nest cards.

## 8. Status, notices and errors

| Kind         | Element             | Today                                                  | Rule                                                          |
| ------------ | ------------------- | ------------------------------------------------------ | ------------------------------------------------------------- |
| Error        | `<p role="alert">`  | Plain text, sometimes `rounded bg-sand p-3`            | Says what to do next. Never shows technical details or codes. |
| Confirmation | `<p role="status">` | Plain text, sometimes `rounded bg-sky p-3`             | Polite, in place, stays until the screen changes              |
| Progress     | `<p role="status">` | Plain text ("Requesting the microphone", "Sending")    | Keep the layout still while it shows                          |
| Take status  | Plain text          | Waiting for review, Approved, Please record this again | **Gap:** no visual distinction                                |

- **Gap:** pick one shape for notices (a bar on the start side plus a background
  tint, and a word or symbol so colour is not the only signal) and use it for
  all three rows above.
- An error never wipes what is already on screen. A failed request keeps the
  list the person was reading.
- A reviewer's note asking for another take is shown to the contributor in full,
  kindly, with the next step ("Record again") beside it.
- Say how many seconds, bytes or retries only when it helps the person decide;
  otherwise leave numbers out.

## 9. Navigation

- The header holds the logo and app title, the language switcher (hidden while
  only English ships) and the account menu, which holds Sign out. A skip link is
  the first focusable item and the footer holds the report link.
- Roles decide the areas, in this order: **Record** (every volunteer), **Manage
  requests** and **Review** (curators), **Admin** (admins: invitations, reports
  and the agreement version; admins get no audio access).
- The area navigation shows only when a person has more than one area, with
  `aria-label="Areas"` and `aria-current="page"` on the current one.
- A person must not lose a recording without being asked. Switching area or
  signing out resets the take flow today (`App.tsx` clears the open request).
  **Gap (unverified):** check whether a recording in progress is lost silently,
  and if so ask first, saying what will be lost.
- The report link sits at the end of the page, after the content, and only when
  signed in. It is an aside, never between the content and its main action.

## 10. Empty, loading and failure states

Every screen that waits has four visible states, each tested:

1. **Loading:** say so in words (`role="status"`), keep the layout still.
   **Gap:** several screens render nothing while loading.
2. **Empty:** say it plainly and suggest what to do ("No recordings yet. Pick a
   request below.").
3. **Error:** a short message and a **Try again** control.
4. **Success:** the result, with what happens next.

## 11. Accessibility

- **Keyboard:** everything reachable and operable with the keyboard, in reading
  order, with Enter submitting forms and Esc closing dialogs (the report dialog
  is a native `<dialog>`; focus returns to the control that opened it).
- **Focus:** a visible focus ring on every control. **Gap:** none is styled
  today, so the browser default applies and may be invisible on some elements.
  Add one `focus-visible` rule in `index.css` (two-pixel ink outline with an
  offset).
- **Labels:** every control has a visible label or an `aria-label`. Group
  related controls with `fieldset` and `legend`.
- **Live regions:** errors are `role="alert"`, progress and confirmations
  `role="status"`.
- **Audio:** the review player is the native `<audio controls>` with a label.
  The recorder shows its state in words (recording, stopped, sending), never
  only by colour or a moving indicator, and offers an upload from a file as an
  alternative.
- **Contrast:** see §2. **Motion:** none beyond short transitions; honour
  `prefers-reduced-motion`.
- **375 px:** check every screen at 375 px width and at 320 px. No horizontal
  scroll, no overlapping controls, and a primary action reachable with a thumb.
- **Zoom:** the layout holds at 200% browser zoom.
- Test with a screen reader at least once per screen before a pilot.

## 12. Bilingual: Burmese and English

- **Today the app ships English only.** Burmese is held back until native
  readers have reviewed it. The type checker requires a complete catalog for
  every locale, and the language switcher is hidden with one locale.
- All visible text is a message key in `apps/web/src/i18n/messages.ts`, never a
  string in a component. Reuse an existing key before adding one. The same thing
  has the same words everywhere.
- Burmese is always Unicode, never Zawgyi. Run the `burmese-pali-orthography`
  skill on any new Burmese text, and have a native reader review it before it
  ships.
- Burmese often runs longer than English. Write short labels in both languages,
  test every screen with the longer text at 375 px, and never rely on a fixed
  width.
- Numbers follow the interface language (Burmese digits in Burmese). Dates and
  times use the locale's format, with the time zone stated when it matters.
- A language switch never loses what a person has typed or recorded.
- Pāḷi diacritics are exact and never normalised away.

## 13. UX principles for each role

### Contributor (records)

- The home screen has three lists in this order: **Recordings you sent**, **Your
  recordings** (claimed, to record) and **Available to record**.
- The take flow is a straight line: read the target, accept the agreement (first
  time only, each optional use unticked), record, listen back, send. Each step
  has one clear action, and Back never loses a recording.
- Recording needs the microphone, so the app asks in words first and explains
  what happens if it is refused.
- Status in the list is plain and kind. A request for another take is a request,
  not a rejection.
- A contributor can see what they sent and whether it was decided. Nothing ranks
  or compares contributors.

### Curator (manages and reviews)

- **Manage requests:** make a target (the spoken text in each written form,
  context and tradition), then a request with instructions and a desired number
  of takes. Show who has claimed it.
- **Review:** one take at a time. Show the audio first, then the details
  (contributor user name and id, date, length, source), then the decision.
- Approve is one click. Asking for another take **requires** a note, which the
  contributor sees. **Gap:** decide whether Approve needs an undo or a
  confirmation, since it publishes toward the catalog.
- A curator identifies a contributor by user id plus user name, never by full
  name or email. Those stay with admins.

### Admin (administers)

- **Invitations:** invite by email, see who has been invited and the state of
  each invitation. No audio access.
- **Reports:** a list of problem reports sent by contributors.
- **Agreement:** set the agreement version. The wording is a draft until counsel
  has reviewed it, and the screen says so.

### Everyone

- Signing in is by email link. The screen says a link was sent, and says what to
  do when it does not arrive.
- An unsupported browser is told which browser to use and why, in words, with a
  way to copy the link (the screen has a copy action today).
- The report link is always reachable when signed in.

## 14. Dev-only screens

`dev/DevTools.tsx` (a floating strip showing who is signed in, with a Dev inbox
link) and `dev/Inbox.tsx` (a mail-client layout) exist for local development and
never ship in production. They are not held to these guidelines, but they must
not leak into a production build.

## 15. Before opening a PR for a visual change

1. Look at it in the running app: a screenshot at desktop width and at 375 px,
   in English, and in Burmese once it ships.
2. Try the loading, empty and failure states, and the keyboard only.
3. Update `apps/web/src/**/*.test.tsx` and `apps/web/tests/recorder.spec.ts`
   when a label or structure changed. Tests find controls by role and label, so
   a renamed label is a real change.
4. Run `just lint`, `just typecheck`, `just test`, `just secrets` and
   `cd apps/web && npm run test:browser`.
5. If a reviewer finds a new kind of inconsistency, add the rule here in the
   same PR.

## 16. Open decisions

Each **Gap** above is a question for the maintainer. The ones that decide the
most:

1. Error and success colours: adopt the org guide's red and green roles, or stay
   plain.
2. A destructive button variant, and a navigation look that is not a button.
3. One rule for `bg-sand` and `bg-sky` on cards.
4. Minimum control size and a global focus ring.
5. Status chips for take states, drawn as words with a symbol, not as pills (the
   org guide forbids pills for facts).

## 17. First pass applied (2026-12-05, unreviewed)

The maintainer chose to keep this app separate from the platform repo and to
borrow the platform look. Done in `apps/web/src/index.css` and the components:

- **Tokens** from the platform guide: `--brand`, `--brand-strong`,
  `--text-muted`, `--success`, `--danger`, `--border-strong`, plus `stone`.
- **Buttons:** `.btn-primary` is filled brand blue, `.btn-outline` is the
  default for other actions, `.btn-danger` exists for destructive actions. All
  are at least 44 px tall. `.text-action` is brand coloured and 44 px tall.
- **Focus:** one global `:focus-visible` ring (3 px brand outline).
- **Navigation:** area links are tabs (`.nav-tabs`, `.nav-tab`, underline on the
  current one), not buttons.
- **Cards:** one `.card` (white, border, soft shadow) for requests and takes;
  `.target-panel` (sky with a brand edge) for the text being recorded.
- **Notices:** `.notice-error` (`role="alert"`), `.notice-ok` (`role="status"`)
  and `.notice-warn`, each with a bar on the start side.
- **Status:** take status is `.status` text with a symbol (check, return arrow,
  ellipsis), not a pill.
- **Fields:** `.field` with a visible 3:1 border and a 44 px minimum height.
- **Reduced motion** is honoured.
- **Icons:** `ui/icons.tsx` holds the outline icons (24 px grid, 2 px stroke,
  round ends, decorative); the footer's report link uses one before its words.
  The app.winmetta.org link sits on the start side with the Win Metta logo
  (`public/winmetta-logo.png`, copied from `winmetta-platform`), the report link
  on the end side.
- **Choices:** `.choice-group` and `.choice` joined buttons replace radio
  buttons (report popup); `.choice-group-stacked` is the vertical form for long
  labels (agreement credit); see §6.

Still open: destructive button use, a wider curator layout, Burmese line-height
and font check, loading states, the leave-while-recording warning, and the
language switch (hidden until Burmese is reviewed).

## 18. Logo

`apps/web/public/logo.svg` is the app mark, also the favicon and the header
image. A rounded square in sky holds an open ring in ink, echoing the open
circle of the Win Metta logo, around five rounded bars in brand blue that read
as a voice waveform. It has no text, so it needs no translation, uses only
palette colours, and stays legible at 32 px. Use it at 44 px beside the title.
Do not recolour it, add text, or place it on a dark background. It is a
proposal: the maintainer should review it against the Win Metta brand kit, and
the platform logo stays the organization's mark.
