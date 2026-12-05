# apps/web: recording web app

Stage 3 of [docs/proposal.md](../../docs/proposal.md), first slice: the browser
recorder core. A Vite, React and Tailwind single-page app for Chromium browsers.
There is no server yet, so nothing is uploaded or stored: the contributor can
record, listen, record again and send a report, and "Submit" is disabled.

## Run

```bash
cd apps/web
npm ci
npm run dev          # http://localhost:5173
npm test             # unit tests (Vitest, happy-dom)
npm run test:browser # real Chromium with a synthetic microphone (Playwright)
npm run build
```

Stop the dev server before finishing (Ctrl-C in its terminal).

## What is here

| Path | Purpose |
| --- | --- |
| `src/recorder/support.ts` | Feature detection (secure page, `getUserMedia`, `MediaRecorder`, WebM/Opus), the capture constraints and the check that speech processing really is off. |
| `src/recorder/recorder.ts` | The recording state machine: idle, requesting, ready, recording, recorded, error. No retries: a failure is an error state and the contributor records again. |
| `src/recorder/mic-errors.ts` | Maps microphone failures to denied, no device, busy or other. |
| `src/report/report.ts` | The "Report a problem or suggestion" message: kind, text, cause, app version, coarse browser and time. No audio, no account data. |
| `src/ui/` | The recorder panel, the "open this in Chrome" page and the report dialog. |
| `src/i18n/messages.ts` | Message keys and a locale registry. English only: Burmese strings wait for review by native readers. |
| `src/i18n/locale.ts`, `LocaleProvider.tsx` | The language setting: starts from the saved choice, else the browser's language, else English; sets the page `lang`; remembers the choice on the device. |
| `src/ui/LanguageSwitcher.tsx` | The language control in the header (also on the "open this in Chrome" page). It shows only when two or more languages are available. |

## Decisions in this slice

- Plain (not `exact`) constraints turn echo cancellation, automatic gain and noise
  suppression off, and the app checks what the browser actually applied. If a
  browser leaves one on, the app warns and still records.
- Support is detected by feature, not browser name. WebM/Opus is the one
  recording format, so Safari-family browsers (every browser on iPhone) see the
  "open this in Chrome" page.
- A take shorter than 300 ms or longer than 30 s is handled: too short is
  rejected, and recording stops at the maximum.
- Reports go to an in-memory sink until the API exists (`memoryReportSink` in
  `src/App.tsx`).
- The browser tests build the app in `test` mode and serve it with `vite preview`.
  Chromium runs with `--use-fake-device-for-media-stream`, so the real
  `MediaRecorder` produces real WebM/Opus. The first test checks the file starts
  with the WebM (EBML) magic number.
- `@playwright/test` is pinned to 1.65.0, not the newest 1.65.2, to match the
  Chromium build `winmetta-platform` already installs on a developer machine.
  Update it together with that repository.

- **Language setting.** Only a language with a complete catalog is ever offered,
  and the type checker rejects a catalog with a missing key, so a half-translated
  screen cannot ship. Switching keeps the page, the recording and any form text
  (the provider sits above the screens). With English alone the control is
  hidden. To add Burmese after native-reader review: add `my` to `locales`,
  `messages` and `localeNames`, then check the font, line breaking and a 375 px
  layout. Saving the choice with the account comes with sign-in.

## Not done yet

Requests and targets from a server, claiming, upload and private storage,
agreement acceptance, sign-in, the Burmese strings and font checks, and testing
on Android and with real microphones and phones.
