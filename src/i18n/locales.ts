import type { LanguageOption } from '../types/domain';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'fr',
    label: 'Français',
    nativeLabel: 'Français',
    status: 'active',
    note: 'Langue officielle de référence du portail.',
  },
  {
    code: 'ha',
    label: 'Haoussa',
    nativeLabel: 'Hausa',
    status: 'roadmap',
    note: 'Traduction assistée disponible — validation linguistique institutionnelle recommandée.',
  },
  {
    code: 'dje',
    label: 'Zarma',
    nativeLabel: 'Zarma',
    status: 'roadmap',
    note: 'Glossaire administratif en déploiement progressif.',
  },
  {
    code: 'knc',
    label: 'Kanouri',
    nativeLabel: 'Kanuri',
    status: 'roadmap',
    note: 'Interface multilingue prête pour le déploiement régional.',
  },
  {
    code: 'tzm',
    label: 'Tamasheq',
    nativeLabel: 'Tamajaq',
    status: 'roadmap',
    note: 'Architecture multilingue et assistance vocale prévues.',
  },
];

export const RELIABILITY_META = {
  official_verified: {
    label: 'Source vérifiée et publiée',
    short: 'Vérifiée',
    textClass: 'text-[#0E8A4E]',
    surfaceClass: 'bg-[#E6F4EC]',
    description: 'Source contrôlée et validée par l’administration compétente.',
  },
  unverified_demo: {
    label: 'Référentiel en cours de validation',
    short: 'À confirmer',
    textClass: 'text-[#41544A]',
    surfaceClass: 'bg-[#EEF3F0]',
    description: 'Fiche structurée soumise à confirmation du service propriétaire.',
  },
  outdated: {
    label: 'Mise à jour requise',
    short: 'À actualiser',
    textClass: 'text-[#C24A00]',
    surfaceClass: 'bg-[#FFF3E8]',
    description: 'Date de vérification ancienne : veuillez confirmer auprès du service compétent.',
  },
  unavailable: {
    label: 'Information indisponible',
    short: 'Indisponible',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
    description: 'Aucune source autorisée suffisante ne permet de confirmer cette donnée.',
  },
} as const;

export const CLASSIFICATION_META = {
  public: { label: 'Public', color: 'text-[#0E8A4E]' },
  interne: { label: 'Interne', color: 'text-[#0E6B3E]' },
  confidentiel: { label: 'Confidentiel', color: 'text-[#C24A00]' },
  acces_restreint: { label: 'Accès restreint', color: 'text-[#991B1B]' },
} as const;

export const WORKFLOW_META = {
  brouillon: { label: 'Brouillon', color: 'text-[#41544A]' },
  en_revision: { label: 'En révision', color: 'text-[#C24A00]' },
  valide: { label: 'Validé', color: 'text-[#0E6B3E]' },
  publie: { label: 'Publié', color: 'text-[#0E8A4E]' },
  archive: { label: 'Archivé', color: 'text-[#5C6F65]' },
  rejete: { label: 'Rejeté', color: 'text-[#991B1B]' },
} as const;

export const APPLICATION_STATUS_META = {
  brouillon: {
    label: 'Brouillon enregistré',
    short: 'Brouillon',
    textClass: 'text-[#41544A]',
    surfaceClass: 'bg-[#EEF3F0]',
  },
  soumise: {
    label: 'Demande soumise',
    short: 'Soumise',
    textClass: 'text-[#0B3D26]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  paiement_en_attente: {
    label: 'Règlement en attente',
    short: 'À régler',
    textClass: 'text-[#C24A00]',
    surfaceClass: 'bg-[#FFF3E8]',
  },
  payee_demo: {
    label: 'Quittance enregistrée · En attente de prise en charge',
    short: 'Payée',
    textClass: 'text-[#0E6B3E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  en_attente_verification: {
    label: 'En attente de vérification',
    short: 'À vérifier',
    textClass: 'text-[#92400E]',
    surfaceClass: 'bg-[#FEF3C7]',
  },
  en_instruction: {
    label: 'En cours d’instruction',
    short: 'En instruction',
    textClass: 'text-[#0B3D26]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  complement_requis: {
    label: 'Pièces complémentaires demandées',
    short: 'Complément requis',
    textClass: 'text-[#C24A00]',
    surfaceClass: 'bg-[#FFF3E8]',
  },
  en_attente_validation: {
    label: 'En attente de validation',
    short: 'Validation',
    textClass: 'text-[#0E6B3E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  approuvee: {
    label: 'Dossier approuvé',
    short: 'Approuvée',
    textClass: 'text-[#0E8A4E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  prete_au_retrait: {
    label: 'Document disponible',
    short: 'Disponible',
    textClass: 'text-[#0E8A4E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  rejetee: {
    label: 'Demande rejetée',
    short: 'Rejetée',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
  cloturee: {
    label: 'Dossier clôturé',
    short: 'Clôturée',
    textClass: 'text-[#41544A]',
    surfaceClass: 'bg-[#EEF3F0]',
  },
} as const;

export const PAYMENT_METHOD_META = {
  mynita: {
    label: 'MyNita',
    inputLabel: 'Numéro de compte MyNita',
    placeholder: '+227 96 00 00 00',
  },
  amanata: {
    label: 'AmanaTa',
    inputLabel: 'Numéro de compte AmanaTa',
    placeholder: '+227 90 00 00 00',
  },
  carte_bancaire: {
    label: 'Carte Bancaire',
    inputLabel: '4 derniers chiffres de la carte',
    placeholder: '4242',
  },
} as const;

export const DOCUMENT_AI_VERDICT_META = {
  conforme_a_valider: {
    label: 'Pièce conforme · En attente d’approbation',
    short: 'Conforme',
    textClass: 'text-[#0E8A4E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  a_verifier: {
    label: 'Vérification approfondie requise',
    short: 'À vérifier',
    textClass: 'text-[#C24A00]',
    surfaceClass: 'bg-[#FFF3E8]',
  },
  rejet_suggere: {
    label: 'Anomalie majeure détectée',
    short: 'Non conforme',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
} as const;

export const DOCUMENT_HUMAN_STATUS_META = {
  en_attente: {
    label: 'En attente de décision',
    short: 'En attente',
    textClass: 'text-[#41544A]',
    surfaceClass: 'bg-[#EEF3F0]',
  },
  valide_humain: {
    label: 'Approuvée par le service',
    short: 'Approuvée',
    textClass: 'text-[#0E8A4E]',
    surfaceClass: 'bg-[#E6F4EC]',
  },
  refuse_humain: {
    label: 'Refusée par le service',
    short: 'Refusée',
    textClass: 'text-[#991B1B]',
    surfaceClass: 'bg-[#FEE2E2]',
  },
} as const;
