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
