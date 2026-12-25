#!/usr/bin/env bash
# Nightly PostgreSQL backup for the Lightsail single-server stack.
#
# Installed to /opt/tradealgo/pg-backup.sh by cloud-init and run as root from
# /etc/cron.d/tradealgo-backup. Keeps 7 local dumps and uploads each dump to
# S3 (the bucket lifecycle expires objects after the configured retention).
#
# Credentials live in /opt/tradealgo/backup.env (root-only, written by
# cloud-init from the Terraform-created scoped IAM user).

set -euo pipefail

APP_DIR=/opt/tradealgo
COMPOSE_FILE="$APP_DIR/docker-compose.lightsail.yml"
BACKUP_DIR="$APP_DIR/backups"
ENV_FILE="$APP_DIR/backup.env"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ ! -f "$COMPOSE_FILE" ]; then
  echo "$(date -Is) compose file missing — nothing to back up yet"
  exit 0
fi

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
fi

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DUMP="$BACKUP_DIR/postgres-$STAMP.dump"

# Custom format is compressed and restorable with pg_restore.
docker compose -f "$COMPOSE_FILE" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DUMP"

# Keep local disk tidy: 7 days of dumps (S3 keeps the longer retention).
find "$BACKUP_DIR" -type f -name 'postgres-*.dump' -mtime +7 -delete

if [ -n "${S3_BUCKET:-}" ] && command -v aws >/dev/null 2>&1; then
  aws s3 cp "$DUMP" "s3://$S3_BUCKET/postgres/$(basename "$DUMP")" \
    --region "${AWS_DEFAULT_REGION:-ap-south-1}" \
    --only-show-errors
  echo "$(date -Is) backed up $(basename "$DUMP") to s3://$S3_BUCKET/postgres/"
else
  echo "$(date -Is) uploaded skipped (S3_BUCKET or aws cli missing); local dump kept"
fi
