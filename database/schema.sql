-- =============================================================================
-- ADS GOV360 — Schéma PostgreSQL complet (Production / Pré-production)
-- Concepteur et éditeur : ADS ONEHUB
-- Version : 2.0.0
-- Description : Crée automatiquement toutes les tables, contraintes, index,
--               fonctions de mise à jour et règles d'intégrité du système.
-- Utilisation : psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
-- =============================================================================

BEGIN;

-- Extension utile pour les identifiants UUID si nécessaire
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. FONCTION COMMUNE DE MISE À JOUR `updated_at`
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION gov360_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 2. MINISTÈRES & ORGANISATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ministries (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  acronym         TEXT NOT NULL,
  sector          TEXT NOT NULL DEFAULT 'Administration publique',
  description     TEXT NOT NULL DEFAULT '',
  address         TEXT NOT NULL DEFAULT '',
  contact         TEXT NOT NULL DEFAULT '',
  website         TEXT NOT NULL DEFAULT '',
  data_origin     TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. DOMAINES / CATÉGORIES DE SERVICES (15 domaines)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_categories (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  label           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. UTILISATEURS & RBAC
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT,
  role            TEXT NOT NULL CHECK (
    role IN ('citoyen', 'redacteur', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin')
  ),
  ministry_id     TEXT REFERENCES ministries(id) ON DELETE SET NULL,
  is_global_scope BOOLEAN NOT NULL DEFAULT FALSE,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  last_active_at  TIMESTAMPTZ,
  data_origin     TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_ministry ON users(ministry_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- -----------------------------------------------------------------------------
-- 5. CATALOGUE DES PROCÉDURES (INFORMATION PUBLIQUE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS procedures (
  id                 TEXT PRIMARY KEY,
  code               TEXT NOT NULL UNIQUE,
  title              TEXT NOT NULL,
  category_id        TEXT NOT NULL REFERENCES service_categories(id),
  ministry_id        TEXT NOT NULL REFERENCES ministries(id),
  summary            TEXT NOT NULL,
  eligibility_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_docs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  steps_json         JSONB NOT NULL DEFAULT '[]'::jsonb,
  cost_label         TEXT NOT NULL DEFAULT 'À confirmer officiellement',
  delay_label        TEXT NOT NULL DEFAULT 'À confirmer officiellement',
  address            TEXT NOT NULL DEFAULT '',
  contact            TEXT NOT NULL DEFAULT '',
  official_links     JSONB NOT NULL DEFAULT '[]'::jsonb,
  document_refs      JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags               TEXT[] NOT NULL DEFAULT '{}',
  reliability_status TEXT NOT NULL DEFAULT 'unverified_demo' CHECK (
    reliability_status IN ('official_verified', 'outdated', 'unverified_demo', 'unavailable')
  ),
  data_origin        TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  last_verified_at   DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_procedures_category ON procedures(category_id);
CREATE INDEX IF NOT EXISTS idx_procedures_ministry ON procedures(ministry_id);
CREATE INDEX IF NOT EXISTS idx_procedures_reliability ON procedures(reliability_status);

-- -----------------------------------------------------------------------------
-- 6. BASE DOCUMENTAIRE MINISTÉRIELLE & WORKFLOW
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documents (
  id                 TEXT PRIMARY KEY,
  uid                TEXT NOT NULL UNIQUE,
  title              TEXT NOT NULL,
  ministry_id        TEXT NOT NULL REFERENCES ministries(id),
  category_id        TEXT NOT NULL REFERENCES service_categories(id),
  doc_type           TEXT NOT NULL CHECK (
    doc_type IN ('Décret', 'Arrêté', 'Circulaire', 'Guide', 'Rapport', 'Formulaire', 'Note')
  ),
  source_reference   TEXT NOT NULL DEFAULT '',
  summary            TEXT NOT NULL,
  content            TEXT NOT NULL,
  classification     TEXT NOT NULL CHECK (
    classification IN ('public', 'interne', 'confidentiel', 'acces_restreint')
  ),
  validation_status  TEXT NOT NULL DEFAULT 'brouillon' CHECK (
    validation_status IN ('brouillon', 'en_revision', 'valide', 'publie', 'archive', 'rejete')
  ),
  reliability_status TEXT NOT NULL DEFAULT 'unverified_demo' CHECK (
    reliability_status IN ('official_verified', 'outdated', 'unverified_demo', 'unavailable')
  ),
  data_origin        TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  version            TEXT NOT NULL DEFAULT '1.0',
  author_name        TEXT NOT NULL,
  validated_by       TEXT,
  rejection_reason   TEXT,
  published_at       DATE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_ministry_cls ON documents(ministry_id, classification);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(validation_status);

CREATE TABLE IF NOT EXISTS document_versions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version         TEXT NOT NULL,
  title           TEXT NOT NULL,
  summary         TEXT NOT NULL,
  content         TEXT NOT NULL,
  changed_by      TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_workflow_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  from_status     TEXT,
  to_status       TEXT NOT NULL,
  actor_name      TEXT NOT NULL,
  actor_role      TEXT NOT NULL,
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. TYPES DE DEMANDES EN LIGNE (PASSEPORT, CASIER, NATIONALITÉ, ETC.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_types (
  id                     TEXT PRIMARY KEY,
  code                   TEXT NOT NULL UNIQUE,
  procedure_id           TEXT REFERENCES procedures(id) ON DELETE SET NULL,
  category_id            TEXT NOT NULL REFERENCES service_categories(id),
  ministry_id            TEXT NOT NULL REFERENCES ministries(id),
  title                  TEXT NOT NULL,
  short_title            TEXT NOT NULL,
  description            TEXT NOT NULL,
  fee_amount_xof         INTEGER NOT NULL CHECK (fee_amount_xof >= 0),
  fee_disclaimer         TEXT NOT NULL,
  indicative_delay_label TEXT NOT NULL,
  eligibility_summary    JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_docs_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
  pickup_location        TEXT NOT NULL DEFAULT '',
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  data_origin            TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_criteria_fields (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type_id         TEXT NOT NULL REFERENCES application_types(id) ON DELETE CASCADE,
  field_key       TEXT NOT NULL,
  label           TEXT NOT NULL,
  field_type      TEXT NOT NULL CHECK (
    field_type IN ('text', 'date', 'select', 'number', 'checkbox', 'textarea')
  ),
  is_required     BOOLEAN NOT NULL DEFAULT TRUE,
  placeholder     TEXT,
  helper_text     TEXT,
  options_json    JSONB,
  max_length      INTEGER NOT NULL DEFAULT 250,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  UNIQUE (type_id, field_key)
);

-- -----------------------------------------------------------------------------
-- 8. DEMANDES CITOYENNES, PIÈCES DÉCLARÉES & HISTORIQUE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS applications (
  id                          TEXT PRIMARY KEY,
  reference_code              TEXT NOT NULL UNIQUE,
  type_id                     TEXT NOT NULL REFERENCES application_types(id),
  ministry_id                 TEXT NOT NULL REFERENCES ministries(id),
  applicant_user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  status                      TEXT NOT NULL DEFAULT 'paiement_en_attente' CHECK (
    status IN (
      'paiement_en_attente',
      'payee_demo',
      'en_instruction',
      'complement_requis',
      'approuvee',
      'prete_au_retrait',
      'rejetee'
    )
  ),
  applicant_full_name         TEXT NOT NULL,
  applicant_birth_date        DATE NOT NULL,
  applicant_birth_place       TEXT NOT NULL,
  applicant_nationality       TEXT NOT NULL,
  applicant_email             TEXT NOT NULL,
  applicant_phone             TEXT NOT NULL,
  applicant_address           TEXT NOT NULL,
  applicant_id_number         TEXT NOT NULL,
  criteria_answers_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
  fee_amount_xof              INTEGER NOT NULL CHECK (fee_amount_xof >= 0),
  currency                    CHAR(3) NOT NULL DEFAULT 'XOF',
  complement_request_note     TEXT,
  citizen_complement_response TEXT,
  decision_note               TEXT,
  data_origin                 TEXT NOT NULL DEFAULT 'demo' CHECK (data_origin IN ('demo', 'official_verified')),
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_ministry_status ON applications(ministry_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_ref ON applications(reference_code);
CREATE INDEX IF NOT EXISTS idx_applications_email ON applications(LOWER(applicant_email));

CREATE TABLE IF NOT EXISTS application_documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id    TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  doc_id            TEXT NOT NULL,
  label             TEXT NOT NULL,
  provided          BOOLEAN NOT NULL DEFAULT FALSE,
  reference_number  TEXT NOT NULL DEFAULT '',
  storage_key       TEXT,
  original_filename TEXT,
  mime_type         TEXT CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes   INTEGER CHECK (file_size_bytes IS NULL OR file_size_bytes <= 5242880),
  sha256_hash       TEXT,
  ai_status         TEXT NOT NULL DEFAULT 'en_cours' CHECK (ai_status IN ('en_cours', 'analyse', 'erreur')),
  ai_verdict        TEXT CHECK (ai_verdict IS NULL OR ai_verdict IN ('conforme_a_valider', 'a_verifier', 'rejet_suggere')),
  ai_analysis_json  JSONB,
  human_status      TEXT NOT NULL DEFAULT 'en_attente' CHECK (human_status IN ('en_attente', 'valide_humain', 'refuse_humain')),
  human_note        TEXT,
  verified_by       TEXT,
  verified_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_docs_application ON application_documents(application_id);

CREATE TABLE IF NOT EXISTS application_status_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id  TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  status          TEXT NOT NULL,
  actor_name      TEXT NOT NULL,
  actor_role      TEXT NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_history_application ON application_status_history(application_id);

-- -----------------------------------------------------------------------------
-- 9. PAIEMENTS & QUITTANCES / REÇUS (PRÊT POUR PASSERELLE RÉELLE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id                       TEXT PRIMARY KEY,
  receipt_number           TEXT NOT NULL UNIQUE,
  application_id           TEXT NOT NULL REFERENCES applications(id) ON DELETE RESTRICT,
  reference_code           TEXT NOT NULL,
  amount_xof               INTEGER NOT NULL CHECK (amount_xof >= 0),
  currency                 CHAR(3) NOT NULL DEFAULT 'XOF',
  method                   TEXT NOT NULL CHECK (
    method IN (
      'airtel_money_demo',
      'moov_money_demo',
      'zamani_cash_demo',
      'carte_bancaire_demo',
      'tresor_quittance_demo'
    )
  ),
  payer_masked_ref         TEXT NOT NULL,
  status                   TEXT NOT NULL CHECK (status IN ('confirme_demo', 'echoue_demo', 'rembourse')),
  idempotency_key          TEXT NOT NULL UNIQUE,
  provider_transaction_id  TEXT,
  is_demo_transaction      BOOLEAN NOT NULL DEFAULT TRUE,
  note                     TEXT NOT NULL DEFAULT '',
  paid_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_application ON payments(application_id);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id      TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
  receipt_number  TEXT NOT NULL UNIQUE,
  payload_json    JSONB NOT NULL,
  signature_hash  TEXT NOT NULL,
  issued_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 10. SIGNALEMENTS, REQUÊTES SANS RÉPONSE, AUDIT & PARAMÈTRES IA
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id              TEXT PRIMARY KEY,
  target_type     TEXT NOT NULL CHECK (target_type IN ('procedure', 'document', 'assistant_answer')),
  target_id       TEXT NOT NULL,
  target_title    TEXT NOT NULL,
  reason          TEXT NOT NULL CHECK (reason IN ('obsolete', 'incorrect', 'missing_info', 'other')),
  comment         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'nouveau' CHECK (status IN ('nouveau', 'en_cours', 'resolu')),
  reporter_label  TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS unanswered_queries (
  id              TEXT PRIMARY KEY,
  question        TEXT NOT NULL,
  role            TEXT NOT NULL,
  language        TEXT NOT NULL DEFAULT 'fr',
  status          TEXT NOT NULL DEFAULT 'a_documenter' CHECK (status IN ('a_documenter', 'en_cours', 'resolu')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id              TEXT PRIMARY KEY,
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_name      TEXT NOT NULL,
  actor_role      TEXT NOT NULL,
  ministry_id     TEXT NOT NULL DEFAULT 'all',
  action          TEXT NOT NULL,
  target          TEXT NOT NULL,
  classification  TEXT,
  outcome         TEXT NOT NULL CHECK (outcome IN ('autorise', 'refuse'))
);

CREATE INDEX IF NOT EXISTS idx_audit_occurred ON audit_logs(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_ministry ON audit_logs(ministry_id);

CREATE TABLE IF NOT EXISTS ai_settings (
  id                                 SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  strict_grounding                   BOOLEAN NOT NULL DEFAULT TRUE,
  require_human_validation_public    BOOLEAN NOT NULL DEFAULT TRUE,
  outdated_threshold_days            INTEGER NOT NULL DEFAULT 365 CHECK (outdated_threshold_days BETWEEN 30 AND 1095),
  active_model                       TEXT NOT NULL DEFAULT 'gemini-helium',
  demo_watermark_enabled             BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at                         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 11. TRIGGERS `updated_at`
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_ministries_updated ON ministries;
CREATE TRIGGER trg_ministries_updated BEFORE UPDATE ON ministries FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_procedures_updated ON procedures;
CREATE TRIGGER trg_procedures_updated BEFORE UPDATE ON procedures FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_documents_updated ON documents;
CREATE TRIGGER trg_documents_updated BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_application_types_updated ON application_types;
CREATE TRIGGER trg_application_types_updated BEFORE UPDATE ON application_types FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_applications_updated ON applications;
CREATE TRIGGER trg_applications_updated BEFORE UPDATE ON applications FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_reports_updated ON reports;
CREATE TRIGGER trg_reports_updated BEFORE UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_settings_updated ON ai_settings;
CREATE TRIGGER trg_ai_settings_updated BEFORE UPDATE ON ai_settings FOR EACH ROW EXECUTE FUNCTION gov360_set_updated_at();

COMMIT;
