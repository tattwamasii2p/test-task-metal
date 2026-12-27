#!/usr/bin/env bash
# Атомарный откат current на предыдущий или указанный релиз с проверкой сайта.
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Использование: tools/rollback.sh [--dry-run] [RELEASE]

Без аргумента RELEASE переключает current на предыдущий (самый свежий из
остальных) релиз в releases/. Можно указать конкретное имя релиза, например
20261228T101500Z.

Флаги:
  --dry-run   Только показать, какой релиз будет выбран; не переключать.
  -h, --help  Показать эту справку.
EOF
}

DRY_RUN=false
REQUESTED_RELEASE=""

while (($# > 0)); do
  case "$1" in
    --dry-run) DRY_RUN=true ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      usage >&2
      die "Неизвестный аргумент: $1"
      ;;
    *)
      [[ -z "$REQUESTED_RELEASE" ]] || die "Можно указать только один релиз."
      REQUESTED_RELEASE="$1"
      ;;
  esac
  shift
done

if [[ -n "$REQUESTED_RELEASE" ]]; then
  validate_release_name "$REQUESTED_RELEASE" || die "Некорректное имя релиза «${REQUESTED_RELEASE}». Ожидается формат 20261228T101500Z."
fi

load_env_file "$ENV_FILE"

VPS_PORT="${VPS_PORT:-22}"
VPS_USER="${VPS_USER:-deploy}"
VPS_APP_DIR="${VPS_APP_DIR:-/var/www/buyer-cabinet}"

require_env VPS_HOST VPS_DOMAIN VPS_SSH_KEY
validate_host "$VPS_HOST" || die "VPS_HOST содержит недопустимые символы."
validate_domain "$VPS_DOMAIN" || die "VPS_DOMAIN должен быть корректным доменным именем."
validate_port "$VPS_PORT" || die "VPS_PORT должен быть целым числом от 1 до 65535."
validate_user "$VPS_USER" || die "VPS_USER содержит недопустимые символы."
validate_app_dir "$VPS_APP_DIR" || die "VPS_APP_DIR должен быть абсолютным путём без пробелов/метасимволов и не корнем (/)."

SSH_KEY_PATH="$(expand_home "$VPS_SSH_KEY")"
[[ -r "$SSH_KEY_PATH" ]] || die "Не найден приватный SSH-ключ ${SSH_KEY_PATH}. Проверьте VPS_SSH_KEY в .env."
[[ -f "$SSH_KEY_PATH" ]] || die "VPS_SSH_KEY должен указывать на файл приватного ключа."

require_cmd ssh curl

SSH_TARGET="${VPS_USER}@${VPS_HOST}"
build_ssh_base "$SSH_KEY_PATH" "$VPS_PORT"

read -r -d '' ROLLBACK_SCRIPT <<'REMOTE' || true
set -Eeuo pipefail
app_dir="$1"
requested="$2"
mode="$3"
releases_dir="${app_dir}/releases"
current_link="${app_dir}/current"

[[ -d "$releases_dir" ]] || { echo "Не найден каталог релизов ${releases_dir}." >&2; exit 1; }

current_name=""
if [[ -L "$current_link" ]]; then
  current_name="$(basename "$(readlink -f "$current_link")")"
fi

if [[ -n "$requested" ]]; then
  target="$requested"
else
  mapfile -t all_releases < <(find "$releases_dir" -mindepth 1 -maxdepth 1 -type d -name '20*' -printf '%f\n' | sort -r)
  target=""
  if [[ -z "$current_name" ]]; then
    target="${all_releases[0]:-}"
  else
    # Предыдущий по времени релиз (для последнего релиза — предпоследний).
    found_current=0
    for name in "${all_releases[@]}"; do
      if ((found_current == 1)); then
        target="$name"
        break
      fi
      if [[ "$name" == "$current_name" ]]; then
        found_current=1
      fi
    done
  fi
  if [[ -z "$target" ]]; then
    echo "Для текущего релиза ${current_name:-не определён} нет более старого релиза. Укажите RELEASE явно или проверьте ${releases_dir}." >&2
    exit 1
  fi
fi

target_dir="${releases_dir}/${target}"
if [[ ! -f "${target_dir}/index.html" ]]; then
  echo "Релиз ${target} не найден или в нём нет index.html." >&2
  exit 1
fi

if [[ "$target" == "$current_name" ]]; then
  echo "Релиз ${target} уже активен."
  echo "PLAN_CURRENT=${current_name}"
  echo "PLAN_TARGET=${target}"
  exit 0
fi

if [[ "$mode" == "plan" ]]; then
  echo "PLAN_CURRENT=${current_name}"
  echo "PLAN_TARGET=${target}"
  exit 0
fi

next_link="${app_dir}/.current-next-$$"
ln -sfn "releases/${target}" "$next_link"
mv -T -- "$next_link" "$current_link"
echo "PLAN_CURRENT=${current_name}"
echo "PLAN_TARGET=${target}"
echo "ROLLBACK_DONE=1"
REMOTE

mode="apply"
if $DRY_RUN; then
  mode="plan"
fi

plan_output="$(printf '%s\n' "$ROLLBACK_SCRIPT" | "${SSH_BASE[@]}" "$SSH_TARGET" "bash -s -- $(quote_args "$VPS_APP_DIR" "$REQUESTED_RELEASE" "$mode")")" || die "Не удалось выполнить откат на сервере. Проверьте SSH-доступ и наличие релизов в ${VPS_APP_DIR}/releases."

plan_current="$(sed -n 's/^PLAN_CURRENT=//p' <<< "$plan_output" | head -n 1)"
plan_target="$(sed -n 's/^PLAN_TARGET=//p' <<< "$plan_output" | head -n 1)"
[[ -n "$plan_target" ]] || die "Сервер не сообщил целевой релиз. Ответ: ${plan_output}"

if $DRY_RUN; then
  log "DRY-RUN: текущий релиз ${plan_current:-не определён} → целевой ${plan_target}; переключение не выполняется."
  exit 0
fi

if [[ "$plan_current" == "$plan_target" ]]; then
  log "Релиз ${plan_target} уже активен; переключение не требуется."
else
  log "Переключил current: ${plan_current:-не определён} → ${plan_target}."
fi

log "Проверяю сайт по HTTPS..."
body=""
if ! body="$(curl -fsS --max-time 20 --retry 5 --retry-delay 2 --retry-connrefused "https://${VPS_DOMAIN}/")"; then
  die "После отката сайт https://${VPS_DOMAIN}/ недоступен. Проверьте nginx, сертификат и каталог релиза."
fi
if ! grep -q 'q-app' <<< "$body"; then
  die "После отката https://${VPS_DOMAIN}/ не содержит ожидаемый маркер приложения (#q-app)."
fi

log "Откат завершён: https://${VPS_DOMAIN} (релиз ${plan_target})."
