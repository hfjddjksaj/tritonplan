#!/usr/bin/env bash
# Build locally, ship a new release to the server, switch the symlinks, restart
# the service and wait for /api/health, then restart the gallery's converter if
# the box has it. Run from Git Bash at any directory:
#   TP_SSH=root@<ip> bash server/deploy/deploy.sh
# Rollback: see README.md (point both links at the previous release, restart).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
tp_require_ssh

cd "$repo"
npm run build -w @triton/web
npm run build -w @triton/server
[ -f web/dist/index.html ] || { echo "error: web/dist/index.html missing after build" >&2; exit 1; }
[ -f server/dist/main.mjs ] || { echo "error: server/dist/main.mjs missing after build" >&2; exit 1; }
[ -f server/dist/convert.mjs ] || { echo "error: server/dist/convert.mjs missing after build" >&2; exit 1; }

# A bundle names the entry it was built from on its first line. A plain build must not quietly replace a
# release built from a checkout's own entry (entry.mjs has the rule); nothing has been uploaded yet.
live_start="$(ssh "$TP_SSH" 'head -c 200 /srv/tritonplan/app/main.mjs 2>/dev/null || true')"
node "$here/entry.mjs" "$live_start" "$(head -c 200 server/dist/main.mjs)"

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
cp -r web/dist "$stage/web"
mkdir "$stage/app"
cp server/dist/main.mjs server/dist/convert.mjs "$stage/app/"

name="$(tp_release_name)"
tp_publish "$stage" "$name"

echo "restarting tritonplan..."
ssh "$TP_SSH" 'systemctl restart tritonplan'

# Up to 10 s for the app to answer on loopback.
if ssh "$TP_SSH" 'for i in $(seq 1 10); do curl -fsS http://127.0.0.1:8787/api/health && exit 0; sleep 1; done; exit 1'; then
  echo
  echo "deployed release: $name"
  # A box not provisioned for the gallery has no such unit, and one switched off stays off. The planner is up by
  # now, so trouble here is reported and does not fail the deploy. The pause: a converter that dies at its start
  # still counts as restarted.
  if ! ssh "$TP_SSH" 'systemctl is-enabled --quiet tritonplan-convert 2>/dev/null || exit 0
    echo "restarting tritonplan-convert..."
    systemctl restart tritonplan-convert && sleep 3 && systemctl is-active --quiet tritonplan-convert'; then
    echo "WARNING: the planner is deployed, but tritonplan-convert did not restart or is not running." >&2
    echo "WARNING: gallery uploads will wait until it runs: journalctl -u tritonplan-convert -n 30" >&2
    ssh "$TP_SSH" 'journalctl -u tritonplan-convert -n 30 --no-pager' >&2 || true
  fi
else
  echo "error: health check failed after 10 s; recent logs:" >&2
  ssh "$TP_SSH" 'journalctl -u tritonplan -n 30 --no-pager' >&2 || true
  echo "release $name is live but unhealthy; roll back per server/deploy/README.md" >&2
  exit 1
fi
