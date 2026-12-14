#!/usr/bin/env bash
# Sauvegarde quotidienne : copie cohérente de la base SQLite + images (rsync incrémental), rotation sur 14 jours.
# Usage : scripts/backup.sh [dossier_de_sauvegarde]   (défaut : $DATA_DIR/backups)
set -euo pipefail

cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a

DATA_DIR="${DATA_DIR:-./data}"
DB_FILE="${DATABASE_URL:-file:./data/stylist.db}"; DB_FILE="${DB_FILE#file:}"
DEST="${1:-$DATA_DIR/backups}"
STAMP="$(date +%Y%m%d)"

mkdir -p "$DEST/db"
sqlite3 "$DB_FILE" ".backup '$DEST/db/stylist-$STAMP.db'"
rsync -a --delete "$DATA_DIR/images/" "$DEST/images/"
find "$DEST/db" -name 'stylist-*.db' -mtime +14 -delete
echo "Sauvegarde terminée : $DEST"
