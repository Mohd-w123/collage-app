#!/usr/bin/env bash
set -euo pipefail

# Nightly PostgreSQL + Private Uploads Backup Script for Hostinger KVM 2
# Add to crontab: 0 2 * * * /var/www/collage_app/deploy/backup-kvm2.sh

BACKUP_DIR="/var/backups/collage_app"
UPLOAD_DIR="/var/secure-uploads"
DB_NAME="${DB_NAME:-collage_app}"
DB_USER="${DB_USER:-collage_user}"
RETENTION_DAYS=14
STAMP=$(date +"%Y-%m-%d_%H-%M")

mkdir -p "$BACKUP_DIR"

# 1. Compressed PostgreSQL dump
pg_dump -U "$DB_USER" -h 127.0.0.1 "$DB_NAME" | gzip > "$BACKUP_DIR/db_${STAMP}.sql.gz"

# 2. Private student documents & PDF receipts archive
if [ -d "$UPLOAD_DIR" ]; then
  tar -czf "$BACKUP_DIR/uploads_${STAMP}.tar.gz" -C "$UPLOAD_DIR" .
fi

# 3. Prune backups older than retention window
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed: $STAMP"
