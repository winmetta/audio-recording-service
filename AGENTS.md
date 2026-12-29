# AGENTS.md: audio-recording-service

Read the workspace-root `AGENTS.md` (Win Metta organization rules) first. This
file only adds what is specific to this repository; where they differ, this file
wins.

## What this repo is

The proposed Win Metta audio recording service: invited volunteers record spoken
Burmese and Pāḷi in a Chromium-browser web app, curators review the audio, and
published recordings go into a shared catalog. The private operations repo
maintains the plan and internal decisions (see the [proposal pointer](docs/proposal.md)).
The code so far is the AWS stack in `infra` (not applied), the local
authentication spike in `spikes/auth-eval`, the browser recorder core in
`apps/web` and a local API in `apps/api` (synthetic data, SQLite, private local
recordings and Better Auth sign-in).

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
- Keep the proposal, review decisions, approvals and operating procedures in
  `winmetta/winmetta-platform-private`. Update the private proposal's status and
  dated decisions whenever a decision changes.
- **Agents use their own ports for manual runs and integration checks.** The
  developer's servers run on web port 6020 and API port 6021, and `just stop`
  with no arguments stops listeners from this checkout there. An agent must
  never start anything on 6020 or 6021 or run a bare `just stop`. Use web port
  6023 and API port 6024 instead: `just dev-api 6024 6023`,
  `just dev-web 6023 6024`, and `just stop 6023 6024` when finished (and the
  browser at <http://localhost:6023>). The Playwright tests already use their
  own port (6022); the auth spike tests use a separate database on 6026
  (`just test-aws` uses 6026 too, and S3Mock on 6027). The developer's local
  AWS stand-ins (`just dev-standins`) use 6025 and 6028: never start or stop
  them; `just test-aws` covers the same code.
  If those ports are busy too, pick other free ones and pass
  them the same way. Never stop a process you did not start.
- Common tasks are recipes in the root `justfile` (`just` lists them). Keep a
  recipe in step with its npm script and with `.github/workflows/ci.yml`, and
  never add a recipe that changes cloud resources or live systems.
