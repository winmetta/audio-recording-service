# audio-recording-service

A Win Metta recording web app and shared audio catalog. Its first use is
collecting spoken Burmese and Pāḷi from invited volunteers; other Win Metta apps
can later play the published audio.

**Status: proposal stage.** The app runs only on a developer's machine. There is
no deployed service and no cloud resource yet. The
[proposal pointer](docs/proposal.md) leads to the private plan and internal
decisions. The code so far is a local authentication spike in
[spikes/auth-eval](spikes/auth-eval/README.md), the browser recorder core in
[apps/web](apps/web/README.md) and a local API in
[apps/api](apps/api/README.md).

This repository is public. Never commit secrets, volunteer data, recordings or
real personal information; use synthetic data for tests and fixtures.

Part of the [winmetta](https://github.com/winmetta) organization. See the
[winmetta-platform](https://github.com/winmetta/winmetta-platform) repository for
the main site and its conventions.

## Common tasks

[`just`](https://just.systems) is installed by the org bootstrap
(`mise use -g just` otherwise). Run `just` to list every recipe, for example:

```bash
just install    # npm ci in apps/api, apps/web and spikes/auth-eval
just dev-web    # the app at http://localhost:6020 (open in Chrome)
just dev-web-stop # stop the web server (or Ctrl-C)
just dev-api-stop # stop the API (or Ctrl-C)
just dev-api            # API with real sign-in for the app; email shows at /inbox
just dev-api-no-auth    # API with header auth only, for curl checks (no sign-in)
just dev-standins       # DynamoDB Local and S3Mock for `just dev-api-aws`
just dev-api-aws        # the API on those instead of SQLite and local disk
just test-aws   # API tests on the AWS storage code, local stand-ins (needs Docker)
just check      # everything CI runs (needs Docker)
```
