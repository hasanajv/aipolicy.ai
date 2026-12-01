# shellcheck shell=bash
# Shared by deploy/setup.sh, deploy/update.sh and deploy/restore.sh (sourced, not run). The database container and the
# separate, least-privilege database role (docs/OPERATIONS.md §5.4, security-and-governance.md §3):
#   POSTGRES_PASSWORD       the password of the database owner "aipolicy" in the `db` service (deploy/docker-compose.yml)
#   MIGRATION_DATABASE_URL  the owner (postgres://aipolicy:…@db:5432/aipolicy): migrations, backups and restores only
#   DATABASE_URL            the runtime role "aipolicy_app": what the API, the worker and the commands connect as;
#                           it reads and writes rows, it cannot create, change or drop tables, triggers or functions
#   DATABASE_APP_ROLE       the runtime role's name
# Needs: ENV_FILE, COMPOSE (the docker compose command with -f), ok/warn helpers.

# The owner's address with another user and password. A managed database's pooler may spell users
# "<role>.<project ref>" (Supabase): the project part is kept. Prints the new address (it holds a password: only ever captured into deploy/.env).
runtime_url() {
  local owner_url="$1" role="$2" pw="$3" user suffix=""
  user=$(printf '%s' "$owner_url" | sed -E 's#^postgres(ql)?://([^:@/]*).*#\2#')
  case "$user" in *.*) suffix=".${user#*.}" ;; esac
  printf '%s' "$owner_url" | sed -E "s#^(postgres(ql)?://)[^/]*@#\\1${role}${suffix}:${pw}@#"
}

# An older deploy/.env has one DATABASE_URL (the owner). Move it to MIGRATION_DATABASE_URL and point DATABASE_URL at
# the runtime role, with a fresh password. A copy of the previous file is kept as .env.before-runtime-role.
# Returns 0 when it changed the file, 1 when nothing was to be done.
convert_env_to_runtime_role() {
  grep -q '^MIGRATION_DATABASE_URL=.\+' "$ENV_FILE" && return 1
  local owner pw app
  owner=$(grep -m1 '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//")
  case "$owner" in postgres://*|postgresql://*) ;; *) return 1 ;; esac
  pw=$(openssl rand -hex 32)
  app=$(runtime_url "$owner" aipolicy_app "$pw")
  cp -p "$ENV_FILE" "$ENV_FILE.before-runtime-role"
  { grep -v -e '^DATABASE_URL=' -e '^MIGRATION_DATABASE_URL=' -e '^DATABASE_APP_ROLE=' "$ENV_FILE"
    echo "# Separate database roles (docs/OPERATIONS.md §5.4): migrations and backups as the owner, the server as aipolicy_app."
    echo "MIGRATION_DATABASE_URL='$owner'"
    echo "DATABASE_URL='$app'"
    echo "DATABASE_APP_ROLE=aipolicy_app"
  } > "$ENV_FILE.new"
  chmod 600 "$ENV_FILE.new" && mv "$ENV_FILE.new" "$ENV_FILE"
  return 0
}

# Reads one setting of deploy/.env as plain text (never executed).
env_val() { grep -m1 "^$1=" "$ENV_FILE" | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//"; }

# deploy/.env written before the database moved onto this server (owner decision of 30 Nov 2026) has no
# POSTGRES_PASSWORD, and docker compose refuses to start without one: add a freshly generated one (never printed).
# Returns 0 when it changed the file. The application keeps using the addresses already in deploy/.env.
ensure_db_password() {
  grep -q '^POSTGRES_PASSWORD=.\+' "$ENV_FILE" && return 1
  sed -i '/^POSTGRES_PASSWORD=/d' "$ENV_FILE"
  { echo "# The database owner's password in the db container (deploy/docker-compose.yml). Keep it equal to the one in MIGRATION_DATABASE_URL."
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)"; } >> "$ENV_FILE"
  return 0
}

# Starts the database container, waits until it answers, and makes the owner's password equal to POSTGRES_PASSWORD.
# The image uses POSTGRES_PASSWORD only when the volume is first created; a deploy/.env written again by setup.sh, or
# put back from the password manager onto a new server (docs/OPERATIONS.md §9.5), would otherwise not match.
# The password goes in on standard input over the container's own socket: never on a command line, never printed.
start_local_db() {
  local pw mig
  pw=$(env_val POSTGRES_PASSWORD)
  case "$pw" in
    "") warn "POSTGRES_PASSWORD is missing in deploy/.env"; return 1 ;;
    *[!A-Za-z0-9_-]*) warn "POSTGRES_PASSWORD in deploy/.env may contain only letters, digits, - and _ (it is part of a web-style address)"; return 1 ;;
  esac
  $COMPOSE up -d --wait db || { $COMPOSE logs --tail=20 db || true; warn "The database did not start (lines above)."; return 1; }
  printf '\\set pw %s\nALTER ROLE aipolicy WITH PASSWORD :%spw%s;\n' "$pw" "'" "'" \
    | $COMPOSE exec -T db psql -X -q -v ON_ERROR_STOP=1 -U aipolicy -d aipolicy >/dev/null \
    || { warn "Could not set the database owner's password (lines above)."; return 1; }
  mig=$(env_val MIGRATION_DATABASE_URL)
  case "$mig" in
    *@db:5432/*) case "$mig" in *":$pw@db:5432/"*) ;; *) warn "MIGRATION_DATABASE_URL in deploy/.env does not hold POSTGRES_PASSWORD: make the two equal, then run this again"; return 1 ;; esac ;;
  esac
  ok "Database container running (PostgreSQL 17, not reachable from the internet)"
}

# As the owner: create (or reset the password of) the runtime role, apply the migrations with its grants, then prove
# it can read and cannot create a table. Prints only ok/FAIL lines, never an address or a password.
setup_runtime_role() {
  grep -q '^MIGRATION_DATABASE_URL=.\+' "$ENV_FILE" || return 0
  $COMPOSE run --rm --no-deps -T api node dist/db-roles-cli.js setup
}
