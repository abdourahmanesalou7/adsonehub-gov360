import type { LanguageOption } from '../types/domain';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'fr',
    label: 'Français',
    nativeLabel: 'Français',
    status: 'active',
    note: 'Langue initiale de référence de la plateforme.',
  },
  {
    code: 'ha',
    label: 'Haoussa',
    nativeLabel: 'Hausa',
    status: 'roadmap',
    note: 'Réponses IA indicatives possibles — traductions administratives non officielles tant que non validées.',
  },
  {
    code: 'dje',
    label: 'Zarma',
    nativeLabel: 'Zarma',
    status: 'roadmap',
    note: 'Glossaire administratif en préparation — toute restitution automatique reste indicative et non officielle.',
  },
  {
    code: 'knc',
    label: 'Kanouri',
    nativeLabel: 'Kanuri',
    status: 'roadmap',
    note: 'Architecture i18n prête — traduction officielle soumise à validation linguistique habilitée.',
  },
  {
    code: 'tzm',
    label: 'Tamasheq',
    nativeLabel: 'Tamajaq',
    status: 'roadmap',
    note: 'Architecture i18n prête — future interface vocale prévue pour l’accessibilité.',
  },
];

export const RELIABILITY_META = {
  official_verified: {
    label: 'Officielle validée',
    short: 'Validée',
    textClass: 'text-[#1F6E4A]',
    surfaceClass: 'bg-[#EAF3EE]',
    description: 'Source vérifiée et validée par une autorité habilitée.',
  },
  unverified_demo: {
    label: 'Donnée de démonstration · À valider',
    short: 'Démo / non vérifiée',
    textClass: 'text-[#475569]',
    surfaceClass: 'bg-[#EFEBE1]',
    description: 'Contenu gabarit ADS ONEHUB — ne remplace pas un texte officiel vérifié.',
  },
  outdated: {
    label: 'Ancienne · À re-vérifier',
    short: 'À re-vérifier',
    textClass: 'text-[#92400E]',
    surfaceClass: 'bg-[#FEF3C7]',
    description: 'Date de vérification ancienne : confirmez auprès du service compétent.',
  },
  unavailable: {
    label: 'Information indisponible',
    short: 'Indisponible',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
    description: 'Aucune source autorisée suffisante ne permet de confirmer cette information.',
  },
} as const;

export const CLASSIFICATION_META = {
  public: { label: 'Public', color: 'text-[#1F6E4A]' },
  interne: { label: 'Interne', color: 'text-[#1C3D6B]' },
  confidentiel: { label: 'Confidentiel', color: 'text-[#92400E]' },
  acces_restreint: { label: 'Accès restreint', color: 'text-[#991B1B]' },
} as const;

export const WORKFLOW_META = {
  brouillon: { label: 'Brouillon', color: 'text-[#475569]' },
  en_revision: { label: 'En révision', color: 'text-[#92400E]' },
  valide: { label: 'Validé', color: 'text-[#1C3D6B]' },
  publie: { label: 'Publié', color: 'text-[#1F6E4A]' },
  archive: { label: 'Archivé', color: 'text-[#64748B]' },
  rejete: { label: 'Rejeté', color: 'text-[#991B1B]' },
} as const;

export const APPLICATION_STATUS_META = {
  paiement_en_attente: {
    label: 'Paiement en attente',
    short: 'À payer',
    textClass: 'text-[#92400E]',
    surfaceClass: 'bg-[#FEF3C7]',
  },
  payee_demo: {
    label: 'Payée (démo) · En attente de prise en charge',
    short: 'Payée (démo)',
    textClass: 'text-[#1C3D6B]',
    surfaceClass: 'bg-[#E8EEF6]',
  },
  en_instruction: {
    label: 'En cours d’instruction',
    short: 'En instruction',
    textClass: 'text-[#1C3D6B]',
    surfaceClass: 'bg-[#E8EEF6]',
  },
  complement_requis: {
    label: 'Complément d’information requis',
    short: 'Complément requis',
    textClass: 'text-[#92400E]',
    surfaceClass: 'bg-[#FEF3C7]',
  },
  approuvee: {
    label: 'Dossier approuvé',
    short: 'Approuvée',
    textClass: 'text-[#1F6E4A]',
    surfaceClass: 'bg-[#EAF3EE]',
  },
  prete_au_retrait: {
    label: 'Prête au retrait',
    short: 'Prête au retrait',
    textClass: 'text-[#1F6E4A]',
    surfaceClass: 'bg-[#EAF3EE]',
  },
  rejetee: {
    label: 'Demande rejetée',
    short: 'Rejetée',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
} as const;

export const PAYMENT_METHOD_META = {
  airtel_money_demo: {
    label: 'Airtel Money (Démo)',
    inputLabel: 'Numéro Airtel Money fictif (ex. 96 00 00 00)',
    placeholder: '+227 96 00 00 00',
  },
  moov_money_demo: {
    label: 'Moov Money (Démo)',
    inputLabel: 'Numéro Moov Money fictif (ex. 90 00 00 00)',
    placeholder: '+227 90 00 00 00',
  },
  zamani_cash_demo: {
    label: 'Zamani Cash (Démo)',
    inputLabel: 'Numéro Zamani Cash fictif',
    placeholder: '+227 80 00 00 00',
  },
  carte_bancaire_demo: {
    label: 'Carte bancaire (Démo)',
    inputLabel: '4 derniers chiffres simulés (aucun numéro réel)',
    placeholder: '4242',
  },
  tresor_quittance_demo: {
    label: 'Quittance Trésor (Démo)',
    inputLabel: 'Référence de pré-quittance fictive',
    placeholder: 'QUITT-TEST-001',
  },
} as const;

export const DOCUMENT_AI_VERDICT_META = {
  conforme_a_valider: {
    label: 'Pré-conforme · À valider',
    short: 'Pré-conforme',
    textClass: 'text-[#1F6E4A]',
    surfaceClass: 'bg-[#EAF3EE]',
  },
  a_verifier: {
    label: 'Point à vérifier par un agent',
    short: 'À vérifier',
    textClass: 'text-[#92400E]',
    surfaceClass: 'bg-[#FEF3C7]',
  },
  rejet_suggere: {
    label: 'Alerte critique · Remplacement conseillé',
    short: 'Alerte critique',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
} as const;

export const DOCUMENT_HUMAN_STATUS_META = {
  en_attente: {
    label: 'Validation humaine en attente',
    short: 'En attente',
    textClass: 'text-[#475569]',
    surfaceClass: 'bg-[#EFEBE1]',
  },
  valide_humain: {
    label: 'Validée par agent',
    short: 'Validée',
    textClass: 'text-[#1F6E4A]',
    surfaceClass: 'bg-[#EAF3EE]',
  },
  refuse_humain: {
    label: 'Refusée par agent',
    short: 'Refusée',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
} as const;


