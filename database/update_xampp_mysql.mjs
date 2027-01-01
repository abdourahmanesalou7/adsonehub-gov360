#!/usr/bin/env node
/**
 * ADS GOV360 — Script de création / mise à jour MySQL (XAMPP / MariaDB)
 * Utilisation dans le terminal VS Code :
 *   node database/update_xampp_mysql.mjs
 *
 * Paramètres optionnels via .env ou variables d'environnement :
 *   MYSQL_HOST=127.0.0.1
 *   MYSQL_PORT=3306
 *   MYSQL_USER=root
 *   MYSQL_PASSWORD=
 *   MYSQL_DATABASE=ads_gov360
 *
 * 100% idempotent : crée la base si absente, ajoute les nouvelles tables et
 * colonnes manquantes, et met à jour les 8 domaines + 49 démarches sans
 * supprimer vos données existantes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const HOST = (process.env.MYSQL_HOST || '127.0.0.1').trim();
const PORT = Number(process.env.MYSQL_PORT || '3306') || 3306;
const USER = (process.env.MYSQL_USER || 'root').trim();
const PASSWORD = process.env.MYSQL_PASSWORD ?? '';
const DATABASE = (process.env.MYSQL_DATABASE || 'ads_gov360').trim();

const NEW_TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS \`catalog_domains\` (
    \`domain_key\`   VARCHAR(64)  NOT NULL,
    \`code\`         VARCHAR(16)  NOT NULL,
    \`label\`        VARCHAR(180) NOT NULL,
    \`description\`  TEXT         NOT NULL,
    \`sort_order\`   INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (\`domain_key\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`ministry_departments\` (
    \`id\`           VARCHAR(64)  NOT NULL,
    \`ministry_id\`  VARCHAR(64)  NOT NULL,
    \`name\`         VARCHAR(220) NOT NULL,
    \`acronym\`      VARCHAR(40)  NOT NULL,
    \`region\`       VARCHAR(80)  NOT NULL DEFAULT 'Niamey',
    \`head_name\`    VARCHAR(160) NULL,
    \`active\`       TINYINT(1)   NOT NULL DEFAULT 1,
    \`created_at\`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    KEY \`idx_departments_ministry\` (\`ministry_id\`),
    KEY \`idx_departments_region\` (\`region\`),
    CONSTRAINT \`fk_departments_ministry\` FOREIGN KEY (\`ministry_id\`) REFERENCES \`ministries\` (\`id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`appointments\` (
    \`id\`              VARCHAR(64)  NOT NULL,
    \`reference_code\`  VARCHAR(64)  NOT NULL,
    \`ministry_id\`     VARCHAR(64)  NOT NULL,
    \`ministry_name\`   VARCHAR(200) NOT NULL,
    \`service_name\`    VARCHAR(200) NOT NULL,
    \`region\`          VARCHAR(80)  NOT NULL DEFAULT 'Niamey',
    \`citizen_name\`    VARCHAR(160) NOT NULL,
    \`citizen_email\`   VARCHAR(190) NOT NULL,
    \`citizen_phone\`   VARCHAR(40)  NOT NULL,
    \`purpose\`         VARCHAR(255) NOT NULL,
    \`rdv_date\`        DATE         NOT NULL,
    \`rdv_slot\`        VARCHAR(32)  NOT NULL,
    \`status\`          VARCHAR(24)  NOT NULL DEFAULT 'en_attente',
    \`admin_note\`      TEXT         NULL,
    \`created_at\`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_appointments_ref\` (\`reference_code\`),
    KEY \`idx_appointments_ministry\` (\`ministry_id\`, \`status\`),
    KEY \`idx_appointments_email\` (\`citizen_email\`),
    CONSTRAINT \`fk_appointments_ministry\` FOREIGN KEY (\`ministry_id\`) REFERENCES \`ministries\` (\`id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`complaints\` (
    \`id\`               VARCHAR(64)  NOT NULL,
    \`reference_code\`   VARCHAR(64)  NOT NULL,
    \`ministry_id\`      VARCHAR(64)  NOT NULL,
    \`ministry_name\`    VARCHAR(200) NOT NULL,
    \`application_ref\`  VARCHAR(64)  NULL,
    \`category\`         VARCHAR(40)  NOT NULL,
    \`subject\`          VARCHAR(220) NOT NULL,
    \`description\`      TEXT         NOT NULL,
    \`citizen_name\`     VARCHAR(160) NOT NULL,
    \`citizen_email\`    VARCHAR(190) NOT NULL,
    \`status\`           VARCHAR(24)  NOT NULL DEFAULT 'nouvelle',
    \`admin_response\`   TEXT         NULL,
    \`created_at\`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_complaints_ref\` (\`reference_code\`),
    KEY \`idx_complaints_ministry\` (\`ministry_id\`, \`status\`),
    KEY \`idx_complaints_email\` (\`citizen_email\`),
    CONSTRAINT \`fk_complaints_ministry\` FOREIGN KEY (\`ministry_id\`) REFERENCES \`ministries\` (\`id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`queue_tickets\` (
    \`id\`                  VARCHAR(64)  NOT NULL,
    \`ticket_code\`         VARCHAR(40)  NOT NULL,
    \`ministry_id\`         VARCHAR(64)  NOT NULL,
    \`ministry_name\`       VARCHAR(200) NOT NULL,
    \`service_name\`        VARCHAR(200) NOT NULL,
    \`region\`              VARCHAR(80)  NOT NULL DEFAULT 'Niamey',
    \`citizen_name\`        VARCHAR(160) NOT NULL,
    \`citizen_email\`       VARCHAR(190) NOT NULL,
    \`position\`            INT UNSIGNED NOT NULL DEFAULT 1,
    \`estimated_wait_min\`  INT UNSIGNED NOT NULL DEFAULT 15,
    \`status\`              VARCHAR(24)  NOT NULL DEFAULT 'en_attente',
    \`created_at\`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_queue_tickets_code\` (\`ticket_code\`),
    KEY \`idx_queue_tickets_ministry\` (\`ministry_id\`, \`status\`),
    KEY \`idx_queue_tickets_email\` (\`citizen_email\`),
    CONSTRAINT \`fk_queue_tickets_ministry\` FOREIGN KEY (\`ministry_id\`) REFERENCES \`ministries\` (\`id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`notifications\` (
    \`id\`               VARCHAR(64)  NOT NULL,
    \`recipient_email\`  VARCHAR(190) NULL,
    \`recipient_role\`   VARCHAR(32)  NULL,
    \`ministry_id\`      VARCHAR(64)  NULL,
    \`title\`            VARCHAR(200) NOT NULL,
    \`message\`          TEXT         NOT NULL,
    \`level\`            VARCHAR(24)  NOT NULL DEFAULT 'info',
    \`is_read\`          TINYINT(1)   NOT NULL DEFAULT 0,
    \`created_at\`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    KEY \`idx_notifications_email\` (\`recipient_email\`),
    KEY \`idx_notifications_role\` (\`recipient_role\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const COLUMN_MIGRATIONS = [
  ['ministries', 'minister_name', 'VARCHAR(160) NULL'],
  ['ministries', 'minister_title', 'VARCHAR(200) NULL'],
  ['ministries', 'minister_signature_data_url', 'LONGTEXT NULL'],
  ['ministries', 'minister_signature_updated_at', 'DATETIME(3) NULL'],
  ['ministries', 'director_name', 'VARCHAR(160) NULL'],
  ['ministries', 'director_title', 'VARCHAR(200) NULL'],
  ['ministries', 'director_signature_data_url', 'LONGTEXT NULL'],
  ['ministries', 'director_signature_updated_at', 'DATETIME(3) NULL'],
  ['application_types', 'domain_key', 'VARCHAR(64) NULL'],
  ['application_types', 'procedure_kind', 'VARCHAR(40) NULL'],
  ['application_types', 'popular', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['application_types', 'recently_added', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['application_types', 'fee_confirmed', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['application_types', 'delay_confirmed', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['application_types', 'requires_honor_declaration', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['application_types', 'icon_key', 'VARCHAR(40) NULL'],
  ['application_types', 'competent_service', 'VARCHAR(200) NULL'],
  ['application_types', 'co_managing_ministry_ids_json', 'JSON NULL'],
  ['application_types', 'co_managing_ministry_names_json', 'JSON NULL'],
  ['application_types', 'criteria_fields_json', 'JSON NULL'],
  ['application_types', 'workflow_steps_json', 'JSON NULL'],
  ['applications', 'assigned_to_user_id', 'VARCHAR(64) NULL'],
  ['applications', 'assigned_to_name', 'VARCHAR(160) NULL'],
  ['applications', 'region', 'VARCHAR(80) NULL'],
  ['applications', 'data_consent_accepted', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['applications', 'honor_declaration_accepted', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['applications', 'competent_service', 'VARCHAR(200) NULL'],
  ['applications', 'co_managing_ministry_ids_json', 'JSON NULL'],
  ['applications', 'co_managing_ministry_names_json', 'JSON NULL'],
  ['applications', 'workflow_steps_json', 'JSON NULL'],
  ['applications', 'minister_signature_json', 'JSON NULL'],
  ['applications', 'issued_document_json', 'JSON NULL'],
  ['applications', 'ai_global_score', 'INT NULL'],
  ['applications', 'ai_global_status', 'VARCHAR(32) NULL'],
  ['applications', 'human_docs_validated_count', 'INT NOT NULL DEFAULT 0'],
  ['audit_logs', 'prev_hash', 'CHAR(64) NULL'],
  ['audit_logs', 'entry_hash', 'CHAR(64) NULL'],
];

async function addColumnIfMissing(conn, table, column, definition) {
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS cnt
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [DATABASE, table, column]
  );
  if (Number(rows[0]?.cnt || 0) === 0) {
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    return true;
  }
  return false;
}

async function run() {
  console.log(`\n=== ADS GOV360 v3.0 — Mise à jour XAMPP / MySQL ===`);
  console.log(`Hôte : ${HOST}:${PORT} | Utilisateur : ${USER} | Base : ${DATABASE}`);

  let conn;
  try {
    conn = await mysql.createConnection({
      host: HOST,
      port: PORT,
      user: USER,
      password: PASSWORD,
      charset: 'utf8mb4',
      multipleStatements: true,
    });
  } catch (err) {
    console.error('\n[ERREUR] Impossible de se connecter à MySQL/XAMPP.');
    console.error('Vérifiez que MySQL est démarré dans XAMPP Control Panel.');
    console.error('Détail :', err.message);
    process.exit(1);
  }

  try {
    // 1. Créer la base si absente et exécuter le schéma initial (18 tables de base)
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    const baseSqlPath = path.join(__dirname, 'mysql_install.sql');
    if (fs.existsSync(baseSqlPath)) {
      const baseSql = fs.readFileSync(baseSqlPath, 'utf8');
      await conn.query(baseSql);
      console.log('✓ Schéma de base appliqué (mysql_install.sql).');
    }
    await conn.query(`USE \`${DATABASE}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    // 2. Créer les 6 nouvelles tables v3.0
    for (const ddl of NEW_TABLES_SQL) {
      await conn.query(ddl);
    }
    console.log('✓ 6 nouvelles tables v3.0 vérifiées / créées.');

    // 3. Ajouter les nouvelles colonnes manquantes sur les tables existantes
    let addedCols = 0;
    for (const [tbl, col, def] of COLUMN_MIGRATIONS) {
      const added = await addColumnIfMissing(conn, tbl, col, def);
      if (added) addedCols += 1;
    }
    console.log(`✓ Colonnes vérifiées (${addedCols} nouvelle(s) colonne(s) ajoutée(s)).`);

    // 4. Mettre à jour la contrainte de statut des dossiers (12 statuts nationaux)
    try {
      await conn.query('ALTER TABLE `applications` DROP CHECK `chk_applications_status`');
    } catch {
      try {
        await conn.query('ALTER TABLE `applications` DROP CONSTRAINT `chk_applications_status`');
      } catch {
        // Ignore si la contrainte n'existe pas (MariaDB < 10.2 ou déjà retirée)
      }
    }
    try {
      await conn.query(
        `ALTER TABLE \`applications\` ADD CONSTRAINT \`chk_applications_status\` CHECK (\`status\` IN (
          'brouillon','soumise','paiement_en_attente','payee_demo','en_instruction',
          'en_attente_verification','en_attente_validation','complement_requis',
          'approuvee','prete_au_retrait','rejetee','cloturee'
        ))`
      );
    } catch {
      // Certaines versions anciennes de MariaDB ignorent les CHECK nommés
    }

    // 5. Importer les 8 domaines + 49 démarches depuis mysql_upgrade_v3.sql (sections C & D)
    const upgradeSqlPath = path.join(__dirname, 'mysql_upgrade_v3.sql');
    if (fs.existsSync(upgradeSqlPath)) {
      const raw = fs.readFileSync(upgradeSqlPath, 'utf8');
      const marker = '-- C. INSERTION IDEMPOTENTE';
      const idx = raw.indexOf(marker);
      if (idx !== -1) {
        await conn.query(raw.slice(idx));
        console.log('✓ 8 domaines nationaux et 49 démarches uniques synchronisés.');
      }
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    // 6. Vérification finale
    const [tables] = await conn.query(
      `SELECT TABLE_NAME AS table_name
         FROM information_schema.tables
        WHERE table_schema = ?
        ORDER BY TABLE_NAME ASC`,
      [DATABASE]
    );
    console.log(`\n[SUCCÈS] Base \`${DATABASE}\` prête : ${tables.length} tables actives.\n`);

    const summary = [];
    for (const row of tables) {
      const name = row.table_name;
      const [cnt] = await conn.query(`SELECT COUNT(*) AS n FROM \`${name}\``);
      summary.push({ table: name, lignes: Number(cnt[0]?.n || 0) });
    }
    console.table(summary);
  } catch (err) {
    console.error('\n[ERREUR] Échec pendant la mise à jour :', err.message);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

run();
