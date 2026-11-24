#!/usr/bin/env bash
# aipolicy server setup for Hetzner + Supabase. Run once on a fresh Ubuntu server, from the project folder:
#   bash deploy/setup.sh
# It asks a few questions, generates every secret itself, writes deploy/.env, opens only the web ports,
# starts the API, worker, HTTPS and backups, and creates your admin account. Safe to run again.
# Afterwards, once: bash deploy/first-data.sh (Intelligence Hub data and the two studies).
set -euo pipefail
cd "$(dirname "$0")"
DEPLOY_DIR=$(pwd)
ENV_FILE="$DEPLOY_DIR/.env"
say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }
ask()  { local q="$1" def="${2:-}" a; if [ -n "$def" ]; then read -r -p "  $q [$def]: " a; echo "${a:-$def}"; else read -r -p "  $q: " a; echo "$a"; fi; }
secret_b64() { openssl rand -base64 32 | tr -d '\n'; }
COMPOSE="docker compose -f $DEPLOY_DIR/docker-compose.yml"
. "$DEPLOY_DIR/runtime-role.sh"

[ "$(id -u)" = 0 ] || die "Please run as root (log in as root, or use: sudo bash deploy/setup.sh)."

say "1/6  Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh >/dev/null && ok "Docker installed"
else ok "Docker already installed"; fi
docker compose version >/dev/null 2>&1 || die "Docker Compose is missing. Run: apt-get install -y docker-compose-plugin"

say "2/6  Settings"
REUSE=n
if [ -f "$ENV_FILE" ]; then
  REUSE=$(ask "Settings already exist. Keep them? (y/n)" y)
fi
if [ "$REUSE" != "y" ]; then
  SITE=$(ask "Website domain" "aipolicy.ai")
  API=$(ask "Server (API) domain" "api.$SITE")
  ADMIN_DOMAIN=$(ask "Extra admin address (optional, e.g. admin.$SITE; leave empty for none)" "")
  echo
  echo "  Supabase connection string: Supabase → your project → Connect → \"Session pooler\"."
  echo "  It looks like postgresql://postgres.xxxx:PASSWORD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres"
  while :; do
    DB=$(ask "Paste it here (with your database password filled in)")
    case "$DB" in
      postgres://*|postgresql://*) ;;
      *) warn "That does not start with postgresql:// — please paste the full connection string."; continue ;;
    esac
    if printf '%s' "$DB" | grep -q '\[YOUR-PASSWORD\]'; then warn "Replace [YOUR-PASSWORD] with your Supabase database password."; continue; fi
    if printf '%s' "$DB" | grep -q "'"; then warn "The connection string contains a ' character. Please change the database password in Supabase to one without it."; continue; fi
    if printf '%s' "$DB" | grep -q ':6543/'; then warn "This is the transaction pooler (port 6543). Please use the Session pooler (port 5432)."; continue; fi
    break
  done
  echo
  read -r -s -p "  OpenAI API key (for news writing; input hidden; leave empty to add later): " OPENAI; echo
  MAIL_FROM_DEFAULT="aipolicy <no-reply@mail.$SITE>"
  # Two database roles (docs/OPERATIONS.md §5.4): the connection string you pasted (the owner) is used only for
  # migrations and backups; the server connects as "aipolicy_app", which can read and write rows but cannot change tables.
  APP_DB=$(runtime_url "$DB" aipolicy_app "$(openssl rand -hex 32)")
  umask 077
  cat > "$ENV_FILE" <<EOF
# Written by deploy/setup.sh on $(date -u +%Y-%m-%d). Keep this file private: it holds the server's secrets.
NODE_ENV=production
PORT=8787
TRUST_PROXY=1
MIGRATION_DATABASE_URL='$DB'
DATABASE_URL='$APP_DB'
DATABASE_APP_ROLE=aipolicy_app
API_DOMAIN=$API
ADMIN_DOMAIN=$ADMIN_DOMAIN
PUBLIC_API_URL=https://$API
PUBLIC_SITE_URL=https://$SITE
SITE_ORIGINS=https://$SITE,https://www.$SITE,https://localhost,capacitor://localhost
HASH_SECRET=$(secret_b64)
REPORT_ENCRYPTION_KEYS=1:$(secret_b64)
STAFF_TOTP_KEYS=1:$(secret_b64)
CONFIG_SECRETS_KEY=1:$(secret_b64)
RESEARCH_EXPORT_TOKEN=$(openssl rand -hex 32)
MAIL_WEBHOOK_SECRET=$(openssl rand -hex 32)
CAPTCHA_PROVIDER=none
SMTP_URL=
MAIL_FROM='$MAIL_FROM_DEFAULT'
CONTACT_INBOX=info@$SITE
# WhatsApp sign-in for reader accounts (optional, switched off): easiest in the admin panel, Settings -> Configuration
# (docs/WHATSAPP-SETUP.md). Values here win over the panel; after a change run: bash deploy/update.sh.
WHATSAPP_ENABLED=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_TEMPLATE_NAME=
WHATSAPP_TEMPLATE_LANG=
AI_ENABLED=1
AI_START_PAUSED=1
AI_PROVIDER_ORDER=openai,anthropic
OPENAI_API_KEY='$OPENAI'
OPENAI_MODEL=gpt-6-luna
ANTHROPIC_API_KEY=
VAPID_SUBJECT=mailto:info@$SITE
EOF
  chmod 600 "$ENV_FILE"
  ok "Settings written to deploy/.env (private, with freshly generated secrets)"
else
  ok "Keeping the existing settings"
  if convert_env_to_runtime_role; then ok "The server will connect as the database role aipolicy_app (migrations and backups stay with the owner); previous settings kept in deploy/.env.before-runtime-role"; CONVERTED=y; fi
fi
# Read settings as plain text (never executed: passwords may contain & $ < > and similar).
val() { grep -m1 "^$1=" "$ENV_FILE" | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//"; }
API_DOMAIN=$(val API_DOMAIN); ADMIN_DOMAIN=$(val ADMIN_DOMAIN); SITE=$(val PUBLIC_SITE_URL); SITE=${SITE#https://}
OPENAI_API_KEY=$(val OPENAI_API_KEY); SMTP_URL=$(val SMTP_URL)
# IndexNow (owner decision D6, docs/SEO-ARCHITECTURE.md §2.8): the key is public by design (the website serves it as
# https://aipolicy.ai/<key>.txt, site/public/). Added to settings that do not have it yet; empty it to switch IndexNow off.
INDEXNOW_KEY_DEFAULT=1ddb49e274619b4f24c1dd7a4f2979e2
if ! grep -q '^INDEXNOW_KEY=' "$ENV_FILE"; then printf 'INDEXNOW_KEY=%s\n' "$INDEXNOW_KEY_DEFAULT" >> "$ENV_FILE"; ok "IndexNow key added to deploy/.env"; fi

say "3/6  HTTPS and firewall"
{
  echo "# Written by deploy/setup.sh. Caddy fetches and renews the HTTPS certificates by itself."
  echo "# Limits at the edge (docs/OPERATIONS.md §5.5): slow or oversized requests are cut off before they reach the API;"
  echo "# the API itself limits requests per client and across all clients (RATE_LIMIT_GLOBAL_* in deploy/.env)."
  echo "{"
  echo "  servers {"
  echo "    timeouts {"
  echo "      read_header 10s"
  echo "      read_body 60s"
  echo "      idle 2m"
  echo "    }"
  echo "    max_header_size 16KB"
  echo "  }"
  echo "}"
  echo "(aipolicy_api) {"
  echo "  request_body {"
  echo "    max_size 11MB"
  echo "  }"
  echo "  reverse_proxy api:8787"
  echo "}"
  # Search engines (docs/SEO-ARCHITECTURE.md §2.5, WP-3): no answer of the API or the admin panel is ever a search
  # result (X-Robots-Tag: noindex). The API host stays crawlable, because the website's pages load their data from it
  # in the browser and a search engine that renders a page must be able to fetch that data; the noindex header keeps the
  # JSON itself out of the index. Exception: news photos, which illustrate indexed articles (og:image) and must be
  # indexable. The admin host is closed to every crawler. The website's sitemaps are on aipolicy.ai (the News sitemap
  # through a Netlify proxy). The website build reads /v1/seo/* directly: robots.txt and the header do not affect it.
  echo "(aipolicy_noindex) {"
  echo "  @noindex not path /v1/news/images/*"
  echo "  header @noindex {"
  echo "    X-Robots-Tag \"noindex, nofollow\""
  echo "    defer"
  echo "  }"
  echo "  header /robots.txt Content-Type \"text/plain; charset=utf-8\""
  echo "}"
  echo "$API_DOMAIN {"
  echo "  encode zstd gzip"
  echo "  import aipolicy_noindex"
  printf '%s\n' '  respond /robots.txt `User-agent: *' 'Disallow: /admin/' 'Disallow: /v1/account/' 'Disallow: /v1/seo/' 'Disallow: /v1/reports' 'Disallow: /v2/' 'Allow: /' '` 200'
  echo "  import aipolicy_api"
  echo "}"
  if [ -n "${ADMIN_DOMAIN:-}" ]; then
    echo "$ADMIN_DOMAIN {"
    echo "  encode zstd gzip"
    echo "  import aipolicy_noindex"
    printf '%s\n' '  respond /robots.txt `User-agent: *' 'Disallow: /' '` 200'
    echo "  redir / /admin/ 302"
    echo "  import aipolicy_api"
    echo "}"
  fi
} > "$DEPLOY_DIR/Caddyfile"
ok "HTTPS set up for $API_DOMAIN${ADMIN_DOMAIN:+ and $ADMIN_DOMAIN}"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null && ok "Firewall on: only SSH and the web ports (80, 443) are open"
fi
MYIP=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
for d in "$API_DOMAIN" ${ADMIN_DOMAIN:+"$ADMIN_DOMAIN"}; do
  RESOLVED=$(getent ahostsv4 "$d" 2>/dev/null | awk 'NR==1{print $1}' || true)
  if [ -z "$RESOLVED" ]; then warn "$d does not point anywhere yet. Add a DNS record: type A, name ${d%%."$SITE"*}, value $MYIP"
  elif ! (hostname -I 2>/dev/null || true) | tr " " "\n" | grep -qx "$RESOLVED"; then warn "$d points to $RESOLVED, not to this server ($MYIP). HTTPS starts working once the DNS record is corrected."
  else ok "$d points to this server"; fi
done

say "4/6  Building and starting (the first time takes about 5 minutes)"
# "up" itself fails when the API never becomes healthy (the worker waits for it): show the API's own lines, not Docker's.
docker compose -f "$DEPLOY_DIR/docker-compose.yml" build || die "The server could not be built. The lines above show why."
# As the owner: create the runtime role aipolicy_app (or reset its password), apply the migrations with its grants and
# check it can read but not change tables. Prints only ok / FAIL lines.
if ! setup_runtime_role; then
  if [ "${CONVERTED:-}" = y ]; then
    mv "$ENV_FILE.before-runtime-role" "$ENV_FILE"
    warn "The separate database role could not be set up (lines above). Kept the single database user as before; nothing else changed."
  else
    die "The database role could not be set up. The lines above show why (often: a wrong database password in the connection string). Correct deploy/.env, then run: bash deploy/setup.sh"
  fi
fi
if ! docker compose -f "$DEPLOY_DIR/docker-compose.yml" up -d; then
  docker compose -f "$DEPLOY_DIR/docker-compose.yml" logs --tail=30 api || true
  die "The server did not start. The lines above show why (often: a wrong database password in the connection string). Correct deploy/.env (or run this setup again and answer n to 'Keep them?'), then run: bash deploy/setup.sh"
fi
ok "Started: API and admin panel, worker, HTTPS, nightly backup"

say "5/6  Connecting to the database"
for i in $(seq 1 60); do
  if docker compose -f "$DEPLOY_DIR/docker-compose.yml" exec -T api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then ok "Server running and database ready"; break; fi
  [ "$i" = 60 ] && { docker compose -f "$DEPLOY_DIR/docker-compose.yml" logs --tail=30 api; die "The server did not start. The lines above show why (often: a wrong database password in the connection string)."; }
  sleep 5
done

say "6/6  Your admin account"
if [ "$REUSE" != "y" ] || [ "$(ask "Create (or reset) an admin account now? (y/n)" n)" = "y" ]; then
  EMAIL=$(ask "Your e-mail address")
  NAME=$(ask "Your name")
  # The owner's account is the Super Administrator (owner decision, 18 Nov 2026).
  docker compose -f "$DEPLOY_DIR/docker-compose.yml" exec -T api node dist/admin/create-admin.js "$EMAIL" "$NAME" --role super_admin
fi

say "Done."
echo "  Admin panel:  https://$API_DOMAIN/admin${ADMIN_DOMAIN:+   (or https://$ADMIN_DOMAIN)}"
echo "  Health check: https://$API_DOMAIN/v1/health"
echo "  Readiness:    https://$API_DOMAIN/v1/ready   (database, migrations, worker; for an uptime monitor: docs/OPERATIONS.md)"
echo "  Sign in with the temporary password above, choose your own, then set up two-step sign-in with an authenticator app (required)."
echo "  Save the ten recovery codes it shows in your password manager."
echo "  Next, once: load the Intelligence Hub data and the two studies with: bash deploy/first-data.sh"
[ -z "${OPENAI_API_KEY:-}" ] && warn "No OpenAI key yet: news collection runs, writing waits. Add it to deploy/.env, then run: bash deploy/update.sh"
[ -n "${OPENAI_API_KEY:-}" ] && [ -z "$(val OPENAI_MODEL)" ] && warn "OPENAI_MODEL is not set in deploy/.env: the AI stays off until it is (for example OPENAI_MODEL=gpt-6-luna), then run: bash deploy/update.sh"
[ -z "${SMTP_URL:-}" ] && warn "No e-mail service yet: e-mails are not sent. Add SMTP_URL to deploy/.env when you have one, then run: bash deploy/update.sh"
exit 0
