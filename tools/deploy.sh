#!/usr/bin/env bash
# Сборка production-версии и атомарный деплой на VPS под пользователем deploy.
# Вход — по ключу VPS_SSH_KEY или, если он пуст, по паролю VPS_USER_PASSWORD (sshpass).
# Скрипт не копирует .env и ключи на сервер; на VPS загружается только dist/spa.
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Использование: tools/deploy.sh [--dry-run] [--skip-build]

Что делает:
  1. Проверяет .env, локальные зависимости и SSH-доступ под VPS_USER
     (по ключу VPS_SSH_KEY или, если он пуст, по паролю VPS_USER_PASSWORD).
  2. Выполняет npm ci и npm run build (если не указан --skip-build).
  3. Загружает dist/spa во временный каталог релиза и переименовывает его
     в releases/<UTC-метка>.
  4. Атомарно переключает symlink current на новый релиз.
  5. Удаляет старые релизы, оставляя KEEP_RELEASES последних (текущий и
     предыдущий релизы защищены от удаления).
  6. Проверяет HTTPS, SPA-fallback и PDF; при ошибке подсказывает откат.

Флаги:
  --dry-run      Показать план действий без сборки, загрузки и изменений на сервере.
  --skip-build   Не запускать npm ci и сборку; использовать готовый dist/spa.
  -h, --help     Показать эту справку.
EOF
}

DRY_RUN=false
SKIP_BUILD=false

while (($# > 0)); do
  case "$1" in
    --dry-run) DRY_RUN=true ;;
    --skip-build) SKIP_BUILD=true ;;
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

load_env_file "$ENV_FILE"

VPS_PORT="${VPS_PORT:-22}"
VPS_USER="${VPS_USER:-deploy}"
VPS_APP_DIR="${VPS_APP_DIR:-/var/www/buyer-cabinet}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
VPS_SSH_KEY="${VPS_SSH_KEY:-}"
VPS_USER_PASSWORD="${VPS_USER_PASSWORD:-}"

require_env VPS_HOST VPS_DOMAIN
validate_host "$VPS_HOST" || die "VPS_HOST содержит недопустимые символы."
validate_domain "$VPS_DOMAIN" || die "VPS_DOMAIN должен быть корректным доменным именем."
validate_port "$VPS_PORT" || die "VPS_PORT должен быть целым числом от 1 до 65535."
validate_user "$VPS_USER" || die "VPS_USER содержит недопустимые символы."
validate_app_dir "$VPS_APP_DIR" || die "VPS_APP_DIR должен быть абсолютным путём без пробелов/метасимволов и не корнем (/)."
[[ "$KEEP_RELEASES" =~ ^[1-9][0-9]*$ ]] || die "KEEP_RELEASES должен быть целым положительным числом (обычно 5)."

require_cmd npm rsync ssh curl
configure_ssh_auth "$VPS_SSH_KEY" "$VPS_USER_PASSWORD" "$VPS_PORT" "VPS_SSH_KEY" "VPS_USER_PASSWORD"
AUTH_DESC="$(ssh_auth_description "$SSH_AUTH_MODE" "$SSH_KEY_PATH" "VPS_USER_PASSWORD")"

DIST_DIR="$ROOT_DIR/dist/spa"
RELEASE="$(date -u +%Y%m%dT%H%M%SZ)"
validate_release_name "$RELEASE" || die "Внутренняя ошибка: недопустимая метка релиза ${RELEASE}."
RELEASES_DIR="${VPS_APP_DIR}/releases"
RELEASE_DIR="${RELEASES_DIR}/${RELEASE}"
STAGING_REMOTE="${RELEASES_DIR}/.staging-${RELEASE}-$$"

SSH_TARGET="${VPS_USER}@${VPS_HOST}"

verify_artifacts() {
  [[ -f "${DIST_DIR}/index.html" ]] || die "Не найден ${DIST_DIR}/index.html. Соберите проект командой npm run build."
  [[ -f "${DIST_DIR}/materials/invoice-demo.pdf" ]] || die "Не найден ${DIST_DIR}/materials/invoice-demo.pdf. Проверьте public/materials и сборку."
  grep -q 'q-app' "${DIST_DIR}/index.html" || die "${DIST_DIR}/index.html не похож на SPA-сборку Quasar (нет #q-app)."
  if [[ "$(head -c 5 "${DIST_DIR}/materials/invoice-demo.pdf")" != "%PDF-" ]]; then
    die "Файл ${DIST_DIR}/materials/invoice-demo.pdf не является PDF (нет сигнатуры %PDF-)."
  fi
}

healthcheck() {
  local body
  local url

  url="https://${VPS_DOMAIN}/"
  if ! body="$(curl -fsS --max-time 20 --retry 5 --retry-delay 2 --retry-connrefused "$url")"; then
    warn "Healthcheck: не удалось получить ${url}. Проверьте DNS, сертификат и nginx."
    return 1
  fi
  if ! grep -q 'q-app' <<< "$body"; then
    warn "Healthcheck: ${url} не содержит ожидаемый маркер приложения (#q-app)."
    return 1
  fi

  url="https://${VPS_DOMAIN}/orders/853933"
  if ! body="$(curl -fsS --max-time 20 --retry 3 --retry-delay 2 --retry-connrefused "$url")"; then
    warn "Healthcheck: прямой маршрут ${url} недоступен (проверьте SPA-fallback nginx)."
    return 1
  fi
  if ! grep -q 'q-app' <<< "$body"; then
    warn "Healthcheck: ${url} не отдаёт SPA-приложение."
    return 1
  fi

  url="https://${VPS_DOMAIN}/materials/invoice-demo.pdf"
  if ! curl -fsSI --max-time 20 --retry 3 --retry-delay 2 --retry-connrefused "$url" | grep -qi '^content-type:[[:space:]]*application/pdf'; then
    warn "Healthcheck: ${url} не отдаётся с Content-Type application/pdf."
    return 1
  fi

  return 0
}

if $DRY_RUN; then
  log "DRY-RUN: релиз ${RELEASE}"
  if $SKIP_BUILD; then
    log "DRY-RUN: сборка пропускается (--skip-build); требуется готовый dist/spa."
    verify_artifacts
  else
    log "DRY-RUN: будут выполнены npm ci и npm run build в ${ROOT_DIR}."
  fi
  log "DRY-RUN: SSH ${VPS_USER}@${VPS_HOST}:${VPS_PORT} (${AUTH_DESC}), проверка ${RELEASES_DIR}."
  log "DRY-RUN: rsync dist/spa/ → ${STAGING_REMOTE}/, затем mv в ${RELEASE_DIR}."
  log "DRY-RUN: переключение ${VPS_APP_DIR}/current → releases/${RELEASE}; ротация до ${KEEP_RELEASES} релизов."
  log "DRY-RUN: healthcheck https://${VPS_DOMAIN}/, /orders/853933 и /materials/invoice-demo.pdf."
  log "DRY-RUN завершён. Команды на сервере не выполнялись."
  exit 0
fi

if $SKIP_BUILD; then
  log "Пропускаю сборку (--skip-build) и проверяю dist/spa..."
else
  log "Устанавливаю зависимости (npm ci)..."
  (cd "$ROOT_DIR" && npm ci) || die "npm ci завершился с ошибкой."
  log "Собираю production-версию (npm run build)..."
  (cd "$ROOT_DIR" && npm run build) || die "npm run build завершился с ошибкой."
fi
verify_artifacts

log "Проверяю SSH-доступ и каталоги на сервере..."
if ! "${SSH_BASE[@]}" "$SSH_TARGET" "test -d $(shell_quote "$RELEASES_DIR") && test -w $(shell_quote "$RELEASES_DIR") && command -v rsync >/dev/null 2>&1"; then
  die "Нет SSH-доступа под ${SSH_TARGET} (${AUTH_DESC}) или не готов каталог ${RELEASES_DIR}. Проверьте доступ и сначала выполните tools/bootstrap-vps.sh."
fi

STAGING_REMOTE=""
cleanup() {
  local exit_code=$?
  if [[ -n "${STAGING_REMOTE:-}" ]]; then
    "${SSH_BASE[@]}" "$SSH_TARGET" "rm -rf -- $(shell_quote "$STAGING_REMOTE")" >/dev/null 2>&1 || true
  fi
  return "$exit_code"
}
trap cleanup EXIT

STAGING_REMOTE="${RELEASES_DIR}/.staging-${RELEASE}-$$"

log "Создаю временный каталог релиза на сервере..."
"${SSH_BASE[@]}" "$SSH_TARGET" "mkdir -p -- $(shell_quote "$STAGING_REMOTE")" || die "Не удалось создать ${STAGING_REMOTE} на сервере."

log "Загружаю dist/spa/ на сервер (rsync)..."
RSYNC_RSH="$(rsync_remote_shell)"
rsync -az --delete --chmod=D755,F644 -e "$RSYNC_RSH" "${DIST_DIR}/" "${SSH_TARGET}:${STAGING_REMOTE}/" || die "rsync завершился с ошибкой; временный каталог будет удалён."

log "Фиксирую релиз ${RELEASE}..."
"${SSH_BASE[@]}" "$SSH_TARGET" "mv -T -- $(shell_quote "$STAGING_REMOTE") $(shell_quote "$RELEASE_DIR")" || die "Не удалось переименовать временный каталог в ${RELEASE_DIR}."
STAGING_REMOTE=""

read -r -d '' SWITCH_SCRIPT <<'REMOTE' || true
set -Eeuo pipefail
app_dir="$1"
release="$2"
keep="$3"
releases_dir="${app_dir}/releases"
release_dir="${releases_dir}/${release}"
current_link="${app_dir}/current"

[[ -f "${release_dir}/index.html" ]] || { echo "В релизе ${release} нет index.html" >&2; exit 1; }

next_link="${app_dir}/.current-next-$$"
ln -sfn "releases/${release}" "$next_link"
mv -T -- "$next_link" "$current_link"

current_name="$(basename "$(readlink -f "$current_link")")"

mapfile -t all_releases < <(find "$releases_dir" -mindepth 1 -maxdepth 1 -type d -name '20*' -printf '%f\n' | sort -r)
previous_name=""
for name in "${all_releases[@]}"; do
  if [[ "$name" != "$current_name" ]]; then
    previous_name="$name"
    break
  fi
done

# KEEP_RELEASES последних + защита текущего и предыдущего релизов.
index=0
for name in "${all_releases[@]}"; do
  index=$((index + 1))
  if ((index <= keep)) || [[ "$name" == "$current_name" ]] || [[ "$name" == "$previous_name" ]]; then
    continue
  fi
  case "$name" in
    '' | *[!A-Za-z0-9._-]*) continue ;;
  esac
  rm -rf -- "${releases_dir}/${name}"
done

echo "Текущий релиз: ${release}"
REMOTE

log "Переключаю current на ${RELEASE} и ротирую старые релизы..."
printf '%s\n' "$SWITCH_SCRIPT" | "${SSH_BASE[@]}" "$SSH_TARGET" "bash -s -- $(quote_args "$VPS_APP_DIR" "$RELEASE" "$KEEP_RELEASES")" || die "Не удалось переключить symlink current. Выполните tools/rollback.sh вручную после проверки."

log "Проверяю сайт по HTTPS..."
if ! healthcheck; then
  die "Деплой ${RELEASE} завершён, но healthcheck не прошёл. Выполните tools/rollback.sh для возврата на предыдущий релиз или проверьте nginx/сертификат."
fi

log "Деплой завершён: https://${VPS_DOMAIN} (релиз ${RELEASE})."
