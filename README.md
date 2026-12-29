AI Kids Quiz Learning Platform (Age 9)

Next.js App Router (JavaScript), Prisma ORM, PostgreSQL, TailwindCSS, OpenAI API, canvas-confetti, bcryptjs, jsPDF.

## Features

- Quiz gameplay (MCQ, timer, progress, sounds, confetti)
- Student accounts (register/login) + dashboard (stars, level, badges)
- Admin panel (login, question CRUD, AI generators)
- Daily quiz challenge (once per day per student)
- Leaderboard
- Certificates (download PDF on 80%+)
- Teacher and parent tests, eight-digit join codes and individual performance reports
- [Flutter app for Android and iOS, including backend migration and sign-in setup](mobile/README.md)

## Phase 12 production preparation

Use the [staging, recovery and release runbook](docs/production.md) for hosted environments. With Node 24, npm dependencies and PostgreSQL tools installed, run `npm run stage:local` for a disposable backend with synthetic data. Connect the [Flutter staging build](mobile/README.md#phase-12-staging) to that server. Hosted builds require an explicit environment and a verified database fingerprint.

## Getting Started

1) Install deps

```bash
npm install
```

2) Environment variables

Use [.env.example](.env.example) as a template. The Prisma CLI reads `.env` and Next.js also reads overrides in `.env.local`. Keep both files private and point development at an isolated database.

- `PRISMA_DATABASE_URL="..."` (Vercel Postgres Prisma URL)
- `OPENAI_API_KEY=...` (optional if using OpenAI)
- `GEMINI_API_KEY=...` (optional if using Gemini)
- `OPENROUTER_API_KEY=...` (optional if using OpenRouter)
- `AI_PROVIDER=openai` (or `gemini` or `openrouter`)
- `OPENROUTER_MODEL="google/gemma-4-26b-a4b-it:free"` (default for OpenRouter and alternative for a retired model when fallback is enabled)
- `ADMIN_USERNAME=<private-username>`
- `ADMIN_PASSWORD=<private-password>`
- `ADMIN_SESSION_SECRET=<private-random-secret>`
- `EDUCATOR_SESSION_SECRET=<private-random-secret>`
- `NEXT_PUBLIC_QUIZ_QUESTION_COUNT=10`
- `NEXT_PUBLIC_QUIZ_TIMER_SECONDS=20`
- (Optional, recommended for anti-spam) `UPSTASH_REDIS_REST_URL=...`, `UPSTASH_REDIS_REST_TOKEN=...`

3) Initialize the database + seed badges

```bash
npm run db:init
npm run db:seed
```

4) Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Website Google sign-in

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` and in the deployment environment. Set `NEXT_PUBLIC_SITE_URL` to the site's public HTTPS origin in production.

Register these exact redirect URIs in the [Google OAuth web client](https://console.cloud.google.com/auth/clients) for local development.

- `http://localhost:3000/api/auth/google/callback` for students
- `http://localhost:3000/api/educator/google/callback` for teachers and parents

Register both paths on the production origin as well. During local development, sign-in uses the loopback host and port in the browser. If you use `127.0.0.1` or a different port, register those exact URLs too.

## Routes

- Quiz: `/quiz`
- Comprehension: `/comprehension`
- Daily challenge: `/daily-challenge`
- Leaderboard: `/leaderboard`
- Certificate: `/certificate`
- Admin: `/admin/login`, `/admin`, `/admin/questions`, `/admin/ai-generator`, `/admin/ai-reading`, `/admin/ai-math`
- Admin Teacher/Parent Access: `/admin/educators`
- Teacher/Parent: `/educator/login`, `/educator`, `/educator/tests/new`, `/educator/tests/new-ai`

## Sounds

Audio files are expected at:

- `public/sounds/correct.mp3`
- `public/sounds/wrong.mp3`
- `public/sounds/click.mp3`

Place real MP3 files there (the repo currently includes empty placeholders so paths resolve).

## Notes

- Prisma schema lives at `prisma/schema.prisma`.
- Manage the teacher and parent allowlist in the Flutter admin dashboard or at `/admin/educators`. Removing a registration leaves access rules in place.
- Educator AI question generation is capped at 100 questions per day per educator (tracked in the database).
- Use `STAGING_DATABASE_URL` for Vercel Preview and `PRISMA_DATABASE_URL` for Production. Follow the [release runbook](docs/production.md) before deploying.

## Phase 11 child safety and authentication

Follow the [Flutter setup and release checklist](mobile/PHASE11.md). The new app uses guest play, guardian-managed child profiles and first-party adult email codes. Google sign-in remains available on the web. Apply the [database migration](prisma/migrations/20261229000000_child_safety/migration.sql) with the updated backend. Use **Review content** in Flutter or `/admin/review` to review generated questions, stories and user reports.

## Phase 10 operations

Use a separate development database. Regenerate Prisma and apply the [operations migration](prisma/migrations/20261228000000_operations/migration.sql) with the matching backend. It adds the `RateLimitBucket` and `OperationalMetric` tables. Review pending migrations first, including the Phase 9 changes below. The Vercel build stops if migrations are pending. Run the [separate backup and migration procedure](docs/production.md#4-migrate-and-release) first. See the [mobile release guide](mobile/README.md#phase-10-release-setup) for signing, domain association and opt-in diagnostics.

### Monitoring

- Poll `GET /api/health` for readiness. A database probe returns HTTP 200 with `{"ok":true}` or HTTP 503 with `{"ok":false}` after a failure or three-second timeout. Set alerts on repeated failures in your uptime monitor.
- Sign in as an admin and open **Service monitoring** on Flutter or `/admin/monitoring` on the web. `GET /api/admin/monitoring` requires the admin cookie. It summarizes the last seven UTC days of app reports, uncaught server failures, AI outcomes, throttles and rate limiter failovers. A server outage can also interrupt counter storage.
- Optional app reports require `ENABLE_CRASH_REPORTS=true` on the backend and a Flutter build with `CRASH_REPORTING=true`. Keep both off until you have reviewed consent, store disclosures and the privacy policy. `POST /api/diagnostics` accepts a maximum of 256 bytes of JSON containing only platform, event category and feature. Reports are unauthenticated and can include false positives. Daily counts outside the last 30 UTC days are pruned when new events arrive. No external alert service is configured here.

### Request limits

Use an independent random `RATE_LIMIT_SECRET` shared by all instances to hash the action and client IP. The limiter falls back to `ADMIN_SESSION_SECRET` when that variable is unset. Vercel supplies forwarding headers. For self-hosting, set `TRUST_PROXY=true` only behind a reverse proxy that replaces client-supplied IP headers. Otherwise requests share a local budget. Configure both Upstash variables to use Redis. Production uses PostgreSQL when Redis is absent or unavailable. Development and database outages use bounded per-process counters. The dashboard shows the configured store and counts failovers.

| Action | Requests per client IP | Window |
| --- | ---: | ---: |
| Admin login or educator registration, each | 10 | 10 min |
| Profile sign-in | 15 | 10 min |
| Adult email verification | 20 | 10 min |
| Content reports | 12 | 10 min |
| Legacy native Google sign-in | 30 | 5 min |
| Google sign-in start | 30 | 1 min |
| Account actions | 20 | 10 min |
| Admin AI tools or test creation, each | 30 | 10 min |
| Submissions per activity | 20 | 5 min |
| Test lookup | 60 | 1 min |
| Diagnostics | 30 | 1 min |
| Other writes | 60 | 1 min |

Budgets use fixed windows. Test codes share a budget. Consider expected classroom traffic on a shared network when tuning [the policies](src/lib/ratelimit.js). HTTP 429 with `RATE_LIMIT` includes `Retry-After` in seconds. The daily per-educator AI quota is separate.

### AI failures

Generation requests have a 45-second provider timeout and share a two-minute batch deadline. The API returns fixed messages and codes for configuration, credentials, model, billing, provider limits, timeouts and malformed responses. Provider authentication failures return 502 to preserve the app session. `AI_BUSY` returns 429 with a retry delay. When fallback is disabled the server skips substitute models and local fallback content. All new AI and fallback batches require administrator approval before use.

Run `node --test tests/*.test.mjs` with Node 24 for the backend tests. Use `npm run build` with an isolated database to verify the server locally without deploying.

## Phase 9 security and privacy

### Before a release

1. Run `npm run security:check` to check the Git index for private filenames and selected credential patterns. It cannot detect every secret and skips earlier commits. Local secrets and database files are excluded from Git and Vercel uploads. Untracking files leaves older copies in history. [Revoke or rotate exposed credentials](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) including database access, AI keys, Google OAuth secrets, session keys and administrator credentials. Coordinate any history cleanup separately.
2. Set distinct, random `ADMIN_SESSION_SECRET` and `EDUCATOR_SESSION_SECRET` values privately for each environment. Generate each independently with `openssl rand -hex 32`. All instances in one environment must agree on the two values. Neither key can equal the admin password. Rotate keys when access changes. Admin and educator sessions need a fresh sign-in after key rotation.
3. Review [the privacy migration](prisma/migrations/20261226000000_account_privacy/migration.sql) before deployment. It permanently drops stored leaderboard names, links new scores to accounts, adds revocable tokens, and cascades deletion to attempts and test submissions. Older scores have no reliable owner and are kept without names. Regenerate Prisma and deploy the migration with the matching backend and Flutter release. Previous app versions expect answer keys on join. All educators must sign in again.
4. Review [the policy text](src/lib/policies.js) for your operator identity, actual data retention, third-party practices, child consent requirements and service regions. Set `NEXT_PUBLIC_PRIVACY_EMAIL` to a monitored public inbox before building for distribution. It is optional in development. Plan support for non-Google registrations, guest reports and people who lost account access. Review YouTube access and parental controls before publishing to children.
5. After deployment, use the public paths `/privacy`, `/terms` and `/delete-account`. Include the [deletion link in Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) and review [Apple’s account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
6. Check [Phase 11 store settings](mobile/PHASE11.md#store-review) for child access, adult controls, video and the privacy manifest.

### What deletion does

The app and website accept an email verification code specifically for deletion at `POST /api/auth/email`. The browser can also use the existing student OAuth callback with a separate verification intent. Verification never creates a student. A five-minute, single-use token authorizes `DELETE /api/account` only for the verified email. Confirmation requires a profile selection and the word `DELETE`. A failed transaction rolls back all database changes.

- Student deletion removes linked sessions, scores, badges, attempts and test reports. Unlinked guest submissions and separately downloaded files stay outside this operation.
- Educator deletion removes all child profiles managed by that address along with their associated learning records. It also removes pending or approved registrations, email-specific rules, sessions and daily usage for that address. It removes creator email and replaces the test title with “Class test” to retain other learners’ reports. School-wide domain permissions remain. A future sign-in can establish a new profile.
- The two scopes are independent even when the same person uses both. Expired verification tokens and educator session rows are cleaned up when new tokens are issued.

### Analytics Events

Analytics and speed reporting default to off. Enable `NEXT_PUBLIC_ENABLE_ANALYTICS=true` only after reviewing the data sent, the intended audience and applicable consent requirements. Rebuild after changing public configuration.


- Custom Vercel Analytics events are defined in [`src/lib/analytics-events.js`](src/lib/analytics-events.js).
- Import `ANALYTICS_EVENTS` from that file instead of hardcoding event names in components or routes.
- The catalog is grouped by area so it is easier to keep quiz, daily challenge, comprehension, test, and auth tracking consistent.
- If you add a new event, update the catalog first, then use the shared constant where the event is tracked.
