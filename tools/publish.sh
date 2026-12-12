#!/bin/sh
# Builds the catalog and puts it on a Mosaipy server running in Docker: dist/ goes into the
# container's data folder as /data/studio, swapped in whole so the site never sees half of it.
#
#   tools/publish.sh root@example.com [container]
#
# The server re-reads catalog.json when it changes: no restart needed.
set -eu
HOST="${1:?usage: tools/publish.sh user@host [container]}"
CONTAINER="${2:-mosaipy}"
cd "$(dirname "$0")/.."
node tools/build.mjs
tar -C dist -czf - . | ssh "$HOST" "set -e
  docker exec -i $CONTAINER sh -c 'rm -rf /data/studio.new && mkdir -p /data/studio.new && tar -xzf - -C /data/studio.new'
  docker exec $CONTAINER sh -c 'rm -rf /data/studio.old && { [ ! -d /data/studio ] || mv /data/studio /data/studio.old; } && mv /data/studio.new /data/studio && rm -rf /data/studio.old'"
echo "published $(node -e 'console.log(JSON.parse(require("fs").readFileSync("dist/catalog.json")).apps.length)') mini apps to $HOST"
