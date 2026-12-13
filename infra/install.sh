#!/usr/bin/env bash
# One-command install of TimeLAB on a server or a new computer (D1-M1-04).
#   cd infra && ./install.sh
# Makes infra/.env with random secrets (once), builds the images, starts the stack and waits
# until every service is healthy. The database starts empty: only bootstrap data (settings,
# time grid, approval policies, professor types) and the Direction account with its invitation.
# Non-interactive: DIRECTION_EMAIL=… SITE_ADDRESS=… ./install.sh
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Docker Engine is required (SERVER.md, step 3)." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "The Docker compose plugin is required." >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required." >&2; exit 1; }

if [ ! -f .env ]; then
  email="${DIRECTION_EMAIL:-}"
  [ -n "$email" ] || read -rp "Direction email (receives the first invitation): " email
  email=$(printf '%s' "$email" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')
  [[ "$email" =~ ^[^@]+@[^@]+\.[^@]+$ ]] || { echo "Not an email address: $email" >&2; exit 1; }
  site="${SITE_ADDRESS:-}"
  [ -n "$site" ] || read -rp "Address users will type [timelab.localhost]: " site
  site=${site:-timelab.localhost}

  umask 077
  b64() { openssl rand -base64 32 | tr -d '\n'; }
  hex() { openssl rand -hex 24; }
  sed \
    -e "s|^SITE_ADDRESS=.*|SITE_ADDRESS=$site|" \
    -e "s|^APP_URL=.*|APP_URL=https://$site|" \
    -e "s|^SEED_DIRECTOR_EMAIL=.*|SEED_DIRECTOR_EMAIL=$email|" \
    -e "s|^DB_OWNER_PASSWORD=.*|DB_OWNER_PASSWORD=$(hex)|" \
    -e "s|^DB_APP_PASSWORD=.*|DB_APP_PASSWORD=$(hex)|" \
    -e "s|^AUTH_SECRET=.*|AUTH_SECRET=$(b64)|" \
    -e "s|^MFA_ENCRYPTION_KEY=.*|MFA_ENCRYPTION_KEY=$(b64)|" \
    -e "s|^JOBS_SECRET=.*|JOBS_SECRET=$(hex)|" \
    .env.example > .env
  chmod 600 .env
  echo "Wrote infra/.env (chmod 600). Keep an offline copy of it: see SERVER.md, step 6."
fi

docker compose up -d --build --wait
echo
echo "TimeLAB is running at $(grep '^APP_URL=' .env | cut -d= -f2-)"
if docker compose logs migrate 2>/dev/null | grep -q 'set-password?token='; then
  echo "The Direction invitation was not emailed (no mail relay set). Its single-use link:"
  docker compose logs --no-log-prefix migrate | grep -o 'https\?://[^ ]*set-password?token=[^ ]*' | tail -1
fi
echo "Next: the Direction opens the invitation, sets a password and two-factor sign-in, and the"
echo "welcome checklist guides the school through its first set-up."
