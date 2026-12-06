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
- **Agents use their own ports for manual runs and integration checks.** The
  developer's servers run on web port 5173 and API port 8787, and `just stop`
  with no arguments kills whatever listens there. An agent must never start
  anything on 5173 or 8787 and must never run a bare `just stop`. Use web port
  5273 and API port 8887 instead: `just dev-api 8887 5273`,
  `just dev-web 5273 8887`, and `just stop 5273 8887` when finished (and the
  browser at <http://localhost:5273>). The Playwright tests already use their
  own port (5199). If those ports are busy too, pick other free ones and pass
  them the same way. Never stop a process you did not start.
- Common tasks are recipes in the root `justfile` (`just` lists them). Keep a
  recipe in step with its npm script and with `.github/workflows/ci.yml`, and
  never add a recipe that changes cloud resources or live systems.
