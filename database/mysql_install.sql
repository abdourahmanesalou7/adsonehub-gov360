-- =============================================================================
-- ADS GOV360 — Script d'installation automatique MySQL 8.0+ / MariaDB 10.6+
-- Concepteur et éditeur : ADS ONEHUB
-- Version : 3.0.0 (MySQL All-in-One — 24 tables)
--
-- UTILISATION :
--   Dans le terminal VS Code (recommandé pour XAMPP, sans mysql.exe requis) :
--     node database/update_xampp_mysql.mjs
--
--   CLI Linux/macOS/Windows :
--     mysql -u root -p < database/mysql_install.sql
--
--   phpMyAdmin / MySQL Workbench / DBeaver / Laragon / XAMPP / WAMP :
--     Importez d'abord ce fichier puis database/mysql_upgrade_v3.sql.
--
-- CE SCRIPT EST 100% IDEMPOTENT : vous pouvez le relancer sans perte de données.
-- Il crée automatiquement la base `ads_gov360`, les 18 tables de base (complétées
-- à 24 tables par update_xampp_mysql.mjs / mysql_upgrade_v3.sql) et les données initiales.
--
-- AVIS : Données de démonstration uniquement. Tarifs non confirmés signalés.
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- 0. CRÉATION AUTOMATIQUE DE LA BASE DE DONNÉES
-- -----------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS `ads_gov360`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ads_gov360`;

-- -----------------------------------------------------------------------------
-- 1. MINISTÈRES & ORGANISATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ministries` (
  `id`           VARCHAR(64)  NOT NULL,
  `code`         VARCHAR(40)  NOT NULL,
  `name`         VARCHAR(200) NOT NULL,
  `acronym`      VARCHAR(32)  NOT NULL,
  `sector`       VARCHAR(160) NOT NULL DEFAULT 'Administration publique',
  `description`  TEXT         NOT NULL,
  `address`      VARCHAR(255) NOT NULL DEFAULT '',
  `contact`      VARCHAR(160) NOT NULL DEFAULT '',
  `website`      VARCHAR(255) NOT NULL DEFAULT '',
  `data_origin`  VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `is_active`    TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ministries_code` (`code`),
  CONSTRAINT `chk_ministries_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. DOMAINES / CATÉGORIES DE SERVICES (15 domaines)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `service_categories` (
  `id`           VARCHAR(64)  NOT NULL,
  `slug`         VARCHAR(80)  NOT NULL,
  `label`        VARCHAR(160) NOT NULL,
  `description`  TEXT         NOT NULL,
  `sort_order`   INT          NOT NULL DEFAULT 0,
  `created_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_service_categories_slug` (`slug`),
  KEY `idx_service_categories_order` (`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. UTILISATEURS & RBAC
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id`               VARCHAR(64)  NOT NULL,
  `full_name`        VARCHAR(160) NOT NULL,
  `email`            VARCHAR(190) NOT NULL,
  `password_hash`    VARCHAR(255) NULL,
  `role`             VARCHAR(32)  NOT NULL,
  `ministry_id`      VARCHAR(64)  NULL,
  `is_global_scope`  TINYINT(1)   NOT NULL DEFAULT 0,
  `active`           TINYINT(1)   NOT NULL DEFAULT 1,
  `last_active_at`   DATETIME(3)  NULL,
  `data_origin`      VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_ministry` (`ministry_id`),
  KEY `idx_users_role` (`role`),
  CONSTRAINT `fk_users_ministry` FOREIGN KEY (`ministry_id`) REFERENCES `ministries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_users_role` CHECK (`role` IN ('citoyen', 'redacteur', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin')),
  CONSTRAINT `chk_users_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. CATALOGUE DES PROCÉDURES (INFORMATION PUBLIQUE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `procedures` (
  `id`                  VARCHAR(64)  NOT NULL,
  `code`                VARCHAR(64)  NOT NULL,
  `title`               VARCHAR(220) NOT NULL,
  `category_id`         VARCHAR(64)  NOT NULL,
  `ministry_id`         VARCHAR(64)  NOT NULL,
  `summary`             TEXT         NOT NULL,
  `eligibility_json`    JSON         NOT NULL,
  `required_docs_json`  JSON         NOT NULL,
  `steps_json`          JSON         NOT NULL,
  `cost_label`          VARCHAR(180) NOT NULL DEFAULT 'À confirmer officiellement',
  `delay_label`         VARCHAR(180) NOT NULL DEFAULT 'À confirmer officiellement',
  `address`             VARCHAR(255) NOT NULL DEFAULT '',
  `contact`             VARCHAR(180) NOT NULL DEFAULT '',
  `official_links`      JSON         NOT NULL,
  `document_refs`       JSON         NOT NULL,
  `tags_json`           JSON         NOT NULL,
  `reliability_status`  VARCHAR(32)  NOT NULL DEFAULT 'unverified_demo',
  `data_origin`         VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `last_verified_at`    DATE         NOT NULL,
  `created_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_procedures_code` (`code`),
  KEY `idx_procedures_category` (`category_id`),
  KEY `idx_procedures_ministry` (`ministry_id`),
  KEY `idx_procedures_reliability` (`reliability_status`),
  CONSTRAINT `fk_procedures_category` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`),
  CONSTRAINT `fk_procedures_ministry` FOREIGN KEY (`ministry_id`) REFERENCES `ministries` (`id`),
  CONSTRAINT `chk_procedures_reliability` CHECK (`reliability_status` IN ('official_verified', 'outdated', 'unverified_demo', 'unavailable')),
  CONSTRAINT `chk_procedures_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. BASE DOCUMENTAIRE MINISTÉRIELLE, VERSIONS & WORKFLOW
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `documents` (
  `id`                  VARCHAR(64)  NOT NULL,
  `uid`                 VARCHAR(80)  NOT NULL,
  `title`               VARCHAR(240) NOT NULL,
  `ministry_id`         VARCHAR(64)  NOT NULL,
  `category_id`         VARCHAR(64)  NOT NULL,
  `doc_type`            VARCHAR(40)  NOT NULL,
  `source_reference`    VARCHAR(180) NOT NULL DEFAULT '',
  `summary`             TEXT         NOT NULL,
  `content`             LONGTEXT     NOT NULL,
  `classification`      VARCHAR(32)  NOT NULL,
  `validation_status`   VARCHAR(32)  NOT NULL DEFAULT 'brouillon',
  `reliability_status`  VARCHAR(32)  NOT NULL DEFAULT 'unverified_demo',
  `data_origin`         VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `version`             VARCHAR(24)  NOT NULL DEFAULT '1.0',
  `author_name`         VARCHAR(160) NOT NULL,
  `validated_by`        VARCHAR(160) NULL,
  `rejection_reason`    TEXT         NULL,
  `published_at`        DATE         NULL,
  `created_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_documents_uid` (`uid`),
  KEY `idx_documents_ministry_cls` (`ministry_id`, `classification`),
  KEY `idx_documents_category` (`category_id`),
  KEY `idx_documents_status` (`validation_status`),
  CONSTRAINT `fk_documents_ministry` FOREIGN KEY (`ministry_id`) REFERENCES `ministries` (`id`),
  CONSTRAINT `fk_documents_category` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`),
  CONSTRAINT `chk_documents_type` CHECK (`doc_type` IN ('Décret', 'Arrêté', 'Circulaire', 'Guide', 'Rapport', 'Formulaire', 'Note')),
  CONSTRAINT `chk_documents_cls` CHECK (`classification` IN ('public', 'interne', 'confidentiel', 'acces_restreint')),
  CONSTRAINT `chk_documents_val_status` CHECK (`validation_status` IN ('brouillon', 'en_revision', 'valide', 'publie', 'archive', 'rejete')),
  CONSTRAINT `chk_documents_reliability` CHECK (`reliability_status` IN ('official_verified', 'outdated', 'unverified_demo', 'unavailable')),
  CONSTRAINT `chk_documents_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `document_versions` (
  `id`           CHAR(36)     NOT NULL,
  `document_id`  VARCHAR(64)  NOT NULL,
  `version`      VARCHAR(24)  NOT NULL,
  `title`        VARCHAR(240) NOT NULL,
  `summary`      TEXT         NOT NULL,
  `content`      LONGTEXT     NOT NULL,
  `changed_by`   VARCHAR(160) NOT NULL,
  `created_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_doc_versions_document` (`document_id`),
  CONSTRAINT `fk_doc_versions_document` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `document_workflow_events` (
  `id`           CHAR(36)     NOT NULL,
  `document_id`  VARCHAR(64)  NOT NULL,
  `from_status`  VARCHAR(32)  NULL,
  `to_status`    VARCHAR(32)  NOT NULL,
  `actor_name`   VARCHAR(160) NOT NULL,
  `actor_role`   VARCHAR(32)  NOT NULL,
  `reason`       TEXT         NULL,
  `created_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_doc_workflow_document` (`document_id`),
  CONSTRAINT `fk_doc_workflow_document` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. TYPES DE DEMANDES CITOYENNES EN LIGNE & CRITÈRES DYNAMIQUES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `application_types` (
  `id`                      VARCHAR(64)  NOT NULL,
  `code`                    VARCHAR(64)  NOT NULL,
  `procedure_id`            VARCHAR(64)  NULL,
  `category_id`             VARCHAR(64)  NOT NULL,
  `ministry_id`             VARCHAR(64)  NOT NULL,
  `title`                   VARCHAR(220) NOT NULL,
  `short_title`             VARCHAR(100) NOT NULL,
  `description`             TEXT         NOT NULL,
  `fee_amount_xof`          INT UNSIGNED NOT NULL DEFAULT 0,
  `fee_disclaimer`          VARCHAR(255) NOT NULL,
  `indicative_delay_label`  VARCHAR(200) NOT NULL,
  `eligibility_summary`     JSON         NOT NULL,
  `required_docs_json`      JSON         NOT NULL,
  `pickup_location`         VARCHAR(255) NOT NULL DEFAULT '',
  `is_active`               TINYINT(1)   NOT NULL DEFAULT 1,
  `data_origin`             VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `created_at`              DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`              DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_application_types_code` (`code`),
  KEY `idx_app_types_procedure` (`procedure_id`),
  KEY `idx_app_types_category` (`category_id`),
  KEY `idx_app_types_ministry` (`ministry_id`),
  CONSTRAINT `fk_app_types_procedure` FOREIGN KEY (`procedure_id`) REFERENCES `procedures` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_app_types_category` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`),
  CONSTRAINT `fk_app_types_ministry` FOREIGN KEY (`ministry_id`) REFERENCES `ministries` (`id`),
  CONSTRAINT `chk_app_types_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `application_criteria_fields` (
  `id`            CHAR(36)     NOT NULL,
  `type_id`       VARCHAR(64)  NOT NULL,
  `field_key`     VARCHAR(80)  NOT NULL,
  `label`         VARCHAR(220) NOT NULL,
  `field_type`    VARCHAR(24)  NOT NULL,
  `is_required`   TINYINT(1)   NOT NULL DEFAULT 1,
  `placeholder`   VARCHAR(200) NULL,
  `helper_text`   VARCHAR(255) NULL,
  `options_json`  JSON         NULL,
  `max_length`    INT UNSIGNED NOT NULL DEFAULT 250,
  `sort_order`    INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_criteria_type_key` (`type_id`, `field_key`),
  CONSTRAINT `fk_criteria_type` FOREIGN KEY (`type_id`) REFERENCES `application_types` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_criteria_field_type` CHECK (`field_type` IN ('text', 'date', 'select', 'number', 'checkbox', 'textarea'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. DEMANDES CITOYENNES, PIÈCES TÉLÉVERSÉES (IA + VALIDATION HUMAINE) & SUIVI
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `applications` (
  `id`                           VARCHAR(64)  NOT NULL,
  `reference_code`               VARCHAR(64)  NOT NULL,
  `type_id`                      VARCHAR(64)  NOT NULL,
  `ministry_id`                  VARCHAR(64)  NOT NULL,
  `applicant_user_id`            VARCHAR(64)  NULL,
  `status`                       VARCHAR(32)  NOT NULL DEFAULT 'paiement_en_attente',
  `applicant_full_name`          VARCHAR(160) NOT NULL,
  `applicant_birth_date`         DATE         NOT NULL,
  `applicant_birth_place`        VARCHAR(120) NOT NULL,
  `applicant_nationality`        VARCHAR(80)  NOT NULL,
  `applicant_email`              VARCHAR(190) NOT NULL,
  `applicant_phone`              VARCHAR(40)  NOT NULL,
  `applicant_address`            VARCHAR(255) NOT NULL,
  `applicant_id_number`          VARCHAR(80)  NOT NULL,
  `criteria_answers_json`        JSON         NOT NULL,
  `fee_amount_xof`               INT UNSIGNED NOT NULL DEFAULT 0,
  `currency`                     CHAR(3)      NOT NULL DEFAULT 'XOF',
  `complement_request_note`      TEXT         NULL,
  `citizen_complement_response`  TEXT         NULL,
  `decision_note`                TEXT         NULL,
  `data_origin`                  VARCHAR(32)  NOT NULL DEFAULT 'demo',
  `created_at`                   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`                   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_applications_ref` (`reference_code`),
  KEY `idx_applications_ministry_status` (`ministry_id`, `status`),
  KEY `idx_applications_email` (`applicant_email`),
  KEY `idx_applications_type` (`type_id`),
  KEY `idx_applications_user` (`applicant_user_id`),
  CONSTRAINT `fk_applications_type` FOREIGN KEY (`type_id`) REFERENCES `application_types` (`id`),
  CONSTRAINT `fk_applications_ministry` FOREIGN KEY (`ministry_id`) REFERENCES `ministries` (`id`),
  CONSTRAINT `fk_applications_user` FOREIGN KEY (`applicant_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_applications_status` CHECK (`status` IN (
    'brouillon',
    'soumise',
    'paiement_en_attente',
    'payee_demo',
    'en_instruction',
    'en_attente_verification',
    'en_attente_validation',
    'complement_requis',
    'approuvee',
    'prete_au_retrait',
    'rejetee',
    'cloturee'
  )),
  CONSTRAINT `chk_applications_origin` CHECK (`data_origin` IN ('demo', 'official_verified'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `application_documents` (
  `id`                 CHAR(36)     NOT NULL,
  `application_id`     VARCHAR(64)  NOT NULL,
  `doc_id`             VARCHAR(80)  NOT NULL,
  `label`              VARCHAR(220) NOT NULL,
  `provided`           TINYINT(1)   NOT NULL DEFAULT 0,
  `reference_number`   VARCHAR(100) NOT NULL DEFAULT '',
  `storage_key`        VARCHAR(255) NULL,
  `original_filename`  VARCHAR(255) NULL,
  `mime_type`          VARCHAR(40)  NULL,
  `file_size_bytes`    INT UNSIGNED NULL,
  `sha256_hash`        CHAR(64)     NULL,
  `ai_status`          VARCHAR(24)  NOT NULL DEFAULT 'en_cours',
  `ai_verdict`         VARCHAR(32)  NULL,
  `ai_analysis_json`   JSON         NULL,
  `human_status`       VARCHAR(32)  NOT NULL DEFAULT 'en_attente',
  `human_note`         TEXT         NULL,
  `verified_by`        VARCHAR(160) NULL,
  `verified_at`        DATETIME(3)  NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_app_docs_application` (`application_id`),
  KEY `idx_app_docs_human_status` (`human_status`),
  CONSTRAINT `fk_app_docs_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_app_docs_mime` CHECK (`mime_type` IS NULL OR `mime_type` IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT `chk_app_docs_size` CHECK (`file_size_bytes` IS NULL OR `file_size_bytes` <= 5242880),
  CONSTRAINT `chk_app_docs_ai_status` CHECK (`ai_status` IN ('en_cours', 'analyse', 'erreur')),
  CONSTRAINT `chk_app_docs_ai_verdict` CHECK (`ai_verdict` IS NULL OR `ai_verdict` IN ('conforme_a_valider', 'a_verifier', 'rejet_suggere')),
  CONSTRAINT `chk_app_docs_human_status` CHECK (`human_status` IN ('en_attente', 'valide_humain', 'refuse_humain'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `application_status_history` (
  `id`              CHAR(36)     NOT NULL,
  `application_id`  VARCHAR(64)  NOT NULL,
  `status`          VARCHAR(32)  NOT NULL,
  `actor_name`      VARCHAR(160) NOT NULL,
  `actor_role`      VARCHAR(32)  NOT NULL,
  `note`            TEXT         NOT NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_app_history_application` (`application_id`),
  CONSTRAINT `fk_app_history_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. PAIEMENTS & QUITTANCES / REÇUS (PRÊT POUR PASSERELLE RÉELLE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `payments` (
  `id`                       VARCHAR(64)  NOT NULL,
  `receipt_number`           VARCHAR(80)  NOT NULL,
  `application_id`           VARCHAR(64)  NOT NULL,
  `reference_code`           VARCHAR(64)  NOT NULL,
  `amount_xof`               INT UNSIGNED NOT NULL DEFAULT 0,
  `currency`                 CHAR(3)      NOT NULL DEFAULT 'XOF',
  `method`                   VARCHAR(40)  NOT NULL,
  `payer_masked_ref`         VARCHAR(64)  NOT NULL,
  `status`                   VARCHAR(32)  NOT NULL,
  `idempotency_key`          VARCHAR(120) NOT NULL,
  `provider_transaction_id`  VARCHAR(120) NULL,
  `is_demo_transaction`      TINYINT(1)   NOT NULL DEFAULT 1,
  `note`                     VARCHAR(255) NOT NULL DEFAULT '',
  `paid_at`                  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payments_receipt` (`receipt_number`),
  UNIQUE KEY `uq_payments_idempotency` (`idempotency_key`),
  KEY `idx_payments_application` (`application_id`),
  CONSTRAINT `fk_payments_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_payments_method` CHECK (`method` IN (
    'mynita',
    'amanata',
    'carte_bancaire'
  )),
  CONSTRAINT `chk_payments_status` CHECK (`status` IN ('confirme_demo', 'echoue_demo', 'rembourse'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_receipts` (
  `id`              CHAR(36)    NOT NULL,
  `payment_id`      VARCHAR(64) NOT NULL,
  `receipt_number`  VARCHAR(80) NOT NULL,
  `payload_json`    JSON        NOT NULL,
  `signature_hash`  CHAR(64)    NOT NULL,
  `issued_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipts_payment` (`payment_id`),
  UNIQUE KEY `uq_receipts_number` (`receipt_number`),
  CONSTRAINT `fk_receipts_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. SIGNALEMENTS, REQUÊTES SANS RÉPONSE, AUDIT & PARAMÈTRES IA
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reports` (
  `id`              VARCHAR(64)  NOT NULL,
  `target_type`     VARCHAR(32)  NOT NULL,
  `target_id`       VARCHAR(80)  NOT NULL,
  `target_title`    VARCHAR(240) NOT NULL,
  `reason`          VARCHAR(32)  NOT NULL,
  `comment`         TEXT         NOT NULL,
  `status`          VARCHAR(24)  NOT NULL DEFAULT 'nouveau',
  `reporter_label`  VARCHAR(160) NOT NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_reports_status` (`status`),
  CONSTRAINT `chk_reports_target` CHECK (`target_type` IN ('procedure', 'document', 'assistant_answer')),
  CONSTRAINT `chk_reports_reason` CHECK (`reason` IN ('obsolete', 'incorrect', 'missing_info', 'other')),
  CONSTRAINT `chk_reports_status` CHECK (`status` IN ('nouveau', 'en_cours', 'resolu'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `unanswered_queries` (
  `id`          VARCHAR(64)  NOT NULL,
  `question`    TEXT         NOT NULL,
  `role`        VARCHAR(32)  NOT NULL,
  `language`    VARCHAR(10)  NOT NULL DEFAULT 'fr',
  `status`      VARCHAR(24)  NOT NULL DEFAULT 'a_documenter',
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_unanswered_status` (`status`),
  CONSTRAINT `chk_unanswered_status` CHECK (`status` IN ('a_documenter', 'en_cours', 'resolu'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id`              VARCHAR(64)  NOT NULL,
  `occurred_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actor_name`      VARCHAR(160) NOT NULL,
  `actor_role`      VARCHAR(32)  NOT NULL,
  `ministry_id`     VARCHAR(64)  NOT NULL DEFAULT 'all',
  `action`          VARCHAR(240) NOT NULL,
  `target`          VARCHAR(240) NOT NULL,
  `classification`  VARCHAR(32)  NULL,
  `outcome`         VARCHAR(16)  NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_occurred` (`occurred_at`),
  KEY `idx_audit_ministry` (`ministry_id`),
  CONSTRAINT `chk_audit_outcome` CHECK (`outcome` IN ('autorise', 'refuse'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_settings` (
  `id`                               TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `strict_grounding`                 TINYINT(1)       NOT NULL DEFAULT 1,
  `require_human_validation_public`  TINYINT(1)       NOT NULL DEFAULT 1,
  `outdated_threshold_days`          INT UNSIGNED     NOT NULL DEFAULT 365,
  `active_model`                     VARCHAR(64)      NOT NULL DEFAULT 'openai/gpt-oss-120b',
  `demo_watermark_enabled`           TINYINT(1)       NOT NULL DEFAULT 1,
  `updated_at`                       DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_ai_settings_singleton` CHECK (`id` = 1),
  CONSTRAINT `chk_ai_settings_days` CHECK (`outdated_threshold_days` BETWEEN 30 AND 1095)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- 10. DONNÉES INITIALES IDEMPOTENTES (DÉMONSTRATION ADS ONEHUB)
-- =============================================================================

INSERT IGNORE INTO `ai_settings` (
  `id`, `strict_grounding`, `require_human_validation_public`,
  `outdated_threshold_days`, `active_model`, `demo_watermark_enabled`
) VALUES (1, 1, 1, 365, 'openai/gpt-oss-120b', 1);

INSERT IGNORE INTO `ministries` (
  `id`, `code`, `name`, `acronym`, `sector`, `description`, `address`, `contact`, `website`, `data_origin`
) VALUES
  ('min-int', 'MIN-INT', 'Ministère de l''Intérieur et de la Sécurité Publique', 'MISP', 'Identité, état civil & sécurité', 'Coordination de la délivrance des titres d''identité et supervision territoriale (DST).', 'Niamey — Quartier Administratif', 'contact@interieur.gouv.ne', '#reference-a-confirmer', 'official_verified'),
  ('min-mae', 'MIN-MAE', 'Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l''Extérieur', 'MAEC/NE', 'Diplomatie, passeports & Nigériens à l''extérieur', 'Passeports diplomatiques, de service et consulaires en coordination avec la DST.', 'Niamey — Boulevard de la République', 'contact@diplomatie.gouv.ne', 'https://www.diplomatie.gouv.ne', 'official_verified'),
  ('min-jus', 'MIN-JUS', 'Ministère de la Justice et des Droits Humains', 'MJDH', 'Justice & nationalité', 'Organisation des juridictions, casier judiciaire et certificats de nationalité.', 'Niamey — Plateau', 'justice@gouv.ne', '#reference-a-confirmer', 'official_verified'),
  ('min-fin', 'MIN-FIN', 'Ministère de l''Économie et des Finances', 'MEF', 'Fiscalité & budget', 'Politique fiscale, identifiants fiscaux et redevances publiques.', 'Niamey — Zone Ministérielle (démonstration)', 'finances-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-com', 'MIN-COM', 'Ministère du Commerce et de l''Industrie', 'MCI', 'Entreprises & commerce', 'Création d''entreprises, immatriculation RCCM et régulation des échanges.', 'Niamey — Guichet Unique (démonstration)', 'commerce-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-edu', 'MIN-EDU', 'Ministère de l''Éducation Nationale', 'MEN', 'Éducation & examens', 'Établissements scolaires, authentification des diplômes et concours.', 'Niamey — Plateau (démonstration)', 'education-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-san', 'MIN-SAN', 'Ministère de la Santé Publique', 'MSP', 'Santé & prévention', 'Soins primaires, carnets de vaccination internationaux et agréments.', 'Niamey — Quartier Administratif (démonstration)', 'sante-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-fp',  'MIN-FP',  'Ministère de la Fonction Publique et du Travail', 'MFPT', 'Emploi & concours', 'Concours publics, gestion des carrières et réglementation du travail.', 'Niamey — Zone Administrative (démonstration)', 'fp-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-urb', 'MIN-URB', 'Ministère de l''Urbanisme et de l''Habitat', 'MUH', 'Urbanisme & foncier', 'Permis de construire, aménagement urbain et lotissements.', 'Niamey — Plateau (démonstration)', 'urbanisme-demo@gov360.example', '#reference-a-confirmer', 'demo');

INSERT IGNORE INTO `service_categories` (`id`, `slug`, `label`, `description`, `sort_order`) VALUES
  ('cat-etat-civil',  'etat-civil',       'État civil',              'Actes de naissance, mariage, décès et légalisations.', 1),
  ('cat-nationalite', 'nationalite',      'Nationalité',             'Certificats de nationalité et pièces afférentes.', 2),
  ('cat-passeports',  'passeports',       'Passeports',              'Demande, renouvellement et retrait de passeport biométrique.', 3),
  ('cat-justice',     'justice',          'Justice',                 'Casier judiciaire, extraits de jugement et assistance juridique.', 4),
  ('cat-education',   'education',        'Éducation',               'Authentification de diplômes, équivalences et inscriptions.', 5),
  ('cat-sante',       'sante',            'Santé',                   'Vaccination internationale, certificats et agréments sanitaires.', 6),
  ('cat-fiscalite',   'fiscalite',        'Fiscalité',               'Numéro d''identification fiscale, déclarations et quitus.', 7),
  ('cat-entreprises', 'entreprises',      'Création d''entreprises', 'Immatriculation, RCCM, statuts et guichet unique.', 8),
  ('cat-emploi',      'emploi',           'Emploi',                  'Attestations de travail, droits sociaux et orientation.', 9),
  ('cat-concours',    'concours',         'Concours publics',        'Dossiers de candidature, conditions et résultats.', 10),
  ('cat-agriculture', 'agriculture',      'Agriculture',             'Coopératives rurales, appuis techniques et intrants.', 11),
  ('cat-commerce',    'commerce',         'Commerce',                'Licences commerciales, importation et conformité.', 12),
  ('cat-transport',   'transport',        'Transport',               'Permis de conduire, cartes grises et visites techniques.', 13),
  ('cat-urbanisme',   'urbanisme',        'Urbanisme',               'Permis de construire, titres fonciers et conformité.', 14),
  ('cat-social',      'services-sociaux', 'Services sociaux',        'Protection sociale, aides familiales et accompagnement.', 15);

INSERT IGNORE INTO `users` (
  `id`, `full_name`, `email`, `role`, `ministry_id`, `is_global_scope`, `active`, `data_origin`
) VALUES
  ('usr-1', 'A. Ibrahim (Démo)',  'a.ibrahim@demo.gov360.example',  'validateur',        'min-int', 0, 1, 'demo'),
  ('usr-2', 'F. Garba (Démo)',    'f.garba@demo.gov360.example',    'admin_ministeriel', 'min-jus', 0, 1, 'demo'),
  ('usr-3', 'M. Moussa (Démo)',   'm.moussa@demo.gov360.example',   'redacteur',         'min-com', 0, 1, 'demo'),
  ('usr-4', 'H. Abdou (Démo)',    'h.abdou@demo.gov360.example',    'redacteur',         'min-fin', 0, 1, 'demo'),
  ('usr-5', 'N. Boubacar (Démo)', 'n.boubacar@demo.gov360.example', 'decideur',          NULL,      1, 1, 'demo'),
  ('usr-6', 'S. Hassane (Démo)',  's.hassane@demo.gov360.example',  'superadmin',        NULL,      1, 1, 'demo');

INSERT IGNORE INTO `application_types` (
  `id`, `code`, `category_id`, `ministry_id`, `title`, `short_title`, `description`,
  `fee_amount_xof`, `fee_disclaimer`, `indicative_delay_label`,
  `eligibility_summary`, `required_docs_json`, `pickup_location`, `data_origin`
) VALUES
  ('app-passeport-nouveau', 'DEM-PASS-NEW', 'cat-passeports', 'min-int',
   'Première demande de passeport ordinaire biométrique', 'Nouveau passeport',
   'Pré-demande complète avec critères d''éligibilité, téléversement sécurisé et simulation de quittance avant enrôlement biométrique.',
   35000, 'Montant de démonstration non officiel — à remplacer par le barème officiel validé.',
   'Variable selon centre d''enrôlement (délai indicatif de démonstration)',
   JSON_ARRAY('Être de nationalité nigérienne', 'Disposer d''un acte de naissance et d''une pièce d''identité en cours de validité'),
   JSON_ARRAY(),
   'Centre d''enrôlement biométrique habilité (à sélectionner après convention)', 'demo'),
  ('app-passeport-renouvellement', 'DEM-PASS-REN', 'cat-passeports', 'min-int',
   'Renouvellement de passeport ordinaire biométrique', 'Renouvellement passeport',
   'Renouvellement suite à expiration, épuisement des pages, détérioration ou perte déclarée.',
   35000, 'Barème indicatif de référence — à confirmer auprès de la DST ou du poste consulaire.',
   'Variable selon centre DST ou poste consulaire',
   JSON_ARRAY('Présenter l''ancien passeport ou une déclaration de perte officielle'),
   JSON_ARRAY(),
   'Centre DST (Niger) ou poste consulaire MAEC/NE', 'demo'),
  ('app-passeport-consulaire', 'DEM-PASS-MAE', 'cat-passeports', 'min-mae',
   'Passeport diplomatique, de service ou consulaire (Nigériens à l''Extérieur)', 'Passeport MAEC/NE',
   'Demande ou renouvellement via les ambassades, consulats et le guichet central MAEC/NE, en coordination avec la DST.',
   35000, 'Exonération réglementaire possible pour les titres diplomatiques et de service.',
   'Selon poste diplomatique / consulaire et traitement DST',
   JSON_ARRAY('Citoyen nigérien résidant à l''étranger ou titulaire éligible'),
   JSON_ARRAY(),
   'Poste diplomatique, consulaire ou guichet central MAEC/NE', 'demo'),
  ('app-casier-judiciaire', 'DEM-CASIER-B3', 'cat-justice', 'min-jus',
   'Extrait de casier judiciaire (Bulletin n°3)', 'Casier judiciaire',
   'Demande en ligne du bulletin n°3 destinée aux concours, emplois et démarches administratives.',
   1500, 'Montant de démonstration non officiel — à confirmer auprès du greffe compétent.',
   'Délai indicatif de démonstration — à confirmer par la juridiction',
   JSON_ARRAY('Fournir un acte de naissance ou une pièce d''identité lisible'),
   JSON_ARRAY(),
   'Service du casier judiciaire du tribunal compétent', 'demo'),
  ('app-certificat-nationalite', 'DEM-NAT-CERT', 'cat-nationalite', 'min-jus',
   'Demande de certificat de nationalité', 'Certificat nationalité',
   'Constitution préparatoire du dossier de nationalité avec justificatifs de filiation et simulation de frais de greffe.',
   5000, 'Montant de démonstration non officiel — à confirmer au greffe du tribunal.',
   'Délai indicatif de démonstration — variable selon la charge du greffe',
   JSON_ARRAY('Justifier d''un lien de filiation ou d''une décision de naturalisation'),
   JSON_ARRAY(),
   'Greffe du Tribunal de Grande Instance compétent', 'demo'),
  ('app-acte-naissance', 'DEM-EC-NAIS', 'cat-etat-civil', 'min-int',
   'Extrait ou copie intégrale d''acte de naissance', 'Acte de naissance',
   'Demande préparatoire d''extrait ou copie certifiée auprès du centre d''état civil détenteur du registre.',
   1000, 'Montant de démonstration non officiel — timbre communal à vérifier en mairie.',
   'Délai indicatif de démonstration — à confirmer en mairie',
   JSON_ARRAY('Connaître la commune ou le centre d''état civil de naissance'),
   JSON_ARRAY(),
   'Centre d''état civil du lieu de naissance', 'demo'),
  ('app-creation-entreprise', 'DEM-ENT-RCCM', 'cat-entreprises', 'min-com',
   'Création et immatriculation d''entreprise (Guichet unique)', 'Création d''entreprise',
   'Pré-enregistrement d''une entreprise individuelle ou société (RCCM / NIF) avec déclaration des promoteurs.',
   25000, 'Montant de démonstration non officiel — barème officiel variable selon forme juridique.',
   'Délai indicatif de démonstration — variable selon forme juridique',
   JSON_ARRAY('Être majeur et capable juridiquement', 'Définir l''objet social et l''adresse du siège'),
   JSON_ARRAY(),
   'Maison de l''Entreprise / Guichet unique compétent', 'demo');

INSERT IGNORE INTO `audit_logs` (
  `id`, `actor_name`, `actor_role`, `ministry_id`, `action`, `target`, `outcome`
) VALUES (
  'aud-init-mysql',
  'Script Bootstrap MySQL',
  'superadmin',
  'all',
  'Initialisation automatique de la base MySQL (18 tables)',
  'ads_gov360 (MySQL 8+)',
  'autorise'
);

-- -----------------------------------------------------------------------------
-- 11. VÉRIFICATION FINALE
-- -----------------------------------------------------------------------------
SELECT 'ads_gov360 — Installation MySQL réussie' AS `statut`,
       COUNT(*) AS `nb_tables`
FROM information_schema.tables
WHERE table_schema = 'ads_gov360';
