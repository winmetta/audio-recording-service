/**
 * Message keys with a locale registry. Only English exists so far: Burmese
 * strings need review by native readers before they ship (proposal §7), so
 * none are written here yet. To add one: add its code to `locales`, a complete
 * catalog to `messages` and its own name to `localeNames` (the type checker
 * rejects a missing key), once native readers have reviewed it.
 */
export const locales = ["en"] as const;
export type Locale = (typeof locales)[number];

export const messages = {
  en: {
    "language.label": "Language",
    "signin.title": "Sign in",
    "signin.intro":
      "Enter the email address your invitation was sent to. We will email you a one-time sign-in link.",
    "signin.email": "Email address",
    "signin.send": "Email me a link",
    "signin.sent":
      "If this address has been invited, a sign-in link is on its way. Open it on this device. It works once and expires in a few minutes.",
    "signin.too-many":
      "Too many tries. Please wait a few minutes and try again.",
    "signin.failed": "The link could not be requested. Please try again.",
    "signin.email-placeholder": "name@example.com",
    "signin.help":
      "Check that you typed the email address your invitation was sent to. Not invited yet?",
    "signin.contact": "Contact Win Metta",
    "signin.sent-to": "Link sent to",
    "signin.different": "Use a different address",
    "signin.resend": "Send the link again",
    "signin.resend-wait": "You can ask for another link in a moment.",
    "signin.out": "Sign out",
    "signin.out-failed":
      "Could not sign out. You may still be signed in. Please try again.",
    "home.attention": "Needs your attention",
    "home.mine": "Your recordings",
    "home.available": "Available to record",
    "home.none-mine": "You have no recordings to make right now.",
    "home.none-available": "There is nothing open to claim right now.",
    "home.greeting": "Thank you for recording for Win Metta.",
    "home.loading": "Loading your requests…",
    "home.load-failed": "The list could not be loaded.",
    "home.retry": "Try again",
    "home.none-anywhere": "New requests appear here when a curator opens them.",
    "home.record": "Record",
    "home.claim": "Claim",
    "home.claim-failed":
      "That one could not be claimed (someone may have just taken it). The list has been refreshed.",
    "home.instructions": "Instructions",
    "home.back": "Back to the list",
    "home.submissions": "Recordings you sent",
    "home.submissions-failed":
      "Your sent recordings could not be loaded. Please reload the page.",
    "home.status-submitted": "Waiting for review",
    "home.status-approved": "Approved. Thank you.",
    "home.status-needs-retake": "Please record this again",
    "home.status-replaced": "Sent back, and you have recorded it again",
    "home.curator-note": "Note from the curator",
    "home.record-again": "Record again",
    "home.sent-on": "Sent",
    "take.thanks": "Thank you. Your recording was sent.",
    "take.failed": "The recording could not be sent. Please record it again.",
    "take.not-assigned": "This recording is not assigned to you.",
    "take.too-large":
      "The recording is too large. Please record a shorter one.",
    "take.sending": "Sending…",
    "take.leave":
      "Leave this recording? It has not been sent and will be lost.",
    "agreement.title": "Before you record",
    "agreement.draft":
      "Draft: this wording has not been reviewed by counsel or by Burmese readers. Do not use it with real volunteers.",
    "agreement.uses-title": "What you agree to by accepting",
    "agreement.text-language": "Read the agreement in",
    "agreement.uses-not":
      "Without a tick below, Win Metta will not publish your recordings for the public, use them to train other speech or language models, make synthetic voices, or release them in datasets.",
    "agreement.age": "I confirm that I am 18 or older.",
    "agreement.credit": "How should we credit you?",
    "agreement.credit.anonymous": "Anonymously",
    "agreement.credit.name": "With my name",
    "agreement.credit.display-name": "With a display name",
    "agreement.display-name": "Display name",
    "agreement.optional": "Optional. Leave unticked if you do not agree.",
    "agreement.optional-later":
      "You can change these later under Agreement and choices in the account menu. A change applies only to recordings you send after it. Recordings already sent keep the choices they had.",
    "agreement.model-training":
      "Win Metta may also use my recordings to train other speech or language models, including with partners, beyond Win Metta's own dictation tools.",
    "agreement.voice-synthesis":
      "Win Metta may use my recordings to make synthetic voices.",
    "agreement.dataset-release":
      "Win Metta may release my recordings in public datasets.",
    "agreement.public-release":
      "Win Metta may publish my recordings for the public under the Creative Commons BY-NC 4.0 licence: anyone may copy and use them for non-commercial purposes with credit to Win Metta. Public audio cannot be taken back from copies already made.",
    "agreement.accept": "Accept and continue",
    "agreement.none": "Recording is not open yet: no agreement is published.",
    "agreement.failed": "That could not be saved. Please try again.",
    "agreement.changed":
      "The agreement was updated. Please read and accept it again.",
    "agreement.changed-take":
      "The agreement was updated, so your recording was not sent. Please accept it again, then record again.",
    "nav.record": "Record",
    "nav.manage": "Manage requests",
    "manage.title": "Manage requests",
    "manage.requests": "Requests",
    "manage.cancel": "Cancel",
    "manage.none":
      "There are no requests yet. Create a target, then a request.",
    "manage.load-failed": "This could not be loaded. Please reload the page.",
    "manage.save-failed":
      "That could not be saved. Please check it and try again.",
    "manage.target": "Target",
    "manage.speakers": "Speakers wanted",
    "manage.claimed": "claimed",
    "manage.open": "Open to claim",
    "manage.closed": "Not open",
    "manage.version": "Instructions, version",
    "manage.history": "Earlier versions",
    "manage.claims": "Claims",
    "manage.no-claims": "Nobody has claimed this yet.",
    "manage.release": "Release",
    "manage.new-instructions":
      "New instructions (keeps the old ones in the history)",
    "manage.save-instructions": "Save new version",
    "manage.new-target": "New target",
    "manage.spoken": "Spoken language",
    "manage.written-form": "Written form",
    "manage.form-text": "Text",
    "manage.form-language": "Language",
    "manage.form-script": "Script",
    "manage.add-form": "Add another written form",
    "manage.remove-form": "Remove this form",
    "manage.context": "Pronunciation and context",
    "manage.tradition": "Tradition (optional)",
    "manage.create-target": "Create target",
    "manage.new-request": "New request",
    "manage.pick-target": "Choose a target",
    "manage.instructions": "Instructions for the contributor",
    "manage.desired": "How many speakers",
    "manage.open-label": "Open for any contributor to claim",
    "manage.create-request": "Create request",
    "manage.no-targets": "Create a target first.",
    "nav.admin": "Admin",
    "nav.review": "Review",
    "review.title": "Review recordings",
    "review.none": "No recordings are waiting for review.",
    "review.load-failed": "This could not be loaded. Please reload the page.",
    "review.failed": "That could not be saved. Please try again.",
    "review.already-decided":
      "Another curator has already decided on this recording.",
    "review.instructions": "Instructions given (version",
    "review.from": "From",
    "review.length": "Length",
    "review.seconds": "s",
    "review.source-file": "uploaded file",
    "review.source-recorder": "browser recorder",
    "review.listen": "Listen to the original",
    "review.approve": "Approve",
    "review.saved": "Saved.",
    "review.waiting": "Recordings waiting:",
    "review.send-note": "Send note",
    "review.cancel": "Cancel",
    "review.retake": "Ask for another take",
    "review.note": "Why another take? The contributor will read this.",
    "review.unknown-request": "(request no longer listed)",
    "admin.title": "Admin",
    "admin.load-failed": "This could not be loaded.",
    "admin.loading": "Loading…",
    "admin.sections": "Admin sections",
    "admin.no-audio":
      "Admins do not have access to recordings. Curators hear and review them.",
    "admin.agreement-new": "Publish a new version",
    "admin.save-failed":
      "That could not be saved. Please check it and try again.",
    "admin.invitations": "Invitations",
    "admin.invite-note":
      "An invitation lets that address ask for a sign-in link. Nothing is emailed yet: tell the person to open the app and enter their address.",
    "admin.invite-email": "Email address",
    "admin.invite-role": "Role",
    "admin.invite-days": "Valid for (days)",
    "admin.invite-send": "Invite",
    "admin.invite-none": "No invitations yet.",
    "admin.invite-cancel": "Cancel invitation",
    "admin.invite-pending": "Waiting",
    "admin.invite-used": "Used",
    "admin.invite-cancelled": "Cancelled",
    "admin.invite-expired": "Expired",
    "admin.invite-expires": "Expires",
    "role.contributor": "Contributor",
    "role.curator": "Curator",
    "role.admin": "Admin",
    "admin.reports": "Reports",
    "admin.reports-none": "No open reports.",
    "admin.reports-groups": "Repeated problems",
    "admin.group-user": "Same person",
    "admin.group-request": "Same request",
    "admin.group-count": "reports",
    "admin.report-problem": "Problem",
    "admin.report-suggestion": "Suggestion",
    "admin.report-handled": "Mark as handled",
    "admin.agreement": "Agreement",
    "admin.agreement-current": "Current version",
    "admin.agreement-none": "No agreement has been published yet.",
    "admin.agreement-version": "New version",
    "admin.agreement-en": "English agreement text",
    "admin.agreement-my": "Myanmar agreement text",
    "admin.agreement-text-hint":
      "Write in Markdown: a blank line starts a new paragraph, - starts a list item, **bold** and [link](https://example.org) work. Write Myanmar in Unicode, not Zawgyi.",
    "admin.agreement-my-missing":
      "The Myanmar text must be written in Myanmar script.",
    "admin.agreement-warning":
      "Publishing a new version means everyone must accept the agreement again before their next recording.",
    "admin.agreement-same-version":
      "That is the current version. Use a new version name, or nobody will be asked to accept again.",
    "admin.agreement-confirm": "I understand",
    "admin.agreement-publish": "Publish",
    "lang.pi": "Pāḷi",
    "lang.my": "Burmese",
    "lang.en": "English",
    "script.Latn": "Latin",
    "script.Mymr": "Myanmar",
    "app.title": "Win Metta Recording",
    "app.skip": "Skip to content",
    "account.menu": "Account",
    "account.signed-in-as": "Signed in as",
    "account.profile": "Profile",
    "account.choices": "Agreement and choices",
    "names.title": "Profile",
    "names.full-name": "Full name",
    "names.user-name": "User name",
    "names.user-name-rules":
      "3 to 30 characters: English letters, numbers, dot, hyphen and underscore.",
    "names.visibility":
      "Curators and admins can see your user name. A name that others recognize can reveal who you are. You can keep the one we gave you.",
    "names.user-name-free": "That name is available.",
    "names.user-name-invalid": "That name does not follow the rules below.",
    "names.user-name-reserved": "That name is reserved. Please choose another.",
    "names.user-name-taken": "That name is taken.",
    "names.try": "Try:",
    "names.email": "Email address",
    "names.email-fixed": "Your sign-in email cannot be changed here.",
    "names.save": "Save",
    "names.saved": "Your profile is saved.",
    "names.back": "Back",
    "names.load-failed": "Your profile could not be loaded.",
    "profile.title": "Agreement and choices",
    "profile.version": "Agreement version you accepted",
    "profile.change-title": "Your choices",
    "profile.intro":
      "You can change how you are credited and which optional uses you agree to. A change applies only to recordings you send after it. Recordings you have already sent keep the choices they had when you sent them, so unticking a choice does not take those back. To ask for a recording to be removed, contact Win Metta.",
    "profile.not-accepted":
      "You have not accepted the agreement yet. You will be asked when you open a recording request.",
    "profile.none": "No agreement is published yet.",
    "profile.save": "Save choices",
    "profile.saved": "Saved. This applies to recordings you send from now on.",
    "profile.failed": "That could not be saved. Please try again.",
    "admin.uses": "Permitted uses",
    "admin.uses-intro":
      "Approved recordings whose volunteer ticked each choice when sending them. Counts only: nothing is exported from here, and any export or training step must use the same check.",
    "admin.uses-approved": "Approved recordings",
    "admin.uses-model-training": "Train other speech or language models",
    "admin.uses-voice-synthesis": "Make synthetic voices",
    "admin.uses-dataset-release": "Release in public datasets",
    "admin.uses-public-release": "Publish under CC BY-NC 4.0",
    "footer.site": "app.winmetta.org",
    "recorder.target": "Please say",
    "recorder.allowMic": "Allow microphone",
    "recorder.record": "Record",
    "recorder.stop": "Stop",
    "recorder.retake": "Record again",
    "recorder.submit": "Submit recording",
    "recorder.requesting": "Waiting for microphone permission…",
    "recorder.recording": "Recording…",
    "recorder.level": "Input level",
    "recorder.level-quiet": "Quiet",
    "recorder.level-good": "Good",
    "recorder.level-loud": "Too loud",
    "recorder.recorded":
      "Listen to your recording, then submit it or record again.",
    "recorder.processingWarning":
      "Your browser kept some sound processing on (echo cancellation, gain or noise suppression). The recording may sound slightly different. Please tell us if it sounds wrong.",
    "error.denied":
      "The microphone is blocked for this page. To allow it in Chrome:",
    "error.denied-1":
      "Click the icon at the left of the address bar (a lock or two sliders).",
    "error.denied-2": "Choose Site settings.",
    "error.denied-3": "Next to Microphone, choose Allow.",
    "error.denied-4":
      "Reload this page, then press Allow microphone. You have not recorded anything yet, so nothing is lost.",
    "error.no-device": "No microphone was found. To fix it:",
    "error.no-device-1":
      "Plug in or switch on a microphone, or check that your computer's sound settings list one.",
    "error.no-device-2":
      "If you use a headset, check that it is connected and chosen as the input.",
    "error.no-device-3": "Press Allow microphone to try again.",
    "error.busy": "The microphone is in use by another app or tab. To free it:",
    "error.busy-1":
      "Close other apps and browser tabs that may be using the microphone, such as a call or another recording.",
    "error.busy-2": "Press Allow microphone to try again.",
    "error.other": "Something went wrong opening the microphone.",
    "error.too-short":
      "That was too short. Press Record and say the phrase again.",
    "error.recording-failed": "The recording failed. Please record again.",
    "unsupported.title": "Please open this page in Chrome",
    "unsupported.body":
      "Recording works in Google Chrome and other Chromium browsers (such as Edge or Brave) on a computer or Android phone. On an iPhone, please use a computer.",
    "unsupported.insecure-context":
      "This page must be opened over a secure (https) address.",
    "unsupported.copy": "Copy link",
    "unsupported.copied": "Link copied. Paste it into Chrome.",
    "report.open": "Report a problem or suggestion",
    "report.title": "Report a problem or suggestion",
    "report.kind": "What is it?",
    "report.kind.problem": "A problem",
    "report.kind.suggestion": "A suggestion",
    "report.message": "What happened, or what would help?",
    "report.send": "Send",
    "report.cancel": "Cancel",
    "report.thanks": "Thank you. The team has your message.",
    "report.failed": "The message could not be sent. Please try again.",
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type MessageKey = keyof (typeof messages)["en"];

/** Each language's own name, shown in the language control. */
export const localeNames = { en: "English" } as const satisfies Record<
  Locale,
  string
>;
