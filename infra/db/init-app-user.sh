#!/bin/sh
# Runs once, when Postgres creates its data directory (D1-M1-03). Creates the user the app
# connects as. It owns nothing: the migration user (POSTGRES_USER) owns the schema, and
# infra/db/grants.sql gives the app its data rights after every migration.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_pw="$APP_DB_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE timelab_app LOGIN PASSWORD :'app_pw';
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO timelab_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO timelab_app;
SQL
