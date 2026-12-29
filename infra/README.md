# infra

The Pulumi program for the recording service, in `us-east-1`. **Nothing has been
applied.** Every change to AWS needs approval first; the steps are in the private
operations repository (`winmetta/winmetta-platform-private`, access on request).

## What it defines

| File         | Resources                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `storage.ts` | Private web and recordings buckets (versioned, encrypted, TLS only), app and sign-in DynamoDB tables     |
| `api.ts`     | The ARM Lambda, its role and log group, an IAM-authenticated function URL, error and throttle alarms     |
| `edge.ts`    | CloudFront in front of the web bucket and, at `/api/*`, the function; certificate and DNS records        |
| `email.ts`   | SES domain identity with DKIM, MAIL FROM, SPF and DMARC records; bounces and complaints go to the alerts |
| `ops.ts`     | The alert topic, and in `production` a $10 monthly budget on the `component=recording` tag               |
| `roles.ts`   | In `production`, GitHub OIDC roles to deploy code and to preview, with no stored keys                    |

## Stacks

- `production`: `record.app.winmetta.org`. Buckets and tables are protected.
- `test`: `record-test.app.winmetta.org`, for synthetic data. It can be
  destroyed, with its buckets' contents.

Both put their records in the `app.winmetta.org` zone, which the website's stack
owns.

## Check it without AWS

```bash
npm ci
npm run build --prefix ../apps/api
npm run typecheck
npm test
```

`just test infra` does the build and the tests. The tests use Pulumi mocks.

## Preview

`pulumi preview` reads AWS and changes nothing. It needs a signed-in AWS profile,
a Pulumi state backend and a built API bundle. The stacks do not exist yet:
creating one writes to the shared state bucket, so it is an approved step.

## Settings

Stack config, all optional:

- `concurrency`: Lambda instances at once, default 5; 0 stops the API.
- `domain`, `zoneName`, `replyTo`: see `settings.ts`.
- `githubSubjectPrefix`, `stateBucketName`: see `roles.ts`.

`BOOTSTRAP_ADMIN_EMAIL` is read from the shell that runs `pulumi up`, so a
personal address is never committed. It is a secret value in the state, so a
preview does not print it. Running again without it removes it.

## Not in the program

- The auth secret: an SSM SecureString at
  `/winmetta/recording/<stack>/auth-secret`, set by hand. The function cannot
  start without it.
- Alert subscriptions: added by hand to the alert topic.
- SES production access: requested from AWS. Until then, mail reaches verified
  addresses only.
- Publishing the web app, which the deploy workflow does.

## GitHub workflows

| Workflow             | Runs                                             | On when                       |
| -------------------- | ------------------------------------------------ | ----------------------------- |
| `deploy.yml`         | After CI passes on `main`, or by hand with a ref | `RECORDING_DEPLOY` is `true`  |
| `pulumi-preview.yml` | On pull requests that change `infra/` or the API | `RECORDING_PREVIEW` is `true` |

The deploy workflow updates the API code and the web app of the `production`
stack only. It never runs `pulumi up`, so merge and apply a change to the
infrastructure before merging code that needs it. `pulumi up` also uploads the
API bundle built in its checkout, so run it from an up-to-date `main`.

### One-time setup

Each step changes repository settings or AWS, so get approval first. The order
matters.

1. Create the GitHub environment `production` and limit its deployment branches
   to `main`. Do this **before applying the stack**: the deploy role trusts that
   environment, and without the limit any branch could use it.
2. Apply the `production` stack and commit the `Pulumi.production.yaml` that
   creating it writes, which the preview needs.
3. Set the repository secret `AWS_ACCOUNT_ID`. It is a secret so that GitHub
   masks it in this public repository's logs.
4. Set the `production` environment variable `CLOUDFRONT_DISTRIBUTION_ID` to the
   stack's `distributionId` output.
5. Set the repository variables `RECORDING_DEPLOY` and `RECORDING_PREVIEW` to
   `true`, then run the deploy workflow by hand once.
