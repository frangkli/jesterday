#!/bin/sh
# Copies the database and the photos into a folder with today's date, in the folder backup or another
# one that you name. Only you can read them there. docs/deploy.md says how to bring them back.
set -e
umask 077
to=${1:-$(dirname "$0")/backup}
mkdir -p "$to"
to=$(cd "$to" && pwd -P)
cd "$(dirname "$0")"

# Gets its name last, so that what is cut off never passes for a backup. Nor does it fill the disk.
new=$to/unfinished
trap 'rm -rf "$new"' EXIT
rm -rf "$new"
mkdir "$new"
docker compose exec -T postgres pg_dump -U postgres -Fc app > "$new/app.dump"
docker compose exec -T web tar -C /app/media -c . > "$new/media.tar"
mv "$new" "$to/$(date +%Y-%m-%d_%H%M%S)"

# Damage is often noticed days later, and is in every newer copy by then. So the last seven stay, or as
# many as KEEP says. The newest always does, also with KEEP=0.
find "$to" -maxdepth 1 -name '20??-??-??_??????' | sort -r | sed "1,${KEEP:-7}d" |
  while IFS= read -r old; do rm -rf "$old"; done
