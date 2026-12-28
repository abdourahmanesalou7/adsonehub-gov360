import type { ApplicationType, CitizenApplication, Ministry, Procedure } from '../../src/types/domain.ts';

export const MAEC_MINISTRY: Ministry = {
  id: 'min-mae',
  code: 'MIN-MAE',
  name: "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
  acronym: 'MAEC/NE',
  sector: "Diplomatie, passeports & Nigériens à l'extérieur",
  description:
    "Gestion des passeports diplomatiques et de service, coordination consulaire et accompagnement administratif des Nigériens résidant à l'étranger, en lien avec la DST pour les titres biométriques.",
  address: 'Niamey — Boulevard de la République, Zone Ministérielle',
  contact: 'contact@diplomatie.gouv.ne',
  website: 'https://www.diplomatie.gouv.ne',
  dataOrigin: 'official_verified',
};

export interface GovernanceAssignment {
  ministryId: string;
  ministryName: string;
  competentService: string;
  coManagingMinistryIds?: string[];
  coManagingMinistryNames?: string[];
}

export const PROCEDURE_GOVERNANCE: Record<string, GovernanceAssignment> = {
  'proc-passeport': {
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: 'DST — Direction de la Surveillance du Territoire',
    coManagingMinistryIds: ['min-mae'],
    coManagingMinistryNames: [
      "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur (MAEC/NE)",
    ],
  },
  'proc-passeport-mae': {
    ministryId: 'min-mae',
    ministryName:
      "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    competentService:
      "Direction des Affaires Consulaires et des Nigériens à l'Extérieur (Ambassades & Consulats)",
    coManagingMinistryIds: ['min-int'],
    coManagingMinistryNames: [
      "Ministère de l'Intérieur et de la Sécurité Publique (DST)",
    ],
  },
  'proc-naissance': {
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Direction Générale de l'État Civil / Centres communaux",
    coManagingMinistryIds: ['min-mae'],
    coManagingMinistryNames: [
      "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur (actes consulaires)",
    ],
  },
  'proc-nationalite': {
    ministryId: 'min-jus',
    ministryName: 'Ministère de la Justice et des Droits Humains',
    competentService: 'Greffe du Tribunal de Grande Instance (TGI)',
  },
  'proc-casier': {
    ministryId: 'min-jus',
    ministryName: 'Ministère de la Justice et des Droits Humains',
    competentService:
      'Service du Casier Judiciaire — Greffes des Tribunaux de Grande Instance',
  },
  'proc-entreprise': {
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: "Maison de l'Entreprise / Guichet Unique",
    coManagingMinistryIds: ['min-fin', 'min-jus'],
    coManagingMinistryNames: [
      "Ministère de l'Économie et des Finances (DGI / NIF)",
      'Ministère de la Justice et des Droits Humains (RCCM)',
    ],
  },
  'proc-nif': {
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'Direction Générale des Impôts (DGI)',
  },
  'proc-diplome': {
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: 'Direction des Examens et Concours',
  },
  'proc-concours': {
    ministryId: 'min-fp',
    ministryName: 'Ministère de la Fonction Publique et du Travail',
    competentService: 'Direction Générale des Concours et de la Fonction Publique',
  },
  'proc-vaccin': {
    ministryId: 'min-san',
    ministryName: 'Ministère de la Santé Publique',
    competentService: 'Direction de la Vaccination et des Centres Agréés',
  },
  'proc-permis-construire': {
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: "Direction de l'Urbanisme et de la Construction",
  },
};

export const APPLICATION_TYPE_GOVERNANCE: Record<string, GovernanceAssignment> = {
  'app-passeport-nouveau': PROCEDURE_GOVERNANCE['proc-passeport'],
  'app-passeport-renouvellement': PROCEDURE_GOVERNANCE['proc-passeport'],
  'app-passeport-consulaire': PROCEDURE_GOVERNANCE['proc-passeport-mae'],
  'app-casier-judiciaire': PROCEDURE_GOVERNANCE['proc-casier'],
  'app-certificat-nationalite': PROCEDURE_GOVERNANCE['proc-nationalite'],
  'app-acte-naissance': PROCEDURE_GOVERNANCE['proc-naissance'],
  'app-creation-entreprise': PROCEDURE_GOVERNANCE['proc-entreprise'],
};

export const EXTRA_MAEC_PROCEDURE: Procedure = {
  id: 'proc-passeport-mae',
  code: 'PROC-MAE-001',
  title:
    "Passeport diplomatique, de service ou consulaire (Nigériens à l'Extérieur)",
  categoryId: 'cat-passeports',
  ministryId: MAEC_MINISTRY.id,
  ministryName: MAEC_MINISTRY.name,
  competentService:
    "Direction des Affaires Consulaires et des Nigériens à l'Extérieur (Ambassades & Consulats)",
  coManagingMinistryIds: ['min-int'],
  coManagingMinistryNames: [
    "Ministère de l'Intérieur et de la Sécurité Publique (DST)",
  ],
  summary:
    "Demande ou renouvellement de passeport diplomatique, de passeport de service ou de passeport ordinaire biométrique déposé via les ambassades et consulats du Niger, en coordination technique avec la DST.",
  eligibility: [
    "Titulaire d'une fonction ouvrant droit au passeport diplomatique ou de service, ou citoyen nigérien résidant à l'étranger.",
    "Inscription consulaire ou ordre de mission officiel selon la nature du titre demandé.",
    'Enrôlement biométrique effectué au poste diplomatique, consulaire ou auprès de la DST.',
  ],
  requiredDocuments: [
    {
      id: 'pm-d1',
      label: 'Ancien passeport ou déclaration officielle de perte/vol',
      required: true,
    },
    {
      id: 'pm-d2',
      label: "Extrait d'acte de naissance et carte consulaire (diaspora)",
      required: true,
    },
    {
      id: 'pm-d3',
      label:
        'Ordre de mission / décret de nomination (passeport diplomatique ou de service)',
      required: false,
      notes: 'Obligatoire pour les titres diplomatiques et de service.',
    },
    {
      id: 'pm-d4',
      label: 'Certificat de nationalité nigérienne',
      required: true,
    },
  ],
  steps: [
    {
      order: 1,
      title: 'Dépôt du dossier auprès du MAEC/NE ou du poste consulaire',
      description:
        "Vérification de l'éligibilité consulaire ou diplomatique par les services du Ministère des Affaires Étrangères.",
    },
    {
      order: 2,
      title: 'Transmission sécurisée vers la DST pour instruction biométrique',
      description:
        "Coordination interministérielle entre le MAEC/NE et la Direction de la Surveillance du Territoire (DST) pour contrôle et production du titre.",
    },
    {
      order: 3,
      title: 'Enrôlement biométrique et retrait du passeport',
      description:
        "Retrait au poste diplomatique, consulaire ou au guichet dédié du MAEC/NE à Niamey sur présentation du récépissé.",
    },
  ],
  costLabel: 'Exonération ou barème applicable selon la catégorie de titre',
  delayLabel: 'Variable selon le poste diplomatique et le délai de routage DST',
  address:
    "Ministère des Affaires Étrangères (Niamey) / Ambassades et Consulats du Niger",
  contact: 'contact@diplomatie.gouv.ne',
  officialLinks: [],
  documentRefs: [],
  lastVerifiedAt: '2026-12-20',
  reliabilityStatus: 'official_verified',
  dataOrigin: 'official_verified',
  tags: [
    'passeport',
    'diplomatique',
    'service',
    'consulaire',
    'diaspora',
    'ambassade',
    'consulat',
    'mae',
    'dst',
    'étranger',
  ],
};

export const EXTRA_MAEC_APPLICATION_TYPE: ApplicationType = {
  id: 'app-passeport-consulaire',
  code: 'DEM-PASS-MAE',
  procedureId: 'proc-passeport-mae',
  categoryId: 'cat-passeports',
  ministryId: MAEC_MINISTRY.id,
  ministryName: MAEC_MINISTRY.name,
  competentService:
    "Direction des Affaires Consulaires et des Nigériens à l'Extérieur (Ambassades & Consulats)",
  coManagingMinistryIds: ['min-int'],
  coManagingMinistryNames: [
    "Ministère de l'Intérieur et de la Sécurité Publique (DST)",
  ],
  title:
    "Passeport diplomatique, de service ou consulaire (Nigériens à l'Extérieur)",
  shortTitle: 'Passeport MAEC/NE',
  description:
    "Initiez votre demande ou renouvellement de passeport via le Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur, en coordination directe avec la DST.",
  demoFeeAmountXof: 35000,
  feeDisclaimer:
    'Redevance applicable aux passeports ordinaires consulaires ; exonération réglementaire possible pour les titres diplomatiques et de service.',
  indicativeDelayLabel: 'Selon poste diplomatique / consulaire et traitement DST',
  eligibilitySummary: [
    "Être citoyen nigérien résidant à l'étranger ou agent/officiel éligible au passeport diplomatique ou de service.",
    'Rattacher la demande à un poste diplomatique, consulaire ou au guichet central MAEC/NE.',
  ],
  criteriaFields: [
    {
      key: 'typeTitre',
      label: 'Catégorie de passeport demandée',
      type: 'select',
      required: true,
      options: [
        { value: 'consulaire_ordinaire', label: "Passeport ordinaire biométrique (Nigériens à l'Extérieur)" },
        { value: 'service', label: 'Passeport de service' },
        { value: 'diplomatique', label: 'Passeport diplomatique' },
      ],
    },
    {
      key: 'posteDiplomatique',
      label: 'Guichet / Poste diplomatique ou consulaire de rattachement',
      type: 'select',
      required: true,
      options: [
        { value: 'maec_niamey', label: 'Niamey — Guichet central MAEC/NE & liaison DST' },
        { value: 'amb_paris', label: 'Ambassade du Niger — Paris' },
        { value: 'amb_bruxelles', label: 'Ambassade du Niger — Bruxelles' },
        { value: 'amb_rabat', label: 'Ambassade du Niger — Rabat' },
        { value: 'amb_abidjan', label: 'Ambassade du Niger — Abidjan' },
        { value: 'amb_dakar', label: 'Ambassade du Niger — Dakar' },
        { value: 'amb_washington', label: 'Ambassade du Niger — Washington' },
        { value: 'cons_jeddah', label: 'Consulat Général — Djeddah' },
        { value: 'cons_kano', label: 'Consulat Général — Kano' },
      ],
    },
    {
      key: 'numeroImmatriculationConsulaire',
      label: 'Numéro de carte consulaire ou référence mission',
      type: 'text',
      required: false,
      placeholder: 'Ex. CONS-2026-00412 ou OM-MAEC-2026',
      maxLength: 60,
    },
    {
      key: 'motifDemande',
      label: 'Objet de la demande',
      type: 'select',
      required: true,
      options: [
        { value: 'premiere_demande', label: 'Première demande' },
        { value: 'renouvellement', label: 'Renouvellement (expiration / pages épuisées)' },
        { value: 'perte_vol', label: 'Perte ou vol (déclaration jointe)' },
      ],
    },
    {
      key: 'confirmationPresence',
      label: "Je confirme me présenter au poste consulaire ou à la DST pour l'enrôlement biométrique",
      type: 'checkbox',
      required: true,
    },
  ],
  requiredDocs: [
    { id: 'pm-d1', label: "Extrait d'acte de naissance", required: true },
    { id: 'pm-d2', label: 'Certificat de nationalité nigérienne', required: true },
    { id: 'pm-d3', label: 'Carte consulaire ou ordre de mission officiel', required: true },
    { id: 'pm-d4', label: 'Ancien passeport (en cas de renouvellement)', required: false },
  ],
  pickupLocation: 'Poste diplomatique, consulaire ou guichet central MAEC/NE',
  dataOrigin: 'demo',
};

export function applyMinistryGovernanceToStore(data: {
  ministries: Ministry[];
  procedures: Procedure[];
  applicationTypes: ApplicationType[];
  applications: CitizenApplication[];
}): void {
  // 1. Ensure MAEC/NE exists in ministries
  if (!data.ministries.some((m) => m.id === MAEC_MINISTRY.id)) {
    data.ministries.splice(1, 0, structuredClone(MAEC_MINISTRY));
  }

  // 2. Cleanly assign competentService & co-managing ministries to procedures
  for (const proc of data.procedures) {
    const gov = PROCEDURE_GOVERNANCE[proc.id];
    if (gov) {
      proc.ministryId = gov.ministryId;
      proc.ministryName = gov.ministryName;
      proc.competentService = gov.competentService;
      proc.coManagingMinistryIds = gov.coManagingMinistryIds;
      proc.coManagingMinistryNames = gov.coManagingMinistryNames;
    }
  }
  if (!data.procedures.some((p) => p.id === EXTRA_MAEC_PROCEDURE.id)) {
    data.procedures.splice(1, 0, structuredClone(EXTRA_MAEC_PROCEDURE));
  }

  // 3. Cleanly assign competentService & co-managing ministries to applicationTypes
  for (const t of data.applicationTypes) {
    const gov = APPLICATION_TYPE_GOVERNANCE[t.id];
    if (gov) {
      t.ministryId = gov.ministryId;
      t.ministryName = gov.ministryName;
      t.competentService = gov.competentService;
      t.coManagingMinistryIds = gov.coManagingMinistryIds;
      t.coManagingMinistryNames = gov.coManagingMinistryNames;
    }
    // Enrich passport enrollment centers to include both DST and MAEC/NE consular desks
    if (t.id === 'app-passeport-nouveau' || t.id === 'app-passeport-renouvellement') {
      t.pickupLocation =
        "Centre DST choisi (Niger) ou poste consulaire MAEC/NE (Nigériens à l'Extérieur)";
      const centreField = t.criteriaFields.find((f) => f.key === 'centreEnrolement');
      if (centreField && centreField.options) {
        centreField.label = 'Guichet / Centre d’enrôlement (DST ou MAEC/NE)';
        centreField.options = [
          { value: 'niamey_dst', label: 'Niamey — DST (Direction de la Surveillance du Territoire)' },
          { value: 'maradi_dst', label: 'Maradi — Antenne régionale DST' },
          { value: 'zinder_dst', label: 'Zinder — Antenne régionale DST' },
          { value: 'tahoua_dst', label: 'Tahoua — Antenne régionale DST' },
          { value: 'agadez_dst', label: 'Agadez — Antenne régionale DST' },
          { value: 'maec_niamey', label: 'Niamey — MAEC/NE (titres diplomatiques et de service)' },
          { value: 'maec_ambassade', label: "Étranger — Ambassade / Consulat (Nigériens à l'Extérieur)" },
        ];
      }
    }
  }
  if (!data.applicationTypes.some((t) => t.id === EXTRA_MAEC_APPLICATION_TYPE.id)) {
    data.applicationTypes.splice(2, 0, structuredClone(EXTRA_MAEC_APPLICATION_TYPE));
  }

  // 4. Backfill existing citizen applications so co-management routing works immediately
  for (const app of data.applications) {
    const gov = APPLICATION_TYPE_GOVERNANCE[app.typeId];
    if (gov) {
      app.ministryId = gov.ministryId;
      app.ministryName = gov.ministryName;
      app.competentService = gov.competentService;
      app.coManagingMinistryIds = gov.coManagingMinistryIds;
      app.coManagingMinistryNames = gov.coManagingMinistryNames;
    }
  }
}
