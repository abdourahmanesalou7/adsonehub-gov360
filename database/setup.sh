#!/usr/bin/env bash
# =============================================================================
# ADS GOV360 — Script d'initialisation automatique de la base PostgreSQL réelle
# Concepteur : ADS ONEHUB
#
# Usage :
#   export DATABASE_URL="postgresql://user:password@host:5432/ads_gov360"
#   chmod +x database/setup.sh
#   ./database/setup.sh
#
# Option sans données de démonstration :
#   SKIP_SEED=1 ./database/setup.sh
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCHEMA_FILE="${SCRIPT_DIR}/schema.sql"
SEED_FILE="${SCRIPT_DIR}/seed.sql"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Erreur : la variable DATABASE_URL n'est pas définie."
  echo "Exemple : export DATABASE_URL=\"postgresql://postgres:motdepasse@localhost:5432/ads_gov360\""
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "Erreur : le client PostgreSQL 'psql' est introuvable. Installez postgresql-client."
  exit 1
fi

echo "==> [1/2] Création automatique de toutes les tables ADS GOV360..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SCHEMA_FILE"
echo "    Schéma appliqué avec succès."

if [ "${SKIP_SEED:-0}" != "1" ]; then
  echo "==> [2/2] Insertion idempotente des données initiales de démonstration..."
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SEED_FILE"
  echo "    Données initiales insérées."
else
  echo "==> [2/2] SKIP_SEED=1 détecté — insertion des données ignorée."
fi

echo ""
echo "Base de données ADS GOV360 prête à l'emploi."
