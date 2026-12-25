# Base de données ADS GOV360 (MySQL 8+ & PostgreSQL)

Ce dossier contient les scripts exécutables permettant de créer automatiquement votre **vraie base de données relationnelle** (au choix **MySQL 8.0+ / MariaDB 10.6+** ou **PostgreSQL / Supabase / Neon / Cloud SQL**) avec l'ensemble des **18 tables**, clés étrangères, contraintes d'intégrité et données initiales.

En attendant la connexion à votre base réelle, l'application fonctionne sur une **base fictive persistée** (`server/data/db.json`) qui conserve toutes les demandes citoyennes, pièces téléversées, paiements de démonstration, documents et journaux d'audit.

---

## Option A — MySQL 8.0+ / MariaDB 10.6+ (recommandé en local, XAMPP, WAMP, Laragon, cPanel)

### 1. En 1 seule commande (tout-en-un)

```bash
mysql -u root -p < database/mysql_install.sql
```

Ce fichier unique (`database/mysql_install.sql`) :
- crée automatiquement la base `ads_gov360` en `utf8mb4_unicode_ci` ;
- crée les **18 tables InnoDB** (incluant `application_documents` pour le téléversement, le hash SHA-256, l'analyse IA et la validation humaine obligatoire) ;
- insère les données de démonstration de manière idempotente (`INSERT IGNORE`) ;
- affiche le nombre de tables créées pour confirmer le succès.

### 2. Par script exécutable

- **Linux / macOS / Git Bash** :
  ```bash
  chmod +x database/setup_mysql.sh
  ./database/setup_mysql.sh
  ```
- **Windows (XAMPP / WAMP / Laragon)** :
  Double-cliquez sur `database/setup_mysql.bat`.

### 3. Via phpMyAdmin / MySQL Workbench / DBeaver

Ouvrez l'onglet **Importer**, sélectionnez `database/mysql_install.sql`, puis cliquez sur **Exécuter**.

---

## Option B — PostgreSQL / Supabase / Neon / Cloud SQL

```bash
export DATABASE_URL="postgresql://UTILISATEUR:MOT_DE_PASSE@HOTE:5432/ads_gov360"
chmod +x database/setup.sh
./database/setup.sh
```

Pour créer uniquement les tables vides sans données fictives :

```bash
SKIP_SEED=1 ./database/setup.sh
```

---

## Export depuis l'application

Depuis **Superadmin → Base de données & SQL**, vous pouvez basculer entre **MySQL 8+** et **PostgreSQL**, prévisualiser et télécharger directement chacun de ces fichiers.
