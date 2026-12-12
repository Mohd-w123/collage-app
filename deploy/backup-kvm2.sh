#!/usr/bin/env bash
set -euo pipefail

# Nightly PostgreSQL + Private Uploads Backup Script for Hostinger KVM 2
# Add to crontab: 0 2 * * * /var/www/collage_app/deploy/backup-kvm2.sh

BACKUP_DIR="/var/backups/collage_app"
UPLOAD_DIR="/var/secure-uploads"
ENV_FILE="/var/www/collage_app/backend/.env"
RETENTION_DAYS=14
STAMP=$(date +"%Y-%m-%d_%H-%M")

mkdir -p "$BACKUP_DIR"

# 1. Compressed PostgreSQL dump (reads DATABASE_URL from backend/.env if present)
if [ -f "$ENV_FILE" ]; then
  DB_URL=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '"' | sed 's/?schema=.*//')
  pg_dump "$DB_URL" | gzip > "$BACKUP_DIR/db_${STAMP}.sql.gz"
else
  DB_NAME="${DB_NAME:-collage_app}"
  DB_USER="${DB_USER:-collage_user}"
  pg_dump -U "$DB_USER" -h 127.0.0.1 "$DB_NAME" | gzip > "$BACKUP_DIR/db_${STAMP}.sql.gz"
fi

# 2. Private student documents & PDF receipts archive
if [ -d "$UPLOAD_DIR" ]; then
  tar -czf "$BACKUP_DIR/uploads_${STAMP}.tar.gz" -C "$UPLOAD_DIR" .
fi

# 3. Prune backups older than retention window
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed: $STAMP"
