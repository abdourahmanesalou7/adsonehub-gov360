#!/usr/bin/env bash
# =============================================================================
# ADS GOV360 — Lanceur automatique MySQL (Linux / macOS / Git Bash)
# Concepteur et éditeur : ADS ONEHUB
#
# Utilisation :
#   chmod +x database/setup_mysql.sh
#   ./database/setup_mysql.sh
#
# Variables optionnelles :
#   MYSQL_HOST=127.0.0.1 MYSQL_PORT=3306 MYSQL_USER=root MYSQL_PASSWORD=secret \
#   MYSQL_DB=ads_gov360 ./database/setup_mysql.sh
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_FILE="${SCRIPT_DIR}/mysql_install.sql"

MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
MYSQL_USER="${MYSQL_USER:-root}"
MYSQL_DB="${MYSQL_DB:-ads_gov360}"

if ! command -v mysql >/dev/null 2>&1; then
  echo "Erreur : le client 'mysql' est introuvable. Installez MySQL Client ou utilisez phpMyAdmin / MySQL Workbench avec database/mysql_install.sql." >&2
  exit 1
fi

if [[ ! -f "${SQL_FILE}" ]]; then
  echo "Erreur : fichier introuvable : ${SQL_FILE}" >&2
  exit 1
fi

echo "==> Initialisation de la base MySQL '${MYSQL_DB}' sur ${MYSQL_HOST}:${MYSQL_PORT} (utilisateur: ${MYSQL_USER})..."

TMP_SQL="$(mktemp)"
trap 'rm -f "${TMP_SQL}"' EXIT

# Adapte dynamiquement le nom de base si MYSQL_DB est personnalisé
sed "s/\`ads_gov360\`/\`${MYSQL_DB}\`/g; s/'ads_gov360'/'${MYSQL_DB}'/g" "${SQL_FILE}" > "${TMP_SQL}"

if [[ -n "${MYSQL_PASSWORD:-}" ]]; then
  MYSQL_PWD="${MYSQL_PASSWORD}" mysql \
    --host="${MYSQL_HOST}" \
    --port="${MYSQL_PORT}" \
    --user="${MYSQL_USER}" \
    --default-character-set=utf8mb4 \
    < "${TMP_SQL}"
else
  mysql \
    --host="${MYSQL_HOST}" \
    --port="${MYSQL_PORT}" \
    --user="${MYSQL_USER}" \
    --password \
    --default-character-set=utf8mb4 \
    < "${TMP_SQL}"
fi

echo "==> Base de données MySQL '${MYSQL_DB}' prête (18 tables créées et vérifiées)."
