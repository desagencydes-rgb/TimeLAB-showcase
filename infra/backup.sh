#!/usr/bin/env bash
# Encrypted database backup (D2-M1-03). Run nightly from the server's crontab:
#   0 2 * * * /opt/timelab/infra/backup.sh >> /var/log/timelab-backup.log 2>&1
# pg_dump (custom format) → encrypted with age to AGE_RECIPIENT (public key only on the server)
# → BACKUP_DIR, copied to BACKUP_COPY_DIR. Keeps 7 daily and 4 weekly (Sunday) backups in each.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
: "${AGE_RECIPIENT:?set AGE_RECIPIENT (the age public key) in infra/.env}"
command -v age >/dev/null || { echo "age is required (apt install age)" >&2; exit 1; }

dir="${BACKUP_DIR:-./backups}"
mkdir -p "$dir"; chmod 700 "$dir"
kind=daily; [ "$(date +%u)" = 7 ] && kind=weekly
out="$dir/timelab-$(date +%Y-%m-%dT%H%M)-$kind.dump.age"

# pipefail: a failed dump fails the backup, and no partial file is kept.
docker compose exec -T postgres pg_dump -U timelab_owner -d timelab -Fc \
  | age -r "$AGE_RECIPIENT" > "$out.part"
mv "$out.part" "$out"
chmod 600 "$out"

# Keeps the newest $3 backups of kind $2 in $1. find, not ls: no match is not an error.
keep_newest() {
  find "$1" -maxdepth 1 -type f -name "timelab-*-$2.dump.age" -printf '%T@ %p\n' \
    | sort -rn | tail -n +"$(($3 + 1))" | cut -d' ' -f2- | xargs -r -d '\n' rm -f --
}
prune() {
  keep_newest "$1" daily 7
  keep_newest "$1" weekly 4
}
prune "$dir"
if [ -n "${BACKUP_COPY_DIR:-}" ]; then
  cp "$out" "$BACKUP_COPY_DIR/"
  prune "$BACKUP_COPY_DIR"
fi
echo "$(date -Is) backup ok: $out ($(wc -c < "$out") bytes)"
