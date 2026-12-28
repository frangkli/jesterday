#!/bin/sh
# Starts the site, and brings one that runs up to date. When a setting is wrong or a migration fails,
# it says so and ends there. What ran before goes on.
set -e
cd "$(dirname "$0")"
docker compose build
docker compose run --rm --no-deps migrate node scripts/check.mjs settings
docker compose run --rm migrate
docker compose up --wait
