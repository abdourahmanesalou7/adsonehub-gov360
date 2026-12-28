-- =============================================================================
-- ADS GOV360 — Données initiales idempotentes (PostgreSQL)
-- Concepteur et éditeur : ADS ONEHUB
-- Utilisation : psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/seed.sql
-- IMPORTANT : Données de démonstration uniquement. Tarifs fictifs non officiels.
-- =============================================================================

BEGIN;

-- Paramètres IA par défaut
INSERT INTO ai_settings (id, strict_grounding, require_human_validation_public, outdated_threshold_days, active_model, demo_watermark_enabled)
VALUES (1, TRUE, TRUE, 365, 'openai/gpt-oss-120b', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Ministères de démonstration
INSERT INTO ministries (id, code, name, acronym, sector, description, address, contact, website, data_origin) VALUES
  ('min-int', 'MIN-INT', 'Ministère de l''Intérieur et de la Sécurité Publique', 'MISP', 'Identité, état civil & sécurité', 'Coordination de la délivrance des titres d''identité et supervision territoriale.', 'Niamey — Quartier Administratif (démonstration)', 'contact-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-jus', 'MIN-JUS', 'Ministère de la Justice et des Droits Humains', 'MJDH', 'Justice & nationalité', 'Organisation des juridictions, casier judiciaire et certificats de nationalité.', 'Niamey — Plateau (démonstration)', 'justice-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-fin', 'MIN-FIN', 'Ministère de l''Économie et des Finances', 'MEF', 'Fiscalité & budget', 'Politique fiscale, identifiants fiscaux et redevances publiques.', 'Niamey — Zone Ministérielle (démonstration)', 'finances-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-com', 'MIN-COM', 'Ministère du Commerce et de l''Industrie', 'MCI', 'Entreprises & commerce', 'Création d''entreprises, immatriculation RCCM et régulation des échanges.', 'Niamey — Guichet Unique (démonstration)', 'commerce-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-edu', 'MIN-EDU', 'Ministère de l''Éducation Nationale', 'MEN', 'Éducation & examens', 'Établissements scolaires, authentification des diplômes et concours.', 'Niamey — Plateau (démonstration)', 'education-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-san', 'MIN-SAN', 'Ministère de la Santé Publique', 'MSP', 'Santé & prévention', 'Soins primaires, carnets de vaccination internationaux et agréments.', 'Niamey — Quartier Administratif (démonstration)', 'sante-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-fp',  'MIN-FP',  'Ministère de la Fonction Publique et du Travail', 'MFPT', 'Emploi & concours', 'Concours publics, gestion des carrières et réglementation du travail.', 'Niamey — Zone Administrative (démonstration)', 'fp-demo@gov360.example', '#reference-a-confirmer', 'demo'),
  ('min-urb', 'MIN-URB', 'Ministère de l''Urbanisme et de l''Habitat', 'MUH', 'Urbanisme & foncier', 'Permis de construire, aménagement urbain et lotissements.', 'Niamey — Plateau (démonstration)', 'urbanisme-demo@gov360.example', '#reference-a-confirmer', 'demo')
ON CONFLICT (id) DO NOTHING;

-- 15 domaines de services
INSERT INTO service_categories (id, slug, label, description, sort_order) VALUES
  ('cat-etat-civil',  'etat-civil',       'État civil',               'Actes de naissance, mariage, décès et légalisations.', 1),
  ('cat-nationalite', 'nationalite',      'Nationalité',              'Certificats de nationalité et pièces afférentes.', 2),
  ('cat-passeports',  'passeports',       'Passeports',               'Demande, renouvellement et retrait de passeport biométrique.', 3),
  ('cat-justice',     'justice',          'Justice',                  'Casier judiciaire, extraits de jugement et assistance juridique.', 4),
  ('cat-education',   'education',        'Éducation',                'Authentification de diplômes, équivalences et inscriptions.', 5),
  ('cat-sante',       'sante',            'Santé',                    'Vaccination internationale, certificats et agréments sanitaires.', 6),
  ('cat-fiscalite',   'fiscalite',        'Fiscalité',                'Numéro d''identification fiscale, déclarations et quitus.', 7),
  ('cat-entreprises', 'entreprises',      'Création d''entreprises',  'Immatriculation, RCCM, statuts et guichet unique.', 8),
  ('cat-emploi',      'emploi',           'Emploi',                   'Attestations de travail, droits sociaux et orientation.', 9),
  ('cat-concours',    'concours',         'Concours publics',         'Dossiers de candidature, conditions et résultats.', 10),
  ('cat-agriculture', 'agriculture',      'Agriculture',              'Coopératives rurales, appuis techniques et intrants.', 11),
  ('cat-commerce',    'commerce',         'Commerce',                 'Licences commerciales, importation et conformité.', 12),
  ('cat-transport',   'transport',        'Transport',                'Permis de conduire, cartes grises et visites techniques.', 13),
  ('cat-urbanisme',   'urbanisme',        'Urbanisme',                'Permis de construire, titres fonciers et conformité.', 14),
  ('cat-social',      'services-sociaux', 'Services sociaux',         'Protection sociale, aides familiales et accompagnement.', 15)
ON CONFLICT (id) DO NOTHING;

-- Utilisateurs de démonstration (sans mot de passe en clair)
INSERT INTO users (id, full_name, email, role, ministry_id, is_global_scope, active, data_origin) VALUES
  ('usr-1', 'A. Ibrahim (Démo)',  'a.ibrahim@demo.gov360.example',  'validateur',        'min-int', FALSE, TRUE, 'demo'),
  ('usr-2', 'F. Garba (Démo)',    'f.garba@demo.gov360.example',    'admin_ministeriel', 'min-jus', FALSE, TRUE, 'demo'),
  ('usr-3', 'M. Moussa (Démo)',   'm.moussa@demo.gov360.example',   'redacteur',         'min-com', FALSE, TRUE, 'demo'),
  ('usr-4', 'H. Abdou (Démo)',    'h.abdou@demo.gov360.example',    'redacteur',         'min-fin', FALSE, TRUE, 'demo'),
  ('usr-5', 'N. Boubacar (Démo)', 'n.boubacar@demo.gov360.example', 'decideur',          NULL,      TRUE,  TRUE, 'demo'),
  ('usr-6', 'S. Hassane (Démo)',  's.hassane@demo.gov360.example',  'superadmin',        NULL,      TRUE,  TRUE, 'demo')
ON CONFLICT (id) DO NOTHING;

-- Types de demandes citoyennes en ligne (tarifs fictifs explicitement signalés)
INSERT INTO application_types (
  id, code, category_id, ministry_id, title, short_title, description,
  fee_amount_xof, fee_disclaimer, indicative_delay_label, pickup_location, data_origin
) VALUES
  ('app-passeport-nouveau', 'DEM-PASS-NEW', 'cat-passeports', 'min-int',
   'Première demande de passeport ordinaire biométrique', 'Nouveau passeport',
   'Pré-demande complète avec critères d''éligibilité, références de pièces et simulation de quittance avant enrôlement biométrique.',
   35000, 'Montant de démonstration non officiel — à remplacer par le barème officiel validé.',
   'Variable selon centre d''enrôlement (délai indicatif de démonstration)',
   'Centre d''enrôlement biométrique habilité (à sélectionner après convention)', 'demo'),
  ('app-passeport-renouvellement', 'DEM-PASS-REN', 'cat-passeports', 'min-int',
   'Renouvellement de passeport ordinaire biométrique', 'Renouvellement passeport',
   'Renouvellement suite à expiration, épuisement des pages, détérioration ou perte déclarée.',
   35000, 'Montant de démonstration non officiel — à remplacer par le barème officiel validé.',
   'Variable selon centre d''enrôlement (délai indicatif de démonstration)',
   'Centre d''enrôlement biométrique habilité (à sélectionner après convention)', 'demo'),
  ('app-casier-judiciaire', 'DEM-CASIER-B3', 'cat-justice', 'min-jus',
   'Extrait de casier judiciaire (Bulletin n°3)', 'Casier judiciaire',
   'Demande en ligne du bulletin n°3 destinée aux concours, emplois et démarches administratives.',
   1500, 'Montant de démonstration non officiel — à confirmer auprès du greffe compétent.',
   'Délai indicatif de démonstration — à confirmer par la juridiction',
   'Service du casier judiciaire du tribunal compétent', 'demo'),
  ('app-certificat-nationalite', 'DEM-NAT-CERT', 'cat-nationalite', 'min-jus',
   'Demande de certificat de nationalité', 'Certificat nationalité',
   'Constitution préparatoire du dossier de nationalité avec justificatifs de filiation et simulation de frais de greffe.',
   5000, 'Montant de démonstration non officiel — à confirmer au greffe du tribunal.',
   'Délai indicatif de démonstration — variable selon la charge du greffe',
   'Greffe du Tribunal de Grande Instance compétent', 'demo'),
  ('app-acte-naissance', 'DEM-EC-NAIS', 'cat-etat-civil', 'min-int',
   'Extrait ou copie intégrale d''acte de naissance', 'Acte de naissance',
   'Demande préparatoire d''extrait ou copie certifiée auprès du centre d''état civil détenteur du registre.',
   1000, 'Montant de démonstration non officiel — timbre communal à vérifier en mairie.',
   'Délai indicatif de démonstration — à confirmer en mairie',
   'Centre d''état civil du lieu de naissance', 'demo'),
  ('app-creation-entreprise', 'DEM-ENT-RCCM', 'cat-entreprises', 'min-com',
   'Création et immatriculation d''entreprise (Guichet unique)', 'Création d''entreprise',
   'Pré-enregistrement d''une entreprise individuelle ou société (RCCM / NIF) avec déclaration des promoteurs.',
   25000, 'Montant de démonstration non officiel — barème officiel variable selon forme juridique.',
   'Délai indicatif de démonstration — variable selon forme juridique',
   'Maison de l''Entreprise / Guichet unique compétent', 'demo')
ON CONFLICT (id) DO NOTHING;

-- Audit initial
INSERT INTO audit_logs (id, actor_name, actor_role, ministry_id, action, target, outcome) VALUES
  ('aud-init-sql', 'Script Bootstrap SQL', 'superadmin', 'all', 'Initialisation de la base de données PostgreSQL', 'ADS GOV360 v2', 'autorise')
ON CONFLICT (id) DO NOTHING;

COMMIT;
