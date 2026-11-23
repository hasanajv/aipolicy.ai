# Shared by deploy/setup.sh and deploy/update.sh (sourced, not run). The separate, least-privilege database role
# (docs/OPERATIONS.md §5.4, security-and-governance.md §3):
#   MIGRATION_DATABASE_URL  the owner (Supabase's "postgres" user): migrations and the nightly backup only
#   DATABASE_URL            the runtime role "aipolicy_app": what the API, the worker and the commands connect as;
#                           it reads and writes rows, it cannot create, change or drop tables, triggers or functions
#   DATABASE_APP_ROLE       the runtime role's name
# Needs: ENV_FILE, COMPOSE (the docker compose command with -f), ok/warn helpers.

# The owner's address with another user and password. Supabase's pooler spells users "<role>.<project ref>": the
# project part is kept. Prints the new address (it holds a password: only ever captured into deploy/.env).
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

# As the owner: create (or reset the password of) the runtime role, apply the migrations with its grants, then prove
# it can read and cannot create a table. Prints only ok/FAIL lines, never an address or a password.
setup_runtime_role() {
  grep -q '^MIGRATION_DATABASE_URL=.\+' "$ENV_FILE" || return 0
  $COMPOSE run --rm --no-deps -T api node dist/db-roles-cli.js setup
}
