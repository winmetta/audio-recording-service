# Task runner for audio-recording-service (https://just.systems; installed by the org bootstrap).
# Run `just` with no arguments to list every recipe. Recipes wrap the npm scripts in apps/api,
# apps/web and spikes/auth-eval and the checks CI runs; they run from the repo root whatever
# directory you call them from.
#
# Deliberately NOT here: anything that changes cloud resources or live systems. Those need
# explicit approval (see AGENTS.md).

set quiet

# Show this help (the default when you type `just`).
[private]
default:
    echo "audio-recording-service: common tasks"
    echo
    echo "Usage: just <recipe> [args]      Example: just test web"
    echo "       just --show <recipe>      Show what a recipe runs"
    echo
    just --list --unsorted --list-heading '' --list-prefix '  '

# ---------------------------------------------------------------- Setup

# Install locked dependencies for the API, the web app, the infrastructure code and the auth spike (npm ci). Safe to re-run.
[group('setup')]
install:
    cd apps/api && npm ci
    cd apps/web && npm ci
    cd infra && npm ci
    cd spikes/auth-eval && npm ci

# ---------------------------------------------------------------- Develop

# Start the web app (open it in Chrome) on web_port (default 6020; it fails instead of moving to another port); it forwards /api to the local API on api_port (default 6021, start `just dev-api` first). AGENTS: never use the default ports, pass others, e.g. `just dev-web 6023 6024`. Stop it with Ctrl-C.
[group('develop')]
dev-web web_port="6020" api_port="6021":
    cd apps/web && API_URL=http://127.0.0.1:{{ api_port }} npm run dev -- --port {{ web_port }} --strictPort --bypass-lock

# Start the local API on api_port (default 6021) with header-based dev auth only (no sign-in, no dev inbox) and persistent local SQLite data, for curl and API checks. The web app cannot sign in against it: use `just dev-api` for that. Local machines only. Stop it with Ctrl-C.
[group('develop')]
dev-api-no-auth api_port="6021":
    cd apps/api && PORT={{ api_port }} DEV_AUTH=1 npm run dev

# Start the local API with real Better Auth sign-in (persistent local SQLite data) on api_port (default 6021) for use with `just dev-web`, whose web_port (default 6020) it must match. Email goes to the dev inbox at http://localhost:<web_port>/inbox instead of being sent; any email address may sign in (as a contributor) and the first admin is admin@example.test. Local machines only. AGENTS: never use the default ports, e.g. `just dev-api 6024 6023`.
[group('develop')]
dev-api api_port="6021" web_port="6020":
    cd apps/api && PORT={{ api_port }} BETTER_AUTH_URL=http://localhost:{{ web_port }} WEB_ORIGIN=http://localhost:{{ web_port }} BETTER_AUTH_SECRET=local-dev-only-secret-local-dev-only-0001 BOOTSTRAP_ADMIN_EMAIL=admin@example.test BOOTSTRAP_CURATOR_EMAIL=curator@example.test npm run dev

# Like dev-api, but records, recordings and sign-in go to DynamoDB Local and S3Mock (start them with `just dev-standins`). Their data is in memory and is lost when they stop. No AWS account is used.
[group('develop')]
dev-api-aws api_port="6021" web_port="6020" dynamo_port="6025" s3_port="6028":
    STORAGE=aws-local DYNAMODB_ENDPOINT=http://127.0.0.1:{{ dynamo_port }} S3_ENDPOINT=http://127.0.0.1:{{ s3_port }} just dev-api {{ api_port }} {{ web_port }}

# Start the local AWS stand-ins for `just dev-api-aws` (ports 6025 and 6028). Needs Docker (Colima). Stop them with `just dev-standins-stop`.
[group('develop')]
dev-standins:
    cd apps/api && npm run dev-standins:start

# Stop the stand-ins started by `just dev-standins`; their data is discarded.
[group('develop')]
dev-standins-stop:
    cd apps/api && npm run dev-standins:stop

# Stop this checkout’s listeners on the given ports (default: the developer's own 6020 and 6021), with the npm, tsx or vite wrapper that started it. AGENTS: never run it with the defaults, because it would kill the developer's own servers; pass only the ports you started, e.g. `just stop 6023 6024`. Local machines only; it only signals processes, it changes nothing else.
[group('develop')]
stop *ports="6020 6021":
    #!/usr/bin/env bash
    set -euo pipefail
    found=0
    refused=0
    for port in {{ ports }}; do
      for pid in $(lsof -nP -tiTCP:"$port" -sTCP:LISTEN || true); do
        # Refuse listeners whose working directory is outside this checkout.
        cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
        case "$cwd" in
        "$PWD/apps/web" | "$PWD/apps/api") ;;
        *)
          echo "port $port: refusing to stop pid $pid outside this checkout" >&2
          refused=1; continue
          ;;
        esac
        command=$(ps -o command= -p "$pid")
        case "$cwd:$command" in
        "$PWD/apps/web:"*node*"/vite"* | "$PWD/apps/api:"*node*"src/server.ts"*) ;;
        *)
          echo "port $port: refusing to stop an unrecognized process (pid $pid)" >&2
          refused=1; continue
          ;;
        esac
        found=1
        # Also stop the npm/tsx/vite wrappers above the listener, or `tsx watch` stays behind.
        targets="$pid"
        parent=$(ps -o ppid= -p "$pid" | tr -d ' ')
        while [ -n "$parent" ] && [ "$parent" -gt 1 ] &&
          ps -o command= -p "$parent" | grep -E 'npm run dev|tsx|vite' >/dev/null; do
          targets="$parent $targets"
          parent=$(ps -o ppid= -p "$parent" | tr -d ' ')
        done
        echo "port $port: stopping $(ps -o command= -p "$pid" | cut -c1-60) (pid $pid)"
        # shellcheck disable=SC2086
        kill $targets 2>/dev/null || true
      done
    done
    [ "$found" = 1 ] || [ "$refused" = 1 ] || echo "nothing is listening on {{ ports }}"
    [ "$refused" = 0 ]

# Stop this checkout's web dev server on web_port (default 6020).
[group('develop')]
dev-web-stop web_port="6020":
    just stop {{ web_port }}

# Stop this checkout's API dev server on api_port (default 6021).
[group('develop')]
dev-api-stop api_port="6021":
    just stop {{ api_port }}

# Stop this checkout's no-auth API dev server on api_port (default 6021).
[group('develop')]
dev-api-no-auth-stop api_port="6021":
    just stop {{ api_port }}

# Bundle the API for Lambda into apps/api/dist.
[group('develop')]
build-api:
    cd apps/api && npm run build

# Build the web app for production into apps/web/dist.
[group('develop')]
build:
    cd apps/web && npm run build

# ---------------------------------------------------------------- Quality

# Type-check the API, the web app, the infrastructure code and the auth spike.
[group('quality')]
typecheck:
    cd apps/api && npm run typecheck
    cd apps/web && npm run typecheck
    cd infra && npm run typecheck
    cd spikes/auth-eval && npm run typecheck

# Run unit tests. Pass api, web, infra or spike to run one project; with no argument runs api and web (infra needs no AWS; the spike needs Docker: see `just spike-test`).
[group('quality')]
test project="":
    #!/usr/bin/env bash
    set -euo pipefail
    case "{{ project }}" in
      "")    (cd apps/api && npm test); (cd apps/web && npm test) ;;
      api)   cd apps/api && npm test ;;
      web)   cd apps/web && npm test ;;
      infra) just build-api && cd infra && npm test ;;
      spike) just spike-test ;;
      *)     echo "Unknown project '{{ project }}': use api, web, infra or spike." >&2; exit 2 ;;
    esac

# Run the API tests on the AWS storage code against DynamoDB Local (port 6026) and S3Mock (port 6027). Needs Docker (Colima); starts both containers and always stops them. No AWS account is used.
[group('quality')]
test-aws:
    #!/usr/bin/env bash
    set -euo pipefail
    cd apps/api
    # Never take over, then stop, stand-ins that someone else started.
    for name in ars-api-dynamodb ars-api-s3; do
      if docker container inspect "$name" >/dev/null 2>&1; then
        echo "$name already exists: stop it first (npm run standins:stop in apps/api)." >&2
        exit 1
      fi
    done
    trap 'npm run standins:stop >/dev/null 2>&1 || true' EXIT
    npm run standins:start
    for port in 6026 6027; do
      for _ in $(seq 1 60); do
        curl -s -o /dev/null "http://127.0.0.1:$port" && break
        sleep 1
      done
    done
    npm run test:aws

# Run the browser tests in real Chromium with a synthetic microphone (builds the app first).
[group('quality')]
test-browser:
    cd apps/web && npm run test:browser

# Run the auth spike's tests against DynamoDB Local. Needs Docker (Colima); starts the container and always stops it again.
[group('quality')]
spike-test:
    #!/usr/bin/env bash
    set -euo pipefail
    cd spikes/auth-eval
    export DYNAMODB_CONTAINER=ars-dynamodb-test DYNAMODB_PORT=6026
    export DYNAMODB_ENDPOINT=http://127.0.0.1:6026
    npm run db:start
    trap 'npm run db:stop >/dev/null 2>&1 || true' EXIT
    for _ in $(seq 1 30); do
      curl -s -o /dev/null http://127.0.0.1:6026 && break
      sleep 1
    done
    npm test

# Lint every Markdown file (markdownlint-cli2, rules in .markdownlint-cli2.jsonc).
[group('quality')]
lint:
    markdownlint-cli2 "**/*.md"

# Scan the working tree for secrets (gitleaks).
[group('quality')]
secrets:
    gitleaks dir . --redact --no-banner

# Everything CI runs, in order: lint, type-check, unit tests, spike tests, browser tests, secret scan. Needs Docker for the AWS stand-ins and the spike.
[group('quality')]
check: lint typecheck (test "api") (test "web") (test "infra") test-aws spike-test test-browser secrets

# ---------------------------------------------------------------- Auth spike database

# Start DynamoDB Local on 127.0.0.1:6025 for the auth spike (Docker). Stop it with `just db-stop`.
[group('spike')]
db-start:
    cd spikes/auth-eval && npm run db:start

# Stop DynamoDB Local.
[group('spike')]
db-stop:
    cd spikes/auth-eval && npm run db:stop
