#!/usr/bin/env bash
# Общие функции для скриптов в tools/. Подключается через source.

if [[ -z "${BASH_VERSION:-}" ]]; then
  echo "Скрипты tools/ требуют bash." >&2
  exit 1
fi

TOOLS_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$TOOLS_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"

log() {
  printf '[buyer-cabinet] %s\n' "$*"
}

warn() {
  printf '[buyer-cabinet] ВНИМАНИЕ: %s\n' "$*" >&2
}

die() {
  printf '[buyer-cabinet] ОШИБКА: %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  local cmd
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || die "Не найдена команда «$cmd». Установите её и повторите запуск."
  done
}

require_env() {
  local name
  for name in "$@"; do
    if [[ -z "${!name:-}" ]]; then
      die "В .env не задана обязательная переменная $name. Скопируйте .env.template в .env и заполните значения."
    fi
  done
}

# Загружает простой .env без выполнения кода из файла.
# Поддерживаются строки KEY=VALUE, export KEY=VALUE, кавычки и комментарии.
# Значения с пробелами можно указывать без кавычек (как VITE_APP_NAME=Кабинет покупателя).
load_env_file() {
  local file="${1:-$ENV_FILE}"
  local line key value line_no=0

  [[ -f "$file" ]] || die "Файл не найден: $file. Скопируйте .env.template в .env и заполните значения."
  [[ -r "$file" ]] || die "Нет прав на чтение файла $file."

  while IFS= read -r line || [[ -n "$line" ]]; do
    line_no=$((line_no + 1))
    line="${line%$'\r'}"

    [[ "$line" =~ ^[[:space:]]*$ ]] && continue
    [[ "$line" =~ ^[[:space:]]*# ]] && continue

    if [[ ! "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=(.*)$ ]]; then
      die "Некорректная строка ${line_no} в ${file}. Ожидается KEY=VALUE."
    fi

    key="${BASH_REMATCH[2]}"
    value="${BASH_REMATCH[3]}"

    # Убираем пробелы по краям значения.
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"

    if [[ ${#value} -ge 2 && "${value:0:1}" == '"' && "${value: -1}" == '"' ]]; then
      value="${value:1:${#value}-2}"
    elif [[ ${#value} -ge 2 && "${value:0:1}" == "'" && "${value: -1}" == "'" ]]; then
      value="${value:1:${#value}-2}"
    else
      # Комментарий в конце строки: пробел + #.
      if [[ "$value" =~ ^(.*[^[:space:]])[[:space:]]+#.*$ ]]; then
        value="${BASH_REMATCH[1]}"
      fi
    fi

    printf -v "$key" '%s' "$value"
    export "${key?}"
  done < "$file"
}

expand_home() {
  local path="$1"
  if [[ "$path" == "~" ]]; then
    printf '%s' "$HOME"
  elif [[ "$path" == "~/"* ]]; then
    printf '%s/%s' "$HOME" "${path#\~/}"
  else
    printf '%s' "$path"
  fi
}

validate_domain() {
  local domain="$1"
  [[ "$domain" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$ ]]
}

validate_ipv4() {
  local ip="$1"
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  local octet
  local -a octets
  IFS='.' read -r -a octets <<< "$ip"
  for octet in "${octets[@]}"; do
    ((10#$octet >= 0 && 10#$octet <= 255)) || return 1
  done
}

validate_host() {
  local host="$1"
  [[ "$host" =~ ^[A-Za-z0-9.:-]+$ ]]
}

validate_port() {
  local port="$1"
  [[ "$port" =~ ^[0-9]{1,5}$ ]] && ((10#$port >= 1 && 10#$port <= 65535))
}

validate_user() {
  local user="$1"
  [[ "$user" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]]
}

validate_release_name() {
  local name="$1"
  [[ "$name" =~ ^[0-9]{8}T[0-9]{6}Z(-[0-9]+)?$ ]]
}

# VPS_APP_DIR должен быть абсолютным путём без пробелов/метасимволов и не корнем.
validate_app_dir() {
  local dir="$1"
  [[ "$dir" == /* ]] || return 1
  [[ "$dir" =~ ^/[A-Za-z0-9._/-]+$ ]] || return 1
  [[ "$dir" != "/" ]] || return 1
  [[ "$dir" != *"/../"* && "$dir" != *"/.." && "$dir" != *"/./"* && "$dir" != *"/." ]] || return 1
  [[ "$dir" != *"//"* ]] || return 1
}

shell_quote() {
  printf '%q' "$1"
}

quote_args() {
  local arg
  for arg in "$@"; do
    printf '%q ' "$arg"
  done
}

# Собирает массив SSH-опций в глобальные переменные:
# SSH_BASE=(ssh ...) — без адресата, SSH_TARGET=user@host.
# Ключ должен быть проверен заранее.
build_ssh_base() {
  local key_path="$1"
  local port="$2"

  SSH_BASE=(ssh -p "$port" -o ConnectTimeout=15 -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
  SSH_BASE+=(-i "$key_path" -o BatchMode=yes -o IdentitiesOnly=yes)
}

# Вход по паролю через sshpass -e: пароль берётся из SSHPASS и не попадает в аргументы.
build_ssh_password_base() {
  local port="$1"

  require_cmd ssh sshpass
  SSH_BASE=(sshpass -e ssh -p "$port" -o ConnectTimeout=15 -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
  SSH_BASE+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no -o NumberOfPasswordPrompts=1)
}

# Настраивает SSH_BASE: ключ, если он задан, иначе пароль.
# Аргументы: key_raw password port key_label password_label.
# Результат: SSH_AUTH_MODE=key|password, SSH_KEY_PATH (для ключа), SSHPASS (для пароля).
configure_ssh_auth() {
  local key_raw="$1"
  local password="$2"
  local port="$3"
  local key_label="$4"
  local password_label="$5"

  SSH_AUTH_MODE=""
  SSH_KEY_PATH=""

  if [[ -n "$key_raw" ]]; then
    SSH_KEY_PATH="$(expand_home "$key_raw")"
    [[ -f "$SSH_KEY_PATH" ]] || die "Не найден файл приватного SSH-ключа ${SSH_KEY_PATH}. Проверьте ${key_label} в .env или оставьте переменную пустой для входа по паролю (${password_label})."
    [[ -r "$SSH_KEY_PATH" ]] || die "Нет прав на чтение приватного SSH-ключа ${SSH_KEY_PATH}."
    require_cmd ssh
    SSH_AUTH_MODE="key"
    build_ssh_base "$SSH_KEY_PATH" "$port"
    return 0
  fi

  if [[ -z "$password" ]]; then
    die "Не задан SSH-ключ (${key_label}) и пуст пароль (${password_label}). Укажите путь к ключу или пароль в .env."
  fi
  if [[ "$password" == *$'\n'* || "$password" == *$'\r'* ]]; then
    die "${password_label} не должен содержать переводы строк."
  fi

  export SSHPASS="$password"
  SSH_AUTH_MODE="password"
  build_ssh_password_base "$port"
}

# Короткое описание способа входа для логов и dry-run (без секретов).
ssh_auth_description() {
  local mode="$1"
  local key_path="$2"
  local password_label="$3"

  if [[ "$mode" == "key" ]]; then
    printf 'ключ %s' "$key_path"
  else
    printf 'пароль из %s (sshpass)' "$password_label"
  fi
}

rsync_remote_shell() {
  local quoted=""
  local arg
  for arg in "${SSH_BASE[@]}"; do
    quoted+="$(printf '%q' "$arg") "
  done
  printf '%s' "${quoted% }"
}
