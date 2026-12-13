#!/usr/bin/env bash
# Restore a backup made by backup.sh (D2-M1-03).
#   ./restore.sh <file.dump.age> <age-private-key-file>
# The private key is the offline one (SERVER.md, step 6). This replaces the whole database:
# the app is stopped, the dump restored, migrations and rights re-applied, the app restarted.
# The restored database needs the same MFA_ENCRYPTION_KEY as when it was backed up.
set -euo pipefail
cd "$(dirname "$0")"
file="${1:?usage: restore.sh <file.dump.age> <age-private-key-file>}"
key="${2:?usage: restore.sh <file.dump.age> <age-private-key-file>}"
[ -f "$file" ] && [ -f "$key" ] || { echo "File or key not found." >&2; exit 1; }

if [ "${CONFIRM:-}" != RESTORE ]; then
  read -rp "This replaces the whole TimeLAB database with $file. Type RESTORE to go on: " ok
  [ "$ok" = RESTORE ] || { echo "Cancelled."; exit 1; }
fi

# Decrypt first, so a wrong key or a damaged file stops here, before anything is changed.
tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT
age -d -i "$key" "$file" > "$tmp"

docker compose stop app
docker compose exec -T postgres pg_restore -U timelab_owner -d timelab \
  --clean --if-exists --no-owner --role=timelab_owner --exit-on-error < "$tmp"
docker compose run --rm migrate
docker compose up -d --wait app
echo "Restored $file."
