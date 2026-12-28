#!/bin/sh
# Starts the site, and brings one that runs up to date. When a setting is wrong or a migration fails,
# it says so and ends there. What ran before goes on.
set -e
cd "$(dirname "$0")"

docker compose config --quiet || {
  echo "Docker can’t read your settings. Is there a file .env?" >&2
  echo "Then it is usually CLERK_JWT_KEY, which needs quotes around all of its lines." >&2
  exit 1
}
docker compose build
docker compose run --rm --no-deps migrate node scripts/check.mjs settings
docker compose run --rm migrate
docker compose up --wait
