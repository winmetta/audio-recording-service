# Shared audio recording service: proposal

Status: discussion and implementation plan, updated 2026-12-17. This repository
holds the plan only. No service, account system, cloud resource, or production
change is authorized or created by this document. Decisions below describe the
intended volunteer pilot; open items must be resolved before the affected work
is finalized.

Pilot simplifications (decided 2026-12-04), each meant to get the pilot moving
quickly and to be revisited before wider use:

* One curator approval publishes a recording, and a curator may approve their
  own recording (§5).
* No automatic retries or job-recovery machinery. A failed step tells the
  contributor to record again, and an in-app report form tells the admin about
  repeated failures, errors and suggestions (§6, §10).
* A web app for Chrome (and other Chromium browsers) only, with no desktop
  installer (§4).
* A broad recording release so Win Metta can use recordings as widely as the law
  and informed consent allow (§7).

## 1. Purpose and scope

Build a Win Metta-operated, multilingual recording web app and shared audio
catalog in this repository, independently deployable from winmetta-platform.
Its first use is collecting spoken Burmese and Pāḷi in the Burmese recitation
tradition. Later, the MLR Burmese Typing app, an English–Burmese dictionary,
guided speaking practice, and potentially other apps can consume published
audio. Learners do not need accounts to play public audio.

The pilot covers invited volunteers, recording requests and batches, recording,
audio processing, review, publication, feedback, notifications, consent,
account closure, and an initial read-only catalog. It does not build a lesson
editor, assign audio to lessons, build the dictionary or AI tutor, recruit paid
speakers, or offer a multi-organization service. A future lesson integration
chooses appropriate recordings separately from their approval and publication.

### Languages

The app's interface is available in English and Burmese, and the content is
bilingual by design (targets carry spoken language and written forms, §3).

* **Interface.** Every user-facing string is a message key with an English and a
  Burmese version: buttons, instructions, errors, microphone-permission steps,
  the unsupported-browser page, notifications, the report form and the
  agreement. No text is hard-coded in a screen. A locale registry makes adding a
  language a data change.
* **Choosing a language.** The volunteer picks English or Burmese on first use
  and can change it at any time from the header. The choice is remembered on the
  device and, once signed in, with the account. Switching language keeps the
  current page, recording and form text. Show a language control on the sign-in
  and unsupported-browser pages too, since a volunteer meets those first.
* **Burmese text.** Unicode only (Myanmar block), never Zawgyi. Native readers
  review Burmese strings before any volunteer uses them; unreviewed strings stay
  out of the build. The strings a stuck volunteer needs first have priority:
  microphone permission, the unsupported-browser page, sign-in and the report
  form. Check that Burmese renders correctly (bundled font, line breaking,
  layout at 375 px width) on the supported browsers.
* **Email.** Invitations and sign-in links are sent in the language the admin
  chooses for the invitee, defaulting to Burmese and English together.
* **Content languages.** Spoken Burmese, spoken Pāḷi (in Myanmar and Latin
  script) and English target text are all supported; the interface language
  does not decide which targets a volunteer sees.
* **Stored and public data.** Notification and comment text is stored as written
  and not translated. Public catalog metadata stays language-tagged; the catalog
  does not translate.

## 2. Roles and account access

* **Contributor** can claim or receive requests, record their own voice in the
  app, submit takes, search and listen to all published audio, comment, and see
  their notifications and recording history.
* **Audio Curator** includes contributor permissions. Curators create targets,
  requests and batches, assign or open requests, upload recordings of their own
  voice, review and approve eligible candidates, unapprove prior to publication
  with a reason, and unpublish with a reason. Curators also handle recording
  feedback and replacement requests. Uploading another person's voice is out of
  scope for the pilot.
* **Admin** independently invites users, assigns recording roles, disables or
  re-enables accounts, revokes sessions, configures the approval count and the
  self-approval setting, and monitors operational jobs and account closures.
  Admin alone grants no access to private audio or editorial actions. A person
  may be Admin plus one recording role. Curator already includes contributor
  permissions; do not assign redundant lower roles.

An admin invites a person by email, selects the role, and can resend or cancel an
unaccepted invitation. Invitations expire and are single-use. The invitee uses
Google or a passwordless email sign-in link, accepts the invitation, and agrees
to the recording release before submitting audio. The invitee also confirms they
are at least 18 years old; the pilot accepts no recordings from minors. A
verified identity must be matched securely to the invitation; a successful login
alone grants no access.
Google/email account linking requires explicit security design and tests.

There is no app password for admins to reset. Disabled accounts lose access and
sessions; the API checks current account status and permissions on protected
actions rather than trusting stale UI state or cached role claims. A controlled
bootstrap and recovery procedure must prevent loss of the last active admin.

## 3. Recording and catalog data

Keep distinct identities for:

1. **Pronunciation target:** stable ID, spoken language, one or more written
   forms, their language/script tags, intended pronunciation and context, and
   optional pronunciation variety or recitation tradition. Spoken Pāḷi, its
   Myanmar-script and Latin-script forms, and Burmese recitation tradition are
   separate concepts; do not infer tradition from writing system. More than one
   target may share written text.
2. **Request and assignment:** target, versioned instructions, reference audio
   where permitted, desired number of distinct speakers, batch, assignments and
   claims. A substantive change to intended pronunciation creates a new target;
   changed recording instructions are versioned without rewriting history.
3. **Take:** one person's original recording, submitter, agreement/source,
   request version, status and private history. Each take has a stable ID.
4. **Processing candidate:** an immutable output derived from the original,
   with its settings, processor version and own ID. Only one candidate per take
   is active for a review cycle.
5. **Review and publication:** individual decisions tied to the exact candidate
   and review cycle, publication events, public media ID and provenance.
6. **Consent, notification and account closure:** versioned agreement acceptance,
   public credit preference, messages and operational history, with restricted
   access and retention set by the approved privacy policy.

Use Unicode text. A target can have multiple published takes, and its identity
does not change when a particular take is withdrawn. Public metadata must not
include private account identifiers, email, agreement evidence or review notes.

## 4. Requests, batches and contributions

Curators create individual requests or import batches from a tabular list. An
import preview checks within the batch and against existing targets, requests and
recordings. It offers likely matches for a curator to inspect and reuse; identical
text is not proof of the same reading or tradition. Recheck likely duplicates at
commit time. A batch can include existing fulfilled targets, existing requests
and new requests, with counts of distinct approved speakers and separate review
and publication progress.

Curators may assign specific contributors, make requests available to claim, or
do both. Contributors see **Available requests**, **My assignments**, and **My
recordings**. A claim can be released; curators can manage stale claims. Each
batch item remains individually recordable, reviewable and trackable.

Contributors record their own voice in the browser, listen, retake and submit.
Curators can alternatively upload a file of their own voice under their accepted
agreement. Other contributors cannot upload files in the pilot. The app validates
format, size and duration on the server, keeps each submitted original private,
and tells the contributor plainly when an upload or check fails so they can
record again. The app does not retry in the background. Browser-local drafts are
best effort, not a guarantee against lost device storage.

**Supported browsers.** The pilot supports Google Chrome and other Chromium
browsers (such as Edge and Brave) on computers and Android. Chrome on iPhone uses
Apple's WebKit engine, so iPhone volunteers use a computer. This gives one
predictable recording format (WebM/Opus) without a desktop installer, code
signing or app updates. The app checks features, not browser names: it tests that
it can record in the expected format and that the browser honoured the request to
turn off echo cancellation, automatic gain control and noise suppression, and
otherwise shows a "please open this in Chrome" page with steps. A sign-in link
opened in another default browser shows the same page, with a copy-link option.
The page explains how to re-enable a denied microphone in site settings. An
Electron desktop app is not planned; the same web code could be wrapped later if
offline use proves necessary.

## 5. Normalization and review

The service validates and normalizes audio automatically after submission. Keep
the unchanged original private and produce a separate playback candidate. Use
conservative loudness adjustment without changing speed or pitch; flag silence,
clipping and excessive gain/noise for human assessment. Do not aggressively trim
or denoise speech. Test the approach separately for short consonants, vowels,
words and sentences with qualified speakers; select targets only after listening
tests. Normalization cannot repair clipping or remove all noise.

Curators can compare original and candidates, request another take, or request a
supported processing adjustment. Each reprocessing run starts from the original
and creates a new candidate. Switching the active candidate ends the prior
review cycle: old decisions remain in history but do not count for the new one.
Curators receive notifications that fresh approvals are needed. Processing and
publication must stop or discard results if removal begins concurrently.

For the pilot, **one Audio Curator's approval** of the active candidate publishes
that exact candidate, and a curator **may approve their own recording**. Two
settings, both changeable by an admin, keep the later tightening cheap: the
number of approvals required (default 1) and whether a person may approve their
own recording (default allowed for the pilot). One person can approve only once
per review cycle. A recording is not visible in the signed-in catalog until it is
published. A curator who is unsure should ask a second curator to listen first,
using a comment. Once published, a curator may unpublish for a quality concern
with a reason; this is the main safeguard while review is light. Republication
requires a fresh review cycle. A setting change applies only to review cycles
that start afterwards; pending cycles keep the settings they began with, and
already published audio is not silently withdrawn. Notifications and comments do
not themselves change approval state. Before opening the service to more people,
reconsider requiring two distinct approvers and no self-approval.

If replacing a published candidate, keep the existing version public while the
replacement is reviewed unless a curator unpublishes it or a removal request
requires withdrawal. After successful publication, retire the old public copy
and retain history according to policy. Other apps must tolerate an unavailable
specific recording ID rather than silently substituting a different speaker.

## 6. Feedback, notifications and history

All signed-in contributors and curators can search and listen to published
recordings and leave comments. Comments notify the voice owner and link to the
recording, associated request and history. Users have an in-app notification
inbox with read/unread state. Notify owners of review decisions, publication,
unpublication, processing failures requiring action, and removal/closure updates.
For OpenSLR imports without an account owner, route feedback to an assigned
curator. Decide the visibility of discussion versus private operational notes.

Curator review and needs-attention screens show processing, review, publication
and replacement status. Admin screens show safe operational status and
diagnostic references without granting access to private audio. Keep history and
notify the owner when a new take or operational action changes their recording.

**Failures and reports.** There is no automatic retry. If processing or upload
fails, the contributor sees a plain message and records again. Every screen has
a **Report a problem or suggestion** button that opens a short form (what happened,
optional note) and sends the admin the error, take or request ID, browser and
app version, and time. The contributor can add a suggestion without an error.
Reports are visible to admins without opening audio, can be marked handled, and
repeated failures for the same person or request are grouped so a consistent
fault stands out. Report text may contain personal details: keep it
access-controlled, apply the retention rule in §7, and never put it in public
metadata.

## 7. Volunteer agreement and account closure

Goal: let Win Metta use each recording as widely as the law and the volunteer's
informed consent allow, for the long term, without asking again. Before
submitting, volunteers must explicitly accept a Win Metta recording release,
shown in English and Burmese (Burmese reviewed by native readers), and must be at
least 18 years old. Record the exact agreement version and acceptance time with
each take. Drafting principles:

* **Broad grant.** A perpetual, worldwide, royalty-free, non-exclusive licence
  to Win Metta, with the right to sublicense, to record, store, edit (trim,
  normalize, filter, convert, excerpt, combine), reproduce, distribute, publicly
  perform and make available the recording, and to create and share adaptations.
  Uses include any educational, religious-education, charitable and
  non-commercial purpose of Win Metta and of partner organizations and
  individuals it chooses: Win Metta's apps and website, dictionaries, language
  and Pāḷi study tools, other organizations' teaching tools, and archives.
* **Lessons and Burmese dictation are in the required licence.** Decided
  2026-12-06. Using recordings in Win Metta's lessons, and to train and test
  speech recognition and voice dictation for Burmese in Win Metta's own tools,
  needs no tick: it is part of what every volunteer accepts, and the agreement
  says so plainly, including that a trained model cannot have one person's
  recordings taken out of it. The optional model-training choice is for other
  speech or language models, including ones built with partners, beyond those
  tools; it does not say whether a model may be released openly. Because
  dictation is not a tick, the take's recorded agreement version is what shows
  which required uses applied (the full English and Burmese text of each version
  is stored with it as Markdown, decided 2026-12-06, and an admin publishes
  both; the app shows it as formatted text, never as raw HTML), so a
  change to this wording needs a new agreement version and everyone accepts
  again. Counsel reviews the wording (§12): in particular whether dictation
  tools shared with partners or released openly are covered.
* **Not public by default; public release is a choice.** Decided 2026-12-06. The
  required licence does not make a recording public: Win Metta and its partners
  use it in apps, tools and archives. The volunteer may separately tick "Win
  Metta may publish my recordings for the public under Creative Commons BY-NC
  4.0" (anyone may copy and use them for non-commercial purposes, with credit to
  Win Metta). The agreement says plainly that public audio can be copied and
  cannot be recalled from copies already made. Every recording stays in
  private storage (§10). Public release is not part of the pilot: it may happen
  later as a batch release of only the recordings with that choice, once there is
  enough data to be worth releasing (§9). The choice is stored with each take
  when it is sent (a consent snapshot), and any use of a recording first checks
  that exact choice. A volunteer may change their choices later; a change
  applies only to recordings sent after it, and recordings already sent keep the
  choices they were sent with (decided 2026-12-06). Unticking does not remove
  earlier recordings: that is a removal request, handled below. The agreement
  and the Agreement and choices screen say so. CC BY is the alternative if broader
  reuse is wanted.
* **Survives account closure.** The licence does not end when the volunteer
  closes their account, stops volunteering, or withdraws consent for future
  recordings. Removal is handled as described below, not automatically.
* **Waivers and promises.** The volunteer confirms the recording is their own
  voice, that they are an adult, and that to their knowledge it contains no
  third party's copyrighted material (the recited texts are expected to be
  public-domain scripture, and any exception is flagged). They agree not to
  claim payment, and consent to the use of their voice and, only if they choose,
  their name or chosen credit. They waive claims about moral rights and
  publicity rights to the extent the law allows. Win Metta may use the recordings
  without crediting the volunteer where credit is impractical.
* **Credit choice.** The volunteer picks credit by name, a chosen display
  name, or anonymous, and can change it for future publications.
* **Commercial and other uses.** Win Metta stays a nonprofit, and the licence is
  broad enough that Win Metta may recover costs (for example for a book or app
  sold at cost) but does not sell the audio as a product. Any wider commercial
  grant would require counsel review and a decision under §12.
* **Machine learning, voice synthesis and datasets.** Using a person's voice to
  train speech models, clone or synthesize a voice, or release a downloadable
  dataset is a distinct and sensitive use. It is offered as **separate,
  unticked, plainly worded choices** in the same agreement, each recorded
  separately, with the volunteer free to say no and still volunteer. Folding
  these into one broad tick-box would be weaker legally (consent must be
  informed and specific), is more likely to be challenged in court or by
  regulators, and could cost volunteers' trust. A consent given to a choice is
  the only authority for that use; do not infer it from the broad grant.
* **Other terms.** Plain statements of what Win Metta does with account and
  contact data, a contact route for concerns, no warranty about the audio, a
  California governing law and venue clause suited to a nonprofit that works
  across countries, and a promise to keep a copy of the agreement the volunteer
  accepted.

This policy is **proposed, not legal advice, and no wording guarantees that a
licence is irrevocable or enforceable everywhere**. A licence this broad over a
person's voice raises questions that counsel must answer before any real
volunteer participates: California and federal law on rights of publicity and
recordings of voices; whether voice recordings count as sensitive or biometric
personal information (for example under the CCPA, and under Illinois BIPA if
volunteers live there); privacy and consumer-protection law in Myanmar and in
the places volunteers live; limits on moral-rights and publicity waivers;
whether a perpetual, sublicensable grant is enforceable and fair for volunteers
without payment; and whether an open licence is compatible with the other
grants. Ask teachers and monastic speakers about their own norms on credit and
recording before inviting them. Existing recordings, if any, remain governed by
the agreement under which they were provided; do not silently apply broader terms
retroactively. Decide how pending and unapproved takes are treated at closure,
how long evidence and reports are retained, and the process and targets for
exceptional removal requests.

Account closure disables sign-in and revokes sessions. It does not automatically
withdraw recordings covered by the release. Show the effects, public credit,
retained agreement evidence and optional contact for updates before confirmation.
Admin tracks closure and data handling without automatically receiving audio
access. Former contributors retain a contact route to raise a removal or privacy
concern; verify identity proportionately and assess each case against the release
and applicable obligations. If removal is warranted, block processing/publication,
withdraw public audio, delete private copies as required, track backup retention,
and notify the requester where possible. Backups restored before expiry must
reapply closures and withdrawals before reopening service. Retain only justified,
access-controlled records according to the final policy.

## 8. OpenSLR import

Import OpenSLR SLR80 using a separate curated script, not an external-source area
in the web app. The supplied transcript index contains a file ID and Burmese
transcript per tab-separated row. Select and import whole sentence recordings as
private takes, preserving original file ID, transcript, source URL, copyright,
license, modifications and provenance. A curator reviews each take; the same
approval threshold and publication workflow apply. Imported recordings have no
Win Metta speaker account and do not use the volunteer agreement.

SLR80 is [CC BY-SA 4.0](https://openslr.trmal.net/80/). Preserve and display
appropriate attribution, license link and changes in the public catalog and
consuming apps; determine applicable share-alike obligations for adaptations.
Do not assume sentence fragments are suitable standalone word or letter audio.
OpenSLR's open license and source copies cannot be revoked by Win Metta.

## 9. Public catalog and consumer contract

**Deferred; not part of the pilot.** Decided 2026-12-06. All recordings stay in
private S3 and Win Metta's own apps read them through signed, authorized access.
There is no public bucket, CDN or public catalog in the pilot. If Win Metta later
decides to release audio to the public, once there is enough data, it does so as
a batch: export only approved recordings whose consent snapshot has public
release ticked (§7), with their licence and credit, to a separate location.
Nothing already private is made public in place. The rest of this section
describes the contract such a release, or a consumer API, would need. Expose
published audio only, without sign-in. "Published" means approved
recordings whose volunteer ticked public release (§7); other approved
recordings are used only by Win Metta's own apps and partners, never in a
public release. Support discovery by spoken
language and written text, returning potentially multiple targets with context,
tradition, IDs and public recordings. Also support retrieval by stable target ID.
Recordings have separate IDs; the API returns public attribution and license
information where applicable. The exact endpoint shapes, versioning and cache
contract remain design decisions.

Consumers must handle empty results, removed audio and stale cached responses.
When a target's intended sound changes, make a new target ID; a supersession link
is a suggestion for human review, not automatic substitution. An optional
cursor-based change feed may let consumers refresh changes; define retention,
pagination and a consistent snapshot/cursor recovery path before offering it.
Webhooks are deferred. Decide cache lifetimes, invalidation, withdrawal targets,
consumer responsibilities and whether static catalog files or a live API best
support those guarantees. Do not claim to recall copies already downloaded.

## 10. Proposed architecture and operations

Candidate architecture (a web app for Chromium browsers, §4): static web
frontend behind a CDN; API Gateway and Lambda for private API and Better Auth;
DynamoDB for identity/session and application metadata; private S3 for all originals,
candidates and approved recordings (no public bucket or CDN in the pilot; a later
public release is a batch export, §9); SQS and a separate FFmpeg Lambda for
processing; and a transactional email service. Use
same-origin routing where practical. Enforce server-side authorization and
invitation checks, safe sessions, secure cookies, CSRF/origin protections,
restricted IAM, encryption and secret management.

Review queues are DynamoDB-backed application views, not SQS queues. For the
pilot, keep failure handling deliberately simple: a failed processing or upload
step marks the take **failed**, tells the contributor to record again, and files
an error report for the admin (§6). There is no automatic retry, claim system or
dead-letter handling. SQS can still deliver a message twice, so use conditional
status changes so a duplicate cannot register a second candidate or publication
event. Object storage and the database do not share a transaction: write the
database record last, and let a periodic cleanup find and remove orphaned objects
and failed takes. Handle removal races by checking the take's current status
before publishing. Monitor error reports, backup health and spending. Billing
alerts are not spending caps. Add retries only if reports show failures that
re-recording does not solve.

This is a design candidate, not a final infrastructure selection. Confirm actual
AWS costs, database and adapter behavior, audio formats, privacy rules, CDNs,
availability and operations before implementation. Follow Win Metta account
verification and obtain explicit approval before cloud writes or production
changes. No secrets or personal records belong in the public repository.

## 11. Staged implementation and acceptance

1. **Foundation and agreements:** settle scope, source rights, release and
   retention policy; define role permissions, public API and quality standards;
   choose repository ownership and operating model. The President arranges
   counsel review of the agreement and recruits Burmese interface reviewers.
   Counsel and native Burmese readers review the agreement before real
   volunteers participate. Follow §1 for native-reader review of Burmese
   interface strings and keep unreviewed strings out of the build.
2. **Authentication evaluation:** locally test pinned Better Auth and BjornTech
   adapter with synthetic accounts, DynamoDB Local and email capture. Check
   invitation enforcement, Google/email linking, one-time magic-link races,
   session expiry, disabling and immediate role changes. A first local spike is
   in `spikes/auth-eval` (results and open findings in its README). Verify real
   AWS behavior separately in an isolated test environment after cloud-write
   approval. Do not use real accounts until security and operational review
   passes.
3. **Private recording workflow:** implement targets, requests, assignment and
   claiming, browser recording, curator self-voice upload, private storage,
   agreement records and histories. Test Chrome and other Chromium browsers on
   computers and Android, the unsupported-browser page, the microphone
   permission flow, slow connections and failed uploads that ask the contributor
   to record again. The browser recorder core
   is built in `apps/web` and a local API (requests, claiming, agreement
   acceptance, upload, reports) in `apps/api`; real auth, database and object
   storage are not.
4. **Processing and decisions:** add normalization candidates, failed-take
   handling, the report form, curator feedback, one-approval publication with the
   self-approval setting, and quality unpublication. Test candidate switching,
   duplicate queue messages, worker failures, removal races, the report flow and
   playback quality with qualified speakers.
5. **Catalog and import (deferred; public parts only if a public release is
   decided, §9):** add public lookup by text/language and stable ID,
   provenance and attribution; import a small reviewed SLR80 sample using a
   script. Test caches, unpublication and consumer behavior on unavailable
   recordings before any live integration.
6. **Pilot and operations:** after approval and provisioning, onboard a small
   group of volunteers, exercise account closure and concerns, measure audio
   quality, accessibility, cost and operational burden, and address gaps. MLR
   and dictionary integrations are later work, not pilot acceptance criteria.

## 12. Open decisions

Decided 2026-12-17: the President owns arranging counsel review and recruiting
Burmese interface reviewers. Either the President or the IT Lead can resolve
the remaining decisions without board approval.

* Final agreement, jurisdiction review, account closure, individual removal and
  exceptional-request policies, including already-submitted and pending audio.
* Exact roles' ability to view private takes, comment visibility, and notification
  routing for external imports and account closures.
* When to return to two distinct approvers and no self-approval, and the
  quality measures (such as spot checks by a second curator) used until then.
* The public licence for volunteer recordings, which optional machine-learning,
  voice-synthesis and dataset choices to offer, and how a recording under a
  share-alike source licence is shown beside them. Decided 2026-12-06: the
  agreement screen states plainly what the required licence covers (Win Metta's
  apps and tools, partners' teaching tools and archives, kept private, credit as
  chosen, no payment) and that nothing more is used without a tick; public
  release under CC BY-NC 4.0 is a fourth, separate, unticked choice. Open for
  counsel: a CC licence does not forbid others training models on a publicly
  released recording, so the public-release wording must say so, and the custom
  Win Metta licence in the required part still has to be drafted.
* Report retention, who may read reports, and the volunteer-facing wording of the
  report form in English and Burmese.
* Burmese interface review order and Burmese font and rendering checks.
* Audio processing presets, loudness targets, supported formats, limits and
  curator acceptance checks, especially for very short sounds.
* Source license verification and exact attribution display for each import.
* Public catalog implementation, change feed need, retention, cache/withdrawal
  target and how consumers discover and handle changes.
* Authentication adapter evaluation, secure linking, database design, actual
  cost estimate, backups, alert thresholds and incident recovery.
* Whether a future paid contributor model or a manager upload on another
  speaker's behalf should be supported; neither is part of this volunteer pilot.
