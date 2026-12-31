#!/bin/sh
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
major=$(psql -X -w -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v ON_ERROR_STOP=1 -Atc "SELECT current_setting('server_version_num')::int / 10000")
if [ "$major" != 18 ]; then
  echo "Expected PostgreSQL 18, found $major" >&2
  exit 1
fi
echo "Connected to PostgreSQL 18 inside the db container."
