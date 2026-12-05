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
    "app.title": "Win Metta recording",
    "recorder.target": "Please say",
    "recorder.allowMic": "Allow microphone",
    "recorder.record": "Record",
    "recorder.stop": "Stop",
    "recorder.retake": "Record again",
    "recorder.submit": "Submit recording",
    "recorder.submitUnavailable": "Submitting is not available yet.",
    "recorder.requesting": "Waiting for microphone permission…",
    "recorder.recording": "Recording…",
    "recorder.recorded":
      "Listen to your recording, then submit it or record again.",
    "recorder.processingWarning":
      "Your browser kept some sound processing on (echo cancellation, gain or noise suppression). The recording may sound slightly different. Please tell us if it sounds wrong.",
    "error.denied":
      "The microphone is blocked. Click the lock or tune icon next to the address, allow the microphone for this site, then reload the page.",
    "error.no-device": "No microphone was found. Connect one and try again.",
    "error.busy":
      "The microphone is in use by another app or tab. Close it and try again.",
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
