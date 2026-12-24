# Base de données ADS GOV360 (PostgreSQL)

Ce dossier contient les scripts exécutables permettant de créer automatiquement votre **vraie base de données relationnelle** (PostgreSQL / Supabase / Neon / Cloud SQL) avec l'ensemble des **18 tables**, contraintes, index et triggers.

En attendant la connexion à votre base réelle, l'application fonctionne sur une **base fictive persistée** (`server/data/db.json`) qui conserve toutes les demandes citoyennes, paiements de démonstration, documents et journaux d'audit entre les redémarrages.

## Contenu du dossier

- `schema.sql` — DDL complet (ministères, catégories, utilisateurs, procédures, documents, versions, workflow, types de demandes, critères, demandes citoyennes, pièces jointes/déclarations, historique des statuts, paiements, quittances, signalements, requêtes IA sans réponse, journal d'audit, paramètres IA).
- `seed.sql` — Données initiales idempotentes (`ON CONFLICT DO NOTHING`) pour démarrer rapidement.
- `setup.sh` — Script d'exécution automatique en une commande.

## Déploiement en une commande

```bash
export DATABASE_URL="postgresql://UTILISATEUR:MOT_DE_PASSE@HOTE:5432/ads_gov360"
chmod +x database/setup.sh
./database/setup.sh
```

Pour créer uniquement les tables vides sans données fictives :

```bash
SKIP_SEED=1 ./database/setup.sh
```

Ou directement avec `psql` (sans bash) :

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/seed.sql
```

## Export depuis l'application

Depuis l'interface **Superadmin → Base de données & SQL**, vous pouvez également consulter l'état de la base fictive active, télécharger `schema.sql`, `seed.sql` et `setup.sh`, ou réinitialiser les données de démonstration.
