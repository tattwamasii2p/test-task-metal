#!/usr/bin/env bash
# Первичная настройка VPS (Ubuntu 22.04.x) под статический деплой кабинета покупателя.
# Запускается один раз (идемпотентно) под root по SSH ключу или паролю из .env.
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Использование: tools/bootstrap-vps.sh [--dry-run] [--skip-dns-check]

Что делает:
  1. Проверяет .env и A-запись домена VPS_DOMAIN (если не указан --skip-dns-check).
  2. Подключается к VPS по SSH под VPS_BOOTSTRAP_USER (по умолчанию root).
  3. Устанавливает nginx, rsync, certbot, python3-certbot-nginx, ufw, curl.
  4. Создаёт пользователя deploy, каталоги релизов и добавляет публичный SSH-ключ.
  5. Настраивает UFW (SSH-порт, 80, 443) и nginx с SPA-fallback и HTTPS.
  6. Выпускает сертификат Let's Encrypt, если задан LETSENCRYPT_EMAIL.

Флаги:
  --dry-run          Показать план действий без подключения к серверу.
  --skip-dns-check   Не проверять соответствие A-записи VPS_DOMAIN и VPS_HOST.
  -h, --help         Показать эту справку.
EOF
}

DRY_RUN=false
SKIP_DNS_CHECK=false

while (($# > 0)); do
  case "$1" in
    --dry-run) DRY_RUN=true ;;
    --skip-dns-check) SKIP_DNS_CHECK=true ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      die "Неизвестный аргумент: $1"
      ;;
  esac
  shift
done

ENV_FILE="$ROOT_DIR/.env"
load_env_file "$ENV_FILE"

VPS_PORT="${VPS_PORT:-22}"
VPS_BOOTSTRAP_USER="${VPS_BOOTSTRAP_USER:-root}"
VPS_USER="${VPS_USER:-deploy}"
VPS_APP_DIR="${VPS_APP_DIR:-/var/www/buyer-cabinet}"
VPS_BOOTSTRAP_SSH_KEY="${VPS_BOOTSTRAP_SSH_KEY:-}"
VPS_BOOTSTRAP_USER_PASSWORD="${VPS_BOOTSTRAP_USER_PASSWORD:-}"
LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:-}"

require_env VPS_HOST VPS_DOMAIN VPS_SSH_KEY
validate_host "$VPS_HOST" || die "VPS_HOST должен быть IPv4-адресом или доменом без пробелов и спецсимволов."
validate_ipv4 "$VPS_HOST" || die "VPS_HOST должен быть публичным IPv4-адресом (например, 203.0.113.10)."
validate_domain "$VPS_DOMAIN" || die "VPS_DOMAIN должен быть корректным доменным именем (например, demo.example.ru)."
validate_port "$VPS_PORT" || die "VPS_PORT должен быть целым числом от 1 до 65535."
validate_user "$VPS_BOOTSTRAP_USER" || die "VPS_BOOTSTRAP_USER содержит недопустимые символы."
validate_user "$VPS_USER" || die "VPS_USER содержит недопустимые символы."
validate_app_dir "$VPS_APP_DIR" || die "VPS_APP_DIR должен быть абсолютным путём без пробелов/метасимволов и не корнем (/)."

if [[ -n "$LETSENCRYPT_EMAIL" ]] && [[ ! "$LETSENCRYPT_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  die "LETSENCRYPT_EMAIL не похож на email-адрес."
fi

DEPLOY_KEY_PATH="$(expand_home "$VPS_SSH_KEY")"
DEPLOY_PUBKEY_PATH="${DEPLOY_KEY_PATH}.pub"
BOOTSTRAP_KEY_RAW="${VPS_BOOTSTRAP_SSH_KEY:-$VPS_SSH_KEY}"
BOOTSTRAP_KEY_PATH="$(expand_home "$BOOTSTRAP_KEY_RAW")"

[[ -r "$DEPLOY_PUBKEY_PATH" ]] || die "Не найден публичный ключ ${DEPLOY_PUBKEY_PATH}. Создайте ключ (ssh-keygen -t ed25519) или поправьте VPS_SSH_KEY."
DEPLOY_PUBKEY="$(tr -d '\r' < "$DEPLOY_PUBKEY_PATH")"
[[ -n "$DEPLOY_PUBKEY" ]] || die "Файл ${DEPLOY_PUBKEY_PATH} пуст."
[[ "$DEPLOY_PUBKEY" != *$'\n'* ]] || die "Файл ${DEPLOY_PUBKEY_PATH} должен содержать ровно один публичный ключ."
[[ "$DEPLOY_PUBKEY" =~ ^(ssh-|ecdsa-|sk-) ]] || die "Файл ${DEPLOY_PUBKEY_PATH} не похож на публичный SSH-ключ."

if [[ -n "$VPS_BOOTSTRAP_USER_PASSWORD" ]]; then
  require_cmd ssh sshpass
  export SSHPASS="$VPS_BOOTSTRAP_USER_PASSWORD"
  SSH_ROOT_BASE=(sshpass -e ssh -p "$VPS_PORT" -o ConnectTimeout=15 -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
  SSH_ROOT_BASE+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
else
  [[ -r "$BOOTSTRAP_KEY_PATH" ]] || die "Не найден приватный ключ ${BOOTSTRAP_KEY_PATH}. Проверьте VPS_BOOTSTRAP_SSH_KEY/VPS_SSH_KEY."
  require_cmd ssh
  SSH_ROOT_BASE=(ssh -p "$VPS_PORT" -o ConnectTimeout=15 -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
  SSH_ROOT_BASE+=(-i "$BOOTSTRAP_KEY_PATH" -o BatchMode=yes -o IdentitiesOnly=yes)
fi

ROOT_TARGET="${VPS_BOOTSTRAP_USER}@${VPS_HOST}"

# --- Проверка DNS -----------------------------------------------------------

resolve_ipv4() {
  local domain="$1"
  if command -v dig >/dev/null 2>&1; then
    dig +short A "$domain" @1.1.1.1 2>/dev/null | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | sort -u || true
  elif command -v getent >/dev/null 2>&1; then
    getent ahostsv4 "$domain" 2>/dev/null | awk '{print $1}' | sort -u || true
  else
    return 1
  fi
}

if $SKIP_DNS_CHECK; then
  warn "Проверка DNS пропущена (--skip-dns-check)."
else
  if ! resolved_ips="$(resolve_ipv4 "$VPS_DOMAIN")"; then
    die "Не найдены dig/getent для проверки DNS. Установите dnsutils или запустите с --skip-dns-check."
  fi
  if [[ -z "$resolved_ips" ]]; then
    die "A-запись для ${VPS_DOMAIN} пока не найдена. Создайте A-запись на ${VPS_HOST} и повторите (или --skip-dns-check)."
  fi
  if ! grep -qxF "$VPS_HOST" <<< "$resolved_ips"; then
    die "A-запись ${VPS_DOMAIN} указывает на [$(tr '\n' ' ' <<< "$resolved_ips")], а не на VPS_HOST=${VPS_HOST}. Обновите DNS или используйте --skip-dns-check."
  fi
  log "DNS: ${VPS_DOMAIN} → ${VPS_HOST} (подтверждено)."
fi

# --- Удалённый скрипт настройки --------------------------------------------

read -r -d '' REMOTE_SCRIPT <<'REMOTE' || true
set -Eeuo pipefail

domain="$1"
deploy_user="$2"
app_dir="$3"
pubkey="$4"
le_email="$5"
ssh_port="$6"

log() { printf '[vps] %s\n' "$*"; }
fail() { printf '[vps] ОШИБКА: %s\n' "$*" >&2; exit 1; }

[[ -n "$domain" && -n "$deploy_user" && -n "$app_dir" && -n "$pubkey" ]] || fail "Не переданы обязательные аргументы настройки."
case "$app_dir" in
  /|''|*' '*|*'..'*) fail "Недопустимый VPS_APP_DIR: $app_dir" ;;
esac

export DEBIAN_FRONTEND=noninteractive
log "Устанавливаю пакеты (nginx, rsync, certbot, python3-certbot-nginx, ufw, curl)..."
apt-get update -y
apt-get install -y nginx rsync certbot python3-certbot-nginx ufw curl

if ! id -u "$deploy_user" >/dev/null 2>&1; then
  log "Создаю пользователя ${deploy_user}..."
  useradd --create-home --shell /bin/bash "$deploy_user"
else
  log "Пользователь ${deploy_user} уже существует."
fi

deploy_home="$(getent passwd "$deploy_user" | cut -d: -f6)"
[[ -n "$deploy_home" ]] || fail "Не удалось определить домашний каталог пользователя ${deploy_user}."

install -d -m 0700 -o "$deploy_user" -g "$deploy_user" "${deploy_home}/.ssh"
auth_file="${deploy_home}/.ssh/authorized_keys"
touch "$auth_file"
chown "${deploy_user}:${deploy_user}" "$auth_file"
chmod 600 "$auth_file"

if ! grep -qxF -- "$pubkey" "$auth_file"; then
  if [[ -s "$auth_file" ]] && [[ "$(tail -c 1 "$auth_file" | wc -l)" -eq 0 ]]; then
    printf '\n' >> "$auth_file"
  fi
  printf '%s\n' "$pubkey" >> "$auth_file"
  log "Публичный ключ добавлен пользователю ${deploy_user}."
else
  log "Публичный ключ уже присутствует у пользователя ${deploy_user}."
fi

log "Готовлю каталоги приложения: ${app_dir}"
install -d -m 0755 -o "$deploy_user" -g "$deploy_user" "$app_dir"
install -d -m 0755 -o "$deploy_user" -g "$deploy_user" "${app_dir}/releases"

log "Настраиваю UFW (SSH-порт ${ssh_port}, 80, 443)..."
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow "${ssh_port}/tcp" >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

install -d -m 0755 /var/www/letsencrypt
chown -R www-data:www-data /var/www/letsencrypt

cat > /etc/nginx/snippets/buyer-cabinet-headers.conf <<'EOF'
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), geolocation=(), microphone=()" always;
EOF

site_available="/etc/nginx/sites-available/buyer-cabinet.conf"
site_enabled="/etc/nginx/sites-enabled/buyer-cabinet.conf"

write_app_locations() {
  cat <<EOF
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        include snippets/buyer-cabinet-headers.conf;
    }

    location /assets/ {
        try_files \$uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        include snippets/buyer-cabinet-headers.conf;
    }

    location /materials/ {
        try_files \$uri =404;
        add_header Cache-Control "public, max-age=86400" always;
        include snippets/buyer-cabinet-headers.conf;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
EOF
}

write_http_config() {
  {
    cat <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${domain};

    root ${app_dir}/current;
    index index.html;

    server_tokens off;
    charset utf-8;

    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml font/woff2;

    include snippets/buyer-cabinet-headers.conf;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
        default_type "text/plain";
        allow all;
    }

EOF
    write_app_locations
    cat <<'EOF'
}
EOF
  } > "$site_available"
}

write_https_config() {
  {
    cat <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${domain};

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
        default_type "text/plain";
        allow all;
    }

    location / {
        return 301 https://\$host\$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name ${domain};

    ssl_certificate /etc/letsencrypt/live/${domain}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${domain}/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    root ${app_dir}/current;
    index index.html;

    server_tokens off;
    charset utf-8;

    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml font/woff2;

    include snippets/buyer-cabinet-headers.conf;

EOF
    write_app_locations
    cat <<'EOF'
}
EOF
  } > "$site_available"
}

apply_nginx() {
  ln -sfn "$site_available" "$site_enabled"
  nginx -t
  systemctl enable nginx >/dev/null 2>&1 || true
  if systemctl is-active --quiet nginx; then
    systemctl reload nginx
  else
    systemctl start nginx
  fi
}

cert_dir="/etc/letsencrypt/live/${domain}"

if [[ -f "${cert_dir}/fullchain.pem" ]]; then
  log "Сертификат для ${domain} уже существует — применяю HTTPS-конфигурацию."
  write_https_config
  apply_nginx
  certbot renew --dry-run --non-interactive
elif [[ -n "$le_email" ]]; then
  log "Пишу HTTP-конфигурацию nginx и выпускаю сертификат Let's Encrypt для ${domain}..."
  write_http_config
  apply_nginx
  certbot --nginx --non-interactive --agree-tos --no-eff-email -m "$le_email" --redirect -d "$domain"
  [[ -f "${cert_dir}/fullchain.pem" ]] || fail "Certbot завершился без сертификата в ${cert_dir}."
  write_https_config
  apply_nginx
  log "Проверяю автопродление сертификата (certbot renew --dry-run)..."
  certbot renew --dry-run --non-interactive
else
  warn_msg="LETSENCRYPT_EMAIL не задан: HTTPS-сертификат не выпущен, сайт пока работает по HTTP. Заполните LETSENCRYPT_EMAIL в .env и повторите bootstrap."
  log "ВНИМАНИЕ: ${warn_msg}"
  write_http_config
  apply_nginx
fi

log "Готово. Проверьте вход под ${deploy_user} и выполните tools/deploy.sh."
REMOTE

if $DRY_RUN; then
  log "DRY-RUN: подключение к ${ROOT_TARGET}:${VPS_PORT} не выполняется."
  log "DRY-RUN: будут установлены nginx, rsync, certbot, python3-certbot-nginx, ufw, curl."
  log "DRY-RUN: пользователь ${VPS_USER}, каталоги ${VPS_APP_DIR}/releases, UFW (${VPS_PORT}, 80, 443)."
  log "DRY-RUN: nginx для ${VPS_DOMAIN}, root ${VPS_APP_DIR}/current; SPA-fallback и заголовки кэширования."
  if [[ -n "$LETSENCRYPT_EMAIL" ]]; then
    log "DRY-RUN: на сервере будет проверен существующий сертификат ${VPS_DOMAIN}; при отсутствии — выпуск Let's Encrypt (email ${LETSENCRYPT_EMAIL}) и certbot renew --dry-run."
  else
    log "DRY-RUN: LETSENCRYPT_EMAIL пуст — новый сертификат выпускаться не будет (только HTTP, если сертификата ещё нет)."
  fi
  log "DRY-RUN завершён. Для реального запуска уберите --dry-run."
  exit 0
fi

log "Подключаюсь к ${ROOT_TARGET}:${VPS_PORT} и настраиваю VPS..."
remote_command="bash -s -- $(quote_args "$VPS_DOMAIN" "$VPS_USER" "$VPS_APP_DIR" "$DEPLOY_PUBKEY" "$LETSENCRYPT_EMAIL" "$VPS_PORT")"
printf '%s\n' "$REMOTE_SCRIPT" | "${SSH_ROOT_BASE[@]}" "$ROOT_TARGET" "$remote_command"

log "Bootstrap завершён. Следующий шаг: tools/deploy.sh (после заполнения LETSENCRYPT_EMAIL, если HTTPS ещё не настроен)."
