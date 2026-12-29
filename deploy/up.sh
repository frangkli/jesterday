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

# The image keeps the version it was built from, so the next run can say how to get it back.
VERSION=$(git describe --tags --always 2>/dev/null || true)
export VERSION
web=$(docker compose ps --all --quiet web | head -n 1)
before=$(docker inspect --format '{{index .Config.Labels "version"}}' "$web" 2>/dev/null || true)
back=
if [ -n "$before" ] && [ "$before" != "$VERSION" ]; then
  back="Before, it was version $before. To have that one back: git checkout $before && ./up.sh"
fi

docker compose build
docker compose run --rm --no-deps migrate node scripts/check.mjs settings
docker compose run --rm migrate
docker compose up --wait || {
  echo >&2
  echo "The site doesn’t run. Unless Docker says why, this does: docker compose logs --tail 50 web caddy" >&2
  echo "$back" >&2
  exit 1
}

echo
echo "The site runs at $(docker compose exec -T web printenv APP_URL)"
echo "See if everything fits together: docker compose exec web node scripts/check.mjs"
echo "$back"
