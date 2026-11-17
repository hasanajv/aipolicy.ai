#!/usr/bin/env bash
# Update the server to the latest code on GitHub (and apply any change made to deploy/.env):
#   bash deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")"
# The repository is private: GitHub asks for your user name and the access token again (the token is the password).
git -C .. pull --ff-only
# If the API does not become healthy, "up" fails; the lines further down then show the API's own messages.
docker compose -f docker-compose.yml up -d --build || true
docker image prune -f >/dev/null || true
for _ in $(seq 1 60); do
  if docker compose -f docker-compose.yml exec -T api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "✓ Updated and running."; exit 0; fi
  sleep 5
done
docker compose -f docker-compose.yml logs --tail=30 api
echo "✗ The server did not come back. The lines above show why."; exit 1
