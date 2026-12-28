#!/usr/bin/env bash
# Puts the newest version from GitHub live on the VPS. Run as the "travel" user:
#   bash /var/www/travel/deploy/update.sh
# Database changes (migrations) are applied when the website restarts.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Getting the newest code from GitHub"
git pull --ff-only

echo "==> Building (installs packages and builds the website; takes a few minutes)"
npm run build

echo "==> Restarting the website"
pm2 restart travel --update-env
sleep 5
pm2 status travel

echo "==> Last log lines (look for 'API listening'):"
pm2 logs travel --lines 15 --nostream
