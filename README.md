AI Kids Quiz Learning Platform (Age 9)

Next.js App Router (JavaScript), Prisma ORM, SQLite (local file), TailwindCSS, OpenAI API, canvas-confetti, bcryptjs, jsPDF.

## Features

- Quiz gameplay (MCQ, timer, progress, sounds, confetti)
- Student accounts (register/login) + dashboard (stars, level, badges)
- Admin panel (login, question CRUD, AI generators)
- Daily quiz challenge (once per day per student)
- Leaderboard
- Certificates (download PDF on 80%+)

## Getting Started

1) Install deps

```bash
npm install
```

2) Environment variables

Edit `.env.local`:

- `PRISMA_DATABASE_URL="..."` (Vercel Postgres Prisma URL)
- `OPENAI_API_KEY=...` (optional if using OpenAI)
- `GEMINI_API_KEY=...` (optional if using Gemini)
- `OPENROUTER_API_KEY=...` (optional if using OpenRouter)
- `AI_PROVIDER=openai` (or `gemini` or `openrouter`)
- `OPENROUTER_MODEL="google/gemma-4-26b-a4b-it:free"` (default for OpenRouter and fallback if another model is unavailable)
- `ADMIN_USERNAME=jatin`
- `ADMIN_PASSWORD=Jatin@123`
- `EDUCATOR_SESSION_SECRET=change-me`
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

## Google sign-in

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
- Teacher/Parent allowlist is stored in the database and managed at `/admin/educators`.
- Educator AI question generation is capped at 100 questions per day per educator (tracked in the database).
- For Vercel deployment, use Vercel Postgres and set `PRISMA_DATABASE_URL` in Vercel environment variables.
- Rate limiting:
  - Uses Upstash Redis if `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` are set (recommended on Vercel).
  - Falls back to an in-memory limiter for local dev.

## Analytics Events

- Custom Vercel Analytics events are defined in [`src/lib/analytics-events.js`](src/lib/analytics-events.js).
- Import `ANALYTICS_EVENTS` from that file instead of hardcoding event names in components or routes.
- The catalog is grouped by area so it is easier to keep quiz, daily challenge, comprehension, test, and auth tracking consistent.
- If you add a new event, update the catalog first, then use the shared constant where the event is tracked.
