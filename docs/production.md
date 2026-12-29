# Phase 12 release runbook

**Release order** — Rehearse on synthetic data, verify hosted staging, approve a maintenance window, protect the database, migrate once, deploy the backend, then distribute Flutter. The app checks the server environment before sending credentials. A server from an earlier phase lacks this handshake.

This repository prepares the commands. It does not create a Vercel deployment, change cloud settings, enable a backup schedule or contact an alert recipient on its own.

## 1. Rehearse locally

Use Node 24, npm, Bash, OpenSSL and PostgreSQL server and client binaries on `PATH`. Run as a regular user. On Apple Silicon with Homebrew libpq clients in `/opt/homebrew/opt/libpq/bin` and no server, run `npm run stage:tools:mac-arm64` after `npm ci` to add a project-local server. Use matching major versions of the PostgreSQL tools wherever possible.

```sh
npm ci
npm run security:check
npm audit --audit-level=high
npm test
npm run db:rehearse
npm run stage:local
```

The rehearsal clears inherited settings, copies selected source files into a private temporary directory and starts a password-protected cluster on loopback. It applies the first 16 migrations, inserts one synthetic score, backs up the database, upgrades it, then restores the previous schema and data into a different empty database. It checks that the score survives, the old name disappears after migration and the original row is recoverable. A second restore into the same database, a truncated archive and a stale backup check must all fail.

`npm run stage:local` repeats the drill, builds Next.js and serves [local staging](http://127.0.0.1:3400). The terminal shows the path to the temporary owner-only configuration for admin sign-in. Keep its contents private. There are no live AI or email keys, production records or seeded question sets. Create synthetic content in the admin UI. Stop with Ctrl+C to remove the cluster, temporary credentials and archives. See the [Android and iOS commands](../mobile/README.md#phase-12-staging).

For the unattended path, run `bash scripts/rehearse.sh --build`. It also checks the built server's health, environment, indexing and framing headers, anonymous monitoring denial, origin checks and authenticated monitoring. The [GitHub workflow](../.github/workflows/staging.yml) runs on pull requests and manual dispatch without deployment secrets. Review its first hosted run before requiring it in branch protection.

## 2. Prepare a hosted preview

1. Provision a **separate** PostgreSQL project with staging-only roles and no production access. Use synthetic records. Use separate email, OAuth, AI and Redis credentials if those integrations are needed. Restrict mail to controlled test inboxes. Never clone a database containing children's records into staging.
2. Assign a stable HTTPS preview origin. Scope [Vercel environment variables](https://vercel.com/docs/deployments/environments) to the trusted staging branch under Preview. Scope production secrets only to Production. Keep untrusted branches away from persistent credentials. Use access controls that allow the test devices and monitor to reach the API without redirects. Never embed deployment bypass tokens in Flutter.
3. Prepare an operator file outside the checkout, such as `/private/akq/staging.ops.env`, in a restricted directory. Use a private absolute path appropriate to the host. Use a regular file owned by the runner, mode `0600`, with literal `KEY=value` entries. Without `--file=...` the operations CLI reads the process environment. Use a clean checkout without local dotenv files for hosted builds. The disposable workflow already does this.
4. Use [the application settings](../.env.example) and the table below. Copy only the application settings to Vercel. Keep backup credentials on private infrastructure.

| Setting | Staging | Production |
| --- | --- | --- |
| `APP_ENV` | `staging` under Preview | `production` under Production |
| `NEXT_PUBLIC_SITE_URL` | Dedicated HTTPS origin, no trailing slash | `https://alpha-kids-quiz.vercel.app` |
| Database | `STAGING_DATABASE_URL` only | `PRISMA_DATABASE_URL` only |
| `DATABASE_TARGET_ID` | Verified staging connection fingerprint | Independently verified production fingerprint |
| `ADMIN_USERNAME` and `ADMIN_PASSWORD` | Unique test login | Private login, password at least 14 characters |
| `ADMIN_SESSION_SECRET`, `EDUCATOR_SESSION_SECRET`, `RATE_LIMIT_SECRET`, `MONITORING_TOKEN` | Independent random values at least 32 characters each | A separate set, stable across instances |
| `NEXT_PUBLIC_ENABLE_ANALYTICS`, `ENABLE_CRASH_REPORTS` | Leave both false | Default off pending privacy review |
| `RESEND_API_KEY` and `AUTH_EMAIL_FROM` | Optional isolated sender | Required, verified custom domain |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Optional test web client | Required for web sign-in only |
| `AI_PROVIDER` and matching API key | Optional isolated account | Required, select and check an available model |
| `NEXT_PUBLIC_PRIVACY_EMAIL` | Test contact | Required monitored public inbox |
| `APPLE_APP_ID_PREFIX`, `ANDROID_APP_LINK_SHA256` | Leave production links disabled | Check against store signing identities before distribution |

Use a direct PostgreSQL URL with a URL-encoded username and password, a database name, the public schema and `sslmode=require` for remote connections. Check provider support for migrations and `pg_dump`. Use least-privilege application, backup and migration roles. The build needs read access to migration history, the backup role needs complete read access, and only the migration runner needs schema-change privileges.

```sh
cfg=/private/akq/staging.ops.env
npm run ops -- target --file="$cfg"
# Compare the selected project, role and endpoint with the provider.
# Save the printed fingerprint as DATABASE_TARGET_ID in this role's settings.
npm run ops -- check --file="$cfg"
npm run ops -- plan --file="$cfg"
```

The fingerprint covers host, port, username and database. Password rotation preserves it. A different role or endpoint needs its own reviewed pin. Two URLs can point at the same underlying database. Enforce isolation with provider permissions as well. `check` validates configuration shape locally. It cannot confirm delivery, key validity or ownership. `plan` reads migration history and flags potentially destructive SQL. It rejects failed, missing or edited migrations and existing application tables without history. Resolve any mismatch manually. Review pending SQL and actual schema drift before proceeding.

## 3. Back up and recover

On a private runner use an encrypted disk for backups and temporary files. Add the following to the appropriate operator files.

- `BACKUP_DIR` is an absolute directory outside the checkout owned by the runner with mode `0700`. Use a filesystem supporting hard links.
- `BACKUP_KEY` is 32 random bytes encoded as 64 hexadecimal characters. Generate per environment with a secret manager, keep a recovery copy separately and retain old key versions for their archives. Never put it in Vercel, Flutter, Git, chat or job logs.
- A scheduled backup needs the environment, database URL, role-specific pin, directory and key. A verification job needs only the key. For a drill add `RESTORE_DATABASE_URL` pointing to a new empty, local database named `akq_restore_<suffix>`. Use a restricted recovery role and a trusted archive.

```sh
npm run ops -- backup --file=/private/akq/staging-backup.ops.env
archive=/private/akq/backups/REPLACE_WITH_PRINTED_FILENAME.akq
npm run ops -- verify --file=/private/akq/recovery.ops.env --archive="$archive"
npm run ops -- restore --file=/private/akq/recovery.ops.env --archive="$archive"
```

The tool streams a [custom PostgreSQL dump](https://www.postgresql.org/docs/current/app-pgdump.html) into an authenticated AES-256-GCM archive. It verifies authentication and the archive catalog before publishing it. Verification and recovery temporarily decrypt into a private directory. Inspect temporary storage after abnormal termination. [Recovery](https://www.postgresql.org/docs/current/app-pgrestore.html) runs in one transaction and omits ownership and grants. Preserve cluster roles, permissions, extensions, external media and deployment settings separately.

Before launch, assign a backup owner and agree on acceptable data loss and recovery time. Enable provider point-in-time recovery where available. Schedule daily encrypted dumps on an independent runner, copy completed archives to restricted off-site storage, monitor job failures and missing backups, and exercise a full restore regularly. A suggested starting point is a daily backup, a stale-backup alarm after 26 hours and a monthly drill. Record duration, validate migrations, representative counts and application behavior, then dispose of recovery data. Set expiration against the published retention and deletion policy. Reapply outstanding deletion requests before returning restored data to service.

### Example schedule for a private staging runner

The following is a template. Adapt the paths, Node and PostgreSQL toolchain, time zone and job supervision for your runner. Alert on a nonzero exit or a missed invocation. Use a separate backup directory for each database. The freshness job needs only `APP_ENV`, `BACKUP_DIR`, `BACKUP_KEY` and optionally `BACKUP_MAX_AGE_HOURS` (default 26). It checks the modification time of the newest completed archive by name, authenticates it and lists its catalog. Run this on the original backup volume or preserve timestamps when copying.

```cron
15 2 * * * cd /srv/alpha-kids-quiz && npm run ops -- backup --file=/etc/akq/staging-backup.ops.env
30 5 * * * cd /srv/alpha-kids-quiz && npm run ops -- verify-latest --file=/etc/akq/staging-verifier.ops.env
*/5 * * * * cd /srv/alpha-kids-quiz && npm run ops -- monitor --file=/etc/akq/staging-monitor.ops.env
```

## 4. Migrate and release

Review [Prisma's deployment workflow](https://docs.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production). Run one migration job at a time from the reviewed commit on a private runner. The migration role needs backup access and the backup settings above. The [privacy migration](../prisma/migrations/20261226000000_account_privacy/migration.sql) permanently removes old leaderboard names. Review the [operations](../prisma/migrations/20261228000000_operations/migration.sql) and [child safety](../prisma/migrations/20261229000000_child_safety/migration.sql) changes too. Earlier clients expect different test data and educator sessions must be renewed.

```sh
cfg=/private/akq/staging.ops.env
npm run ops -- migrate --file="$cfg" --confirm=staging
npm run ops -- plan --file="$cfg"
```

With pending changes, `migrate` takes and verifies a fresh backup before running Prisma and checks the history again. Expect zero pending migrations. The Vercel command `npm run vercel-build` checks configuration, generates Prisma, refuses incomplete history and builds Next.js. It never applies migrations. Deploy the Preview from the same commit. Check the staging label, policies, sign-in, profile revocation, moderation, deletion and monitoring on both mobile platforms.

**Production approval point** — Keep production read-only until an authorized release. Rotate previously exposed credentials and session secrets in a coordinated window, including the administrator password. Check all [secret management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) and [child safety](../mobile/PHASE11.md) requirements. `npm run security:check` covers selected Git index signatures and filenames. Review historical exposures separately.

For a later approved rollout, freeze incompatible writers, confirm a tested recovery point and repeat `check` and `plan` with the production operator file. Use the separately confirmed `migrate` action with `--confirm=production` only in that window. Verify zero pending migrations. Build a fresh Production deployment from the reviewed commit because public environment settings are embedded at build time. Confirm `GET /api/health` returns 200, `{"ok":true}` and `X-AKQ-Environment: production` before releasing mobile clients. Check the policy and deletion URLs and signed app links. Resume traffic only after verification.

**Recovery decision** — Stop rollout on a failed migration, wrong environment or failed health check. Preserve logs without personal data. Roll back the application only if the older version supports the deployed schema. A deployment rollback cannot restore dropped columns. For incompatible changes, keep writes paused, recover to a separate database using the provider's recovery procedure, reconcile newer records and deletions, validate permissions and application compatibility, then authorize a controlled cutover with a new verified pin. The local restore command cannot overwrite the live database.

## 5. Monitor independently

Run the following from outside the application hosting environment. The monitor file needs only `APP_ENV`, `NEXT_PUBLIC_SITE_URL` and `MONITORING_TOKEN`. A private HTTPS `ALERT_WEBHOOK_URL` is optional. Configure one only for an authorized recipient.

```sh
npm run ops -- monitor --file=/private/akq/staging-monitor.ops.env
```

- Check every five minutes as a starting point. Capture nonzero exit status and alert on missing checks. Deduplicate notifications in the scheduler or incident system. Daily counters can keep a signal active until midnight UTC.
- The public probe resolves required database columns without reading application records. The monitor validates the environment header before sending a bearer token to `/api/ops/status`. Redirects fail. Webhook payloads contain the environment and fixed signal names only.
- An unavailable service, any recorded email failure or rate limiter failover, five backend errors, five AI errors excluding safety rejections or five app reports trigger an alert. Mobile reports are optional and unauthenticated. Treat them as signals to investigate.
- Use **Admin → Service monitoring** on web or Flutter for seven-day totals. Check provider logs, database limits, sender status and Redis availability as appropriate. Test delivery and escalation in staging before enabling live alerts. No scheduler or notification channel is activated by these commands.
