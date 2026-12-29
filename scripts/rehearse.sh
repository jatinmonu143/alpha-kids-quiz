#!/usr/bin/env bash
# Disposable cluster and build. No environment files copied from the checkout.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ "${1:-}" != "--isolated" ]]; then
  exec env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" bash scripts/rehearse.sh --isolated "${1:-}"
fi
# The Homebrew libpq client lacks the postgres server. On Apple Silicon
# an optional project-local server can supply the matching server tools.
if ! command -v postgres >/dev/null && [[ -x /opt/homebrew/opt/libpq/bin/pg_dump ]]; then
  export PATH="$PWD/node_modules/.cache/akq-postgres/node_modules/@embedded-postgres/darwin-arm64/native/bin:/opt/homebrew/opt/libpq/bin:$PATH"
fi
for name in initdb postgres pg_ctl pg_dump pg_restore psql createdb openssl node; do
  command -v "$name" >/dev/null || { echo "Add PostgreSQL server and client tools to PATH. Missing $name." >&2; exit 1; }
done
[[ -x node_modules/.bin/prisma ]] || { echo 'Install dependencies with npm ci first.' >&2; exit 1; }
root="$PWD"
work=$(mktemp -d /tmp/akq-stage.XXXXXXXX)
cleanup() {
  if [[ -f "$work/cluster/postmaster.pid" ]]; then
    pg_ctl -D "$work/cluster" stop -m fast -w >/dev/null || return 1
  fi
  if [[ "$work" == /tmp/akq-stage.???????? ]]; then rm -rf -- "$work"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
mkdir -p "$work/site/before/migrations"
cp -R scripts src public package.json .env.example postcss.config.mjs next.config.mjs jsconfig.json "$work/site/"
cp prisma/schema.prisma "$work/site/before/"
cp -R prisma/migrations/202603* prisma/migrations/202604* prisma/migrations/20261221000000_educator_reports \
  prisma/migrations/migration_lock.toml "$work/site/before/migrations/"
mkdir "$work/site/prisma"
cp -R prisma/schema.prisma prisma/migrations "$work/site/prisma/"
ln -s "$root/node_modules" "$work/site/node_modules"
cd "$work/site"
export PGHOST=127.0.0.1 PGUSER=akq_rehearsal PGDATABASE=akq_stage CHECKPOINT_DISABLE=1
export PGPORT=$((48000 + RANDOM % 12000))
openssl rand -hex 32 > "$work/pass"
PGPASSWORD=$(cat "$work/pass")
export PGPASSWORD
initdb -U "$PGUSER" -D "$work/cluster" --pwfile="$work/pass" --auth=scram-sha-256 -E UTF8 --locale=C >/dev/null
pg_ctl -D "$work/cluster" -l "$work/server.log" -o "-k $work -h 127.0.0.1 -p $PGPORT" start -w >/dev/null
createdb akq_stage
createdb akq_restore_drill
origin="postgresql://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT"
export STAGING_DATABASE_URL="$origin/akq_stage?sslmode=disable"
HOME="$work" node scripts/ops.mjs init
echo "RESTORE_DATABASE_URL=\"$origin/akq_restore_drill?sslmode=disable\"" >>.env.staging.local
stage() { node scripts/ops.mjs "$@" --file=.env.staging.local; }
stage check
PRISMA_DATABASE_URL="$STAGING_DATABASE_URL" node_modules/.bin/prisma migrate deploy --schema before/schema.prisma >/dev/null
psql -Xw -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO "Leaderboard" (id,"studentName",score,subject) VALUES ('fixture','Synthetic learner',4,'Math');
SQL
stage migrate --confirm=staging
stage plan
archive=$(find "$work/.akq-backups" -name '*.akq' -print -quit)
stage verify-latest
stage restore --archive="$archive"
[[ $(psql -XwAt -d akq_restore_drill -c "SELECT count(*) FROM \"Leaderboard\" WHERE \"studentName\"='Synthetic learner' AND score=4") == 1 ]]
[[ $(psql -XwAt -c 'SELECT count(*) FROM "Leaderboard" WHERE "studentId" IS NULL AND score=4') == 1 ]]
if stage restore --archive="$archive" >/dev/null 2>&1; then echo "Nonempty restore was accepted."; exit 1; fi
head -c 128 "$archive" > "$work/truncated.akq"
if stage verify --archive="$work/truncated.akq" >/dev/null 2>&1; then echo "Damaged archive was accepted."; exit 1; fi
touch -t 200001010000 "$archive"
if stage verify-latest >/dev/null 2>&1; then echo "Stale backup was accepted."; exit 1; fi
echo "Passed migration, recovery, backup freshness and archive safety checks."
if [[ "${2:-}" == "--build" || "${2:-}" == "--serve" ]]; then
  stage build
  if [[ "$2" == "--build" ]]; then node scripts/smoke.mjs; fi
fi
if [[ "${2:-}" == "--serve" ]]; then
  echo "Local staging at http://127.0.0.1:3400. Private temporary settings live at $work/site/.env.staging.local"
  echo "Press Ctrl+C to stop the server and remove the disposable cluster."
  stage start
fi
