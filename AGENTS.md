# AGENTS.md: audio-recording-service

Read the workspace-root `AGENTS.md` (Win Metta organization rules) first. This
file only adds what is specific to this repository; where they differ, this file
wins.

## What this repo is

The proposed Win Metta audio recording service: invited volunteers record spoken
Burmese and Pāḷi in a Chromium-browser web app, curators review the audio, and
published recordings go into a shared catalog. The plan is
[docs/proposal.md](docs/proposal.md), and it is the source of truth. The code so
far is the local authentication spike in `spikes/auth-eval` the browser
recorder core in `apps/web` and a local API in `apps/api` (synthetic data, no
cloud, in-memory data, with Better Auth sign-in on an in-memory database).

## Rules

- **Public repo.** Never commit secrets, real volunteer or contributor data,
  recordings, emails or agreement evidence. Use synthetic data in fixtures.
- **Nothing is authorized yet.** The proposal does not authorize creating cloud
  resources, accounts or production changes. Ask before any cloud write, as the
  workspace rules require.
- **Burmese text is Unicode**, never Zawgyi. The volunteer agreement and any
  Burmese UI text need review by native readers.
- **Legal text is a proposal, not legal advice.** Do not present agreement
  wording as final until counsel has reviewed it (proposal §7).
- Operating procedures and internal organization details belong in the private
  repo `winmetta/winmetta-platform-private`, not here.
- Update the status line and the dated decisions in `docs/proposal.md`
  whenever a decision changes.
- Common tasks are recipes in the root `justfile` (`just` lists them). Keep a
  recipe in step with its npm script and with `.github/workflows/ci.yml`, and
  never add a recipe that changes cloud resources or live systems.
