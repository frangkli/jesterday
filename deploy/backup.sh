#!/bin/sh
# Copies the database and the photos into the folder backup, or another one that you name. Only you
# can read them there. docs/deploy.md says how to bring them back.
set -e
umask 077
to=${1:-$(dirname "$0")/backup}
mkdir -p "$to"
to=$(cd "$to" && pwd)
cd "$(dirname "$0")"
docker compose exec -T postgres pg_dump -U postgres -Fc app > "$to/app.dump.new"
docker compose exec -T web tar -C /app/media -c . > "$to/media.tar.new"
# Only now, so that what is cut off never takes the place of what is whole.
mv "$to/app.dump.new" "$to/app.dump"
mv "$to/media.tar.new" "$to/media.tar"
