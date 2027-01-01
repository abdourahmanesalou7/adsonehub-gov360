import type {
  ApplicationType,
  CatalogDomainKey,
  CatalogDomainMeta,
  ProcedureKind,
} from '../../src/types/domain.ts';

export const NATIONAL_CATALOG_DOMAINS: CatalogDomainMeta[] = [
  {
    key: 'identite_etat_civil',
    code: 'A',
    label: 'Identité, citoyenneté et état civil',
    shortLabel: 'Identité & État civil',
    description: 'Passeports, carte nationale d’identité, actes de naissance, mariage, décès et résidence.',
  },
  {
    key: 'justice_territoire',
    code: 'B',
    label: 'Justice et administration territoriale',
    shortLabel: 'Justice & Territoire',
    description: 'Casier judiciaire, nationalité, légalisations, certifications conformes et déclarations de perte.',
  },
  {
    key: 'fiscalite_finances',
    code: 'C',
    label: 'Fiscalité et finances publiques',
    shortLabel: 'Fiscalité & Finances',
    description: 'Numéro d’identification fiscale (NIF), régularité fiscale, quitus, impôts et réclamations.',
  },
  {
    key: 'education_superieur',
    code: 'D',
    label: 'Éducation et enseignement supérieur',
    shortLabel: 'Éducation & Supérieur',
    description: 'Baccalauréat, relevés de notes, équivalences, attestations de scolarité, bourses et concours.',
  },
  {
    key: 'commerce_entrepreneuriat',
    code: 'E',
    label: 'Commerce et entrepreneuriat',
    shortLabel: 'Commerce & Entreprises',
    description: 'Création, modification, RCCM, carte de commerçant, autorisations et agréments.',
  },
  {
    key: 'foncier_habitat',
    code: 'F',
    label: 'Foncier, habitat et urbanisme',
    shortLabel: 'Foncier & Urbanisme',
    description: 'Titres fonciers, attestations de propriété, permis de construire, urbanisme et mutations.',
  },
  {
    key: 'emploi_social',
    code: 'G',
    label: 'Emploi et protection sociale',
    shortLabel: 'Emploi & Social',
    description: 'Attestations de travail, concours fonction publique, retraites, prestations et non-fonctionnaire.',
  },
  {
    key: 'consulaire_diaspora',
    code: 'H',
    label: 'Services consulaires et diaspora',
    shortLabel: 'Consulaire & Diaspora',
    description: 'Immatriculation consulaire, légalisations, état civil à l’étranger et assistance consulaire.',
  },
];

export const NIGER_REGIONS = [
  'Niamey',
  'Agadez',
  'Diffa',
  'Dosso',
  'Maradi',
  'Tahoua',
  'Tillabéri',
  'Zinder',
  'Diaspora / Ambassade',
] as const;

const UNCONFIRMED_FEE_NOTE =
  "Information à confirmer auprès de l'administration compétente — aucun tarif officiel non vérifié n'est pré-appliqué.";
const UNCONFIRMED_DELAY_NOTE =
  "Information à confirmer auprès de l'administration compétente";
const UNCONFIRMED_DOC_NOTE =
  "Pièce indicative — liste exacte à confirmer auprès du service compétent.";

const EXISTING_META_ENRICHMENT: Record<
  string,
  {
    domainKey: CatalogDomainKey;
    procedureKind: ProcedureKind;
    popular?: boolean;
    iconKey: string;
    requiresHonorDeclaration: boolean;
  }
> = {
  'app-passeport-nouveau': {
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'Globe',
    requiresHonorDeclaration: true,
  },
  'app-passeport-renouvellement': {
    domainKey: 'identite_etat_civil',
    procedureKind: 'renouvellement',
    popular: true,
    iconKey: 'RefreshCw',
    requiresHonorDeclaration: true,
  },
  'app-passeport-consulaire': {
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    iconKey: 'Plane',
    requiresHonorDeclaration: true,
  },
  'app-acte-naissance': {
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'FileText',
    requiresHonorDeclaration: false,
  },
  'app-casier-judiciaire': {
    domainKey: 'justice_territoire',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'Scale',
    requiresHonorDeclaration: true,
  },
  'app-certificat-nationalite': {
    domainKey: 'justice_territoire',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'ShieldCheck',
    requiresHonorDeclaration: true,
  },
  'app-attestation-bac': {
    domainKey: 'education_superieur',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'GraduationCap',
    requiresHonorDeclaration: true,
  },
  'app-creation-entreprise': {
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'inscription',
    popular: true,
    iconKey: 'Briefcase',
    requiresHonorDeclaration: true,
  },
};

function makeProc(
  partial: Omit<
    ApplicationType,
    | 'demoFeeAmountXof'
    | 'feeDisclaimer'
    | 'indicativeDelayLabel'
    | 'feeConfirmed'
    | 'delayConfirmed'
    | 'active'
    | 'recentlyAdded'
    | 'requiresHonorDeclaration'
    | 'dataOrigin'
    | 'createdAt'
  > & {
    popular?: boolean;
    recentlyAdded?: boolean;
    requiresHonorDeclaration?: boolean;
  }
): ApplicationType {
  return {
    ...partial,
    demoFeeAmountXof: 0,
    feeDisclaimer: UNCONFIRMED_FEE_NOTE,
    indicativeDelayLabel: UNCONFIRMED_DELAY_NOTE,
    feeConfirmed: false,
    delayConfirmed: false,
    active: true,
    recentlyAdded: partial.recentlyAdded ?? true,
    requiresHonorDeclaration: partial.requiresHonorDeclaration ?? true,
    createdAt: '2026-12-30',
    dataOrigin: 'demo',
  };
}

/**
 * 41 NEW complementary administrative procedures covering items 4–49
 * (zero duplicates with the 8 existing operational procedures in db.json).
 */
export const COMPLEMENTARY_NATIONAL_PROCEDURES: ApplicationType[] = [
  // A. IDENTITÉ, CITOYENNETÉ ET ÉTAT CIVIL (6 new — existing: 1,2,3,6)
  makeProc({
    id: 'app-cni-nouvelle',
    code: 'DEM-ID-CNI',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'CreditCard',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Direction de l'État Civil et de l'Identification (à confirmer selon commune)",
    title: "Carte nationale d'identité",
    shortTitle: 'Carte nationale d’identité',
    description:
      "Pré-demande de première délivrance d'une carte nationale d'identité biométrique auprès du service territorial compétent.",
    eligibilitySummary: [
      'Être de nationalité nigérienne.',
      "Disposer de pièces d'état civil concordantes.",
      'Conditions d’âge et modalités exactes à confirmer auprès du service compétent.',
    ],
    criteriaFields: [
      { key: 'nomPere', label: 'Nom et prénoms du père', type: 'text', required: true, maxLength: 100 },
      { key: 'nomMere', label: 'Nom et prénoms de la mère', type: 'text', required: true, maxLength: 100 },
      { key: 'profession', label: 'Profession', type: 'text', required: true, maxLength: 80 },
      {
        key: 'centreSouhaite',
        label: 'Région / centre de dépôt souhaité',
        type: 'select',
        required: true,
        options: NIGER_REGIONS.filter((r) => r !== 'Diaspora / Ambassade').map((r) => ({ value: r, label: r })),
      },
      { key: 'tailleCm', label: 'Taille approximative (cm)', type: 'number', required: false, placeholder: 'Ex. 172' },
    ],
    requiredDocs: [
      { id: 'cni-d1', label: "Extrait d'acte de naissance", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cni-d2', label: 'Certificat de nationalité', required: false, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cni-d3', label: 'Justificatif de résidence', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Centre territorial d’identification retenu (à confirmer)',
  }),
  makeProc({
    id: 'app-cni-duplicata',
    code: 'DEM-ID-CNI-DUP',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'duplicata',
    iconKey: 'Copy',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Direction de l'Identification / Commissariat compétent",
    title: "Duplicata de carte nationale d'identité",
    shortTitle: 'Duplicata CNI',
    description:
      "Demande de réémission d'une carte nationale d'identité suite à perte, vol ou détérioration.",
    eligibilitySummary: [
      'Avoir déjà été titulaire d’une CNI.',
      'Fournir le motif de renouvellement ou de perte.',
    ],
    criteriaFields: [
      {
        key: 'motifDuplicata',
        label: 'Motif de la demande',
        type: 'select',
        required: true,
        options: [
          { value: 'perte', label: 'Perte' },
          { value: 'vol', label: 'Vol' },
          { value: 'deterioration', label: 'Détérioration / usure' },
          { value: 'modification', label: 'Correction d’information' },
        ],
      },
      { key: 'ancienNumero', label: 'Numéro de l’ancienne CNI (si connu)', type: 'text', required: false, maxLength: 60 },
      { key: 'refDeclarationPerte', label: 'Référence déclaration de perte/vol', type: 'text', required: false, maxLength: 80 },
      { key: 'circonstances', label: 'Précisions sur les circonstances', type: 'textarea', required: false, maxLength: 400 },
    ],
    requiredDocs: [
      { id: 'cnid-d1', label: 'Déclaration de perte ou de vol (si applicable)', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cnid-d2', label: "Extrait d'acte de naissance ou copie de l'ancienne CNI", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Centre d’identification compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-acte-naissance-duplicata',
    code: 'DEM-EC-NAIS-DUP',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'duplicata',
    iconKey: 'FilePlus2',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Centre d'état civil de déclaration initiale",
    title: "Duplicata d'acte de naissance",
    shortTitle: 'Duplicata acte naissance',
    description:
      "Demande d'un nouveau duplicata ou d'une expédition conforme à partir des registres d'état civil.",
    eligibilitySummary: [
      "L'acte initial doit être inscrit dans un registre d'état civil.",
      'Renseigner autant que possible le numéro d’acte et l’année.',
    ],
    criteriaFields: [
      { key: 'centreEtatCivil', label: "Centre d'état civil / commune d'enregistrement", type: 'text', required: true, maxLength: 100 },
      { key: 'numeroActe', label: "Numéro de l'acte initial (si connu)", type: 'text', required: false, maxLength: 50 },
      { key: 'anneeActe', label: "Année d'enregistrement", type: 'number', required: true, placeholder: 'Ex. 1995' },
      { key: 'nombreExemplaires', label: "Nombre d'exemplaires souhaité", type: 'number', required: true, placeholder: '1' },
      { key: 'nomPere', label: 'Nom et prénoms du père', type: 'text', required: true, maxLength: 100 },
      { key: 'nomMere', label: 'Nom et prénoms de la mère', type: 'text', required: true, maxLength: 100 },
    ],
    requiredDocs: [
      { id: 'and-d1', label: "Copie de l'ancien acte ou référence du registre", required: false, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'and-d2', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: "Centre d'état civil compétent (à confirmer)",
  }),
  makeProc({
    id: 'app-acte-mariage',
    code: 'DEM-EC-MAR',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    iconKey: 'Users',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Service municipal d'état civil",
    title: 'Acte de mariage',
    shortTitle: 'Acte de mariage',
    description:
      "Demande d'extrait ou de copie intégrale d'acte de mariage enregistré auprès d'un officier d'état civil.",
    eligibilitySummary: [
      "Être l'un des conjoints ou un ayant droit habilité.",
      'Mariage enregistré au registre civil compétent.',
    ],
    criteriaFields: [
      { key: 'nomConjoint', label: 'Nom et prénoms du conjoint', type: 'text', required: true, maxLength: 120 },
      { key: 'dateMariage', label: 'Date du mariage', type: 'date', required: true },
      { key: 'lieuMariage', label: 'Commune / centre de célébration', type: 'text', required: true, maxLength: 100 },
      { key: 'numeroActeMariage', label: "Numéro de l'acte (si connu)", type: 'text', required: false, maxLength: 60 },
      {
        key: 'formatActe',
        label: 'Format souhaité',
        type: 'select',
        required: true,
        options: [
          { value: 'extrait', label: 'Extrait d’acte' },
          { value: 'copie_integrale', label: 'Copie intégrale' },
        ],
      },
    ],
    requiredDocs: [
      { id: 'mar-d1', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'mar-d2', label: 'Référence du livret de famille ou acte initial', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: "Mairie / centre d'état civil de célébration (à confirmer)",
  }),
  makeProc({
    id: 'app-acte-deces',
    code: 'DEM-EC-DEC',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    iconKey: 'FileMinus2',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: "Service municipal d'état civil",
    title: 'Acte de décès',
    shortTitle: 'Acte de décès',
    description:
      "Demande de délivrance d'extrait ou de copie d'acte de décès à des fins successorales ou administratives.",
    eligibilitySummary: [
      'Être un membre de la famille, un représentant légal ou une personne justifiant d’un intérêt légitime.',
    ],
    criteriaFields: [
      { key: 'nomDefunt', label: 'Nom et prénoms du défunt', type: 'text', required: true, maxLength: 120 },
      { key: 'dateDeces', label: 'Date du décès', type: 'date', required: true },
      { key: 'lieuDeces', label: 'Lieu / commune du décès', type: 'text', required: true, maxLength: 100 },
      { key: 'lienParente', label: 'Lien de parenté avec le défunt', type: 'text', required: true, maxLength: 60 },
      { key: 'numeroRegistre', label: 'Numéro d’acte (si connu)', type: 'text', required: false, maxLength: 60 },
    ],
    requiredDocs: [
      { id: 'dec-d1', label: "Pièce d'identité du déclarant / demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'dec-d2', label: 'Certificat médical de décès (en cas d’enregistrement)', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: "Centre d'état civil du lieu de décès (à confirmer)",
  }),
  makeProc({
    id: 'app-certificat-residence',
    code: 'DEM-ID-RES',
    categoryId: 'cat-etat-civil',
    domainKey: 'identite_etat_civil',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'Home',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: 'Mairie / Arrondissement communal / Autorité de quartier',
    title: 'Certificat de résidence',
    shortTitle: 'Certificat de résidence',
    description:
      "Attestation administrative certifiant le domicile effectif d'un résident dans une commune du Niger.",
    eligibilitySummary: [
      'Résider effectivement à l’adresse déclarée.',
      'Pièces justificatives exactes selon l’arrondissement communal (à confirmer).',
    ],
    criteriaFields: [
      { key: 'quartier', label: 'Quartier / secteur', type: 'text', required: true, maxLength: 100 },
      { key: 'arrondissement', label: 'Arrondissement / commune', type: 'text', required: true, maxLength: 100 },
      { key: 'dureeResidence', label: 'Résident à cette adresse depuis', type: 'date', required: false },
      { key: 'nomChefQuartier', label: 'Nom du chef de quartier ou logeur', type: 'text', required: false, maxLength: 100 },
      { key: 'motifDemande', label: 'Objet de la demande', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'res-d1', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'res-d2', label: 'Justificatif de domicile (facture eau/électricité ou bail)', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Mairie d’arrondissement / commissariat compétent (à confirmer)',
  }),

  // B. JUSTICE ET ADMINISTRATION TERRITORIALE (4 new — existing: 11,12)
  makeProc({
    id: 'app-legalisation-documents',
    code: 'DEM-JUS-LEG',
    categoryId: 'cat-justice',
    domainKey: 'justice_territoire',
    procedureKind: 'autorisation',
    iconKey: 'Stamp',
    ministryId: 'min-jus',
    ministryName: 'Ministère de la Justice et des Droits Humains',
    competentService: 'Service de légalisation / Administration compétente',
    title: 'Légalisation de documents',
    shortTitle: 'Légalisation de documents',
    description:
      "Authentification de la signature figurant sur un document administratif ou privé pour usage officiel.",
    eligibilitySummary: [
      "Disposer de l'original du document à légaliser.",
      "La nature de l'acte détermine l'autorité compétente (à confirmer).",
    ],
    criteriaFields: [
      { key: 'typeDocument', label: 'Nature du document à légaliser', type: 'text', required: true, maxLength: 120 },
      { key: 'autoriteEmettrice', label: 'Autorité ayant émis le document', type: 'text', required: true, maxLength: 120 },
      { key: 'nombrePages', label: 'Nombre de pages / pièces', type: 'number', required: true, placeholder: '1' },
      {
        key: 'destinationUsage',
        label: 'Usage prévu',
        type: 'select',
        required: true,
        options: [
          { value: 'national', label: 'Usage administratif au Niger' },
          { value: 'etranger', label: 'Usage à l’étranger (coordination MAEC/NE possible)' },
        ],
      },
    ],
    requiredDocs: [
      { id: 'leg-d1', label: 'Scan lisible du document original à légaliser', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'leg-d2', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Guichet de légalisation compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-certification-conforme',
    code: 'DEM-JUS-CERT',
    categoryId: 'cat-justice',
    domainKey: 'justice_territoire',
    procedureKind: 'autorisation',
    iconKey: 'FileCheck2',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: 'Mairie / Préfecture / Service habilité',
    title: 'Certification conforme de documents',
    shortTitle: 'Certification conforme',
    description:
      "Validation de la conformité d'une copie avec le document original présenté au guichet compétent.",
    eligibilitySummary: [
      "Présentation physique de l'original généralement requise pour apposition du cachet.",
    ],
    criteriaFields: [
      { key: 'naturePiece', label: 'Intitulé du document à certifier', type: 'text', required: true, maxLength: 120 },
      { key: 'nbCopies', label: 'Nombre de copies à certifier', type: 'number', required: true, placeholder: '2' },
      { key: 'usageAdministratif', label: 'Organisme destinataire', type: 'text', required: false, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'cc-d1', label: "Copie numérique de l'original", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cc-d2', label: 'Copie à certifier', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Mairie ou service territorial compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-autorisation-voyage-mineur',
    code: 'DEM-TER-AVM',
    categoryId: 'cat-justice',
    domainKey: 'justice_territoire',
    procedureKind: 'autorisation',
    iconKey: 'UsersRound',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: 'Services de police / autorité territoriale compétente (à confirmer)',
    title: 'Autorisation de voyage pour mineur, lorsque requise',
    shortTitle: 'Autorisation voyage mineur',
    description:
      "Pré-demande d'autorisation de sortie du territoire pour un mineur voyageant sans l'un ou les deux parents.",
    eligibilitySummary: [
      'Demande formulée par le titulaire de l’autorité parentale ou le tuteur légal.',
      'Exigences exactes selon destination à confirmer auprès de la police / autorité compétente.',
    ],
    criteriaFields: [
      { key: 'nomMineur', label: 'Nom et prénoms du mineur', type: 'text', required: true, maxLength: 120 },
      { key: 'dateNaissanceMineur', label: 'Date de naissance du mineur', type: 'date', required: true },
      { key: 'paysDestination', label: 'Pays de destination', type: 'text', required: true, maxLength: 80 },
      { key: 'dateDepart', label: 'Date prévue de départ', type: 'date', required: true },
      { key: 'dateRetour', label: 'Date prévue de retour', type: 'date', required: false },
      { key: 'accompagnateur', label: 'Nom et qualité de l’accompagnateur', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'avm-d1', label: "Acte de naissance du mineur", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'avm-d2', label: "Pièce d'identité du parent / tuteur autorisant", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'avm-d3', label: 'Copie du passeport du mineur', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Service territorial ou police compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-declaration-perte',
    code: 'DEM-TER-PERTE',
    categoryId: 'cat-justice',
    domainKey: 'justice_territoire',
    procedureKind: 'declaration',
    iconKey: 'FileWarning',
    ministryId: 'min-int',
    ministryName: "Ministère de l'Intérieur et de la Sécurité Publique",
    competentService: 'Commissariat de Police / Brigade de Gendarmerie compétente',
    title: 'Déclaration administrative de perte de documents',
    shortTitle: 'Déclaration de perte',
    description:
      "Enregistrement d'une pré-déclaration de perte de pièce d'identité, diplôme, titre ou document officiel.",
    eligibilitySummary: [
      'Déclaration effectuée par le titulaire du document perdu ou son représentant légal.',
    ],
    criteriaFields: [
      {
        key: 'typePiecePerdue',
        label: 'Type de document perdu',
        type: 'select',
        required: true,
        options: [
          { value: 'cni', label: "Carte nationale d'identité" },
          { value: 'passeport', label: 'Passeport' },
          { value: 'permis', label: 'Permis de conduire' },
          { value: 'diplome', label: 'Diplôme / attestation' },
          { value: 'autre', label: 'Autre document officiel' },
        ],
      },
      { key: 'referencePiece', label: 'Numéro / référence du document (si connu)', type: 'text', required: false, maxLength: 80 },
      { key: 'datePerte', label: 'Date présumée de la perte', type: 'date', required: true },
      { key: 'lieuPerte', label: 'Lieu / ville de la perte', type: 'text', required: true, maxLength: 100 },
      { key: 'circonstances', label: 'Description des circonstances', type: 'textarea', required: true, maxLength: 500 },
    ],
    requiredDocs: [
      { id: 'dp-d1', label: "Autre pièce d'identité justificative", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'dp-d2', label: 'Copie du document perdu (si disponible)', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Commissariat de police / brigade retenue (à confirmer)',
  }),

  // C. FISCALITÉ ET FINANCES PUBLIQUES (5 new)
  makeProc({
    id: 'app-demande-nif',
    code: 'DEM-FIN-NIF',
    categoryId: 'cat-fiscalite',
    domainKey: 'fiscalite_finances',
    procedureKind: 'inscription',
    popular: true,
    iconKey: 'Hash',
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'Direction Générale des Impôts (DGI)',
    title: 'Demande de NIF',
    shortTitle: 'Demande de NIF',
    description:
      "Immatriculation fiscale auprès de la Direction Générale des Impôts pour l'obtention du Numéro d'Identification Fiscale.",
    eligibilitySummary: [
      'Personne physique exerçant une activité imposable ou personne morale constituée.',
      'Pièces exactes à confirmer auprès de la DGI selon le régime fiscal.',
    ],
    criteriaFields: [
      {
        key: 'typeContribuable',
        label: 'Catégorie de contribuable',
        type: 'select',
        required: true,
        options: [
          { value: 'personne_physique', label: 'Personne physique' },
          { value: 'entreprise_individuelle', label: 'Entreprise individuelle' },
          { value: 'societe', label: 'Société / personne morale' },
          { value: 'association', label: 'Association / ONG' },
        ],
      },
      { key: 'raisonSociale', label: 'Dénomination sociale ou nom commercial', type: 'text', required: false, maxLength: 140 },
      { key: 'activitePrincipale', label: 'Activité principale exercée', type: 'text', required: true, maxLength: 140 },
      { key: 'referenceRccm', label: 'Référence RCCM (si société / commerçant)', type: 'text', required: false, maxLength: 80 },
      { key: 'centreImpots', label: 'Centre des impôts / région', type: 'text', required: true, maxLength: 100 },
    ],
    requiredDocs: [
      { id: 'nif-d1', label: "Pièce d'identité du demandeur / gérant", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'nif-d2', label: 'Statuts ou RCCM (si personne morale)', required: false, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'nif-d3', label: 'Plan de localisation / bail commercial', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Centre des Impôts compétent — DGI (à confirmer)',
  }),
  makeProc({
    id: 'app-regularite-fiscale',
    code: 'DEM-FIN-ARF',
    categoryId: 'cat-fiscalite',
    domainKey: 'fiscalite_finances',
    procedureKind: 'delivrance',
    iconKey: 'BadgeCheck',
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'Direction Générale des Impôts (DGI)',
    title: 'Attestation de régularité fiscale',
    shortTitle: 'Régularité fiscale',
    description:
      "Demande d'attestation confirmant que le contribuable est à jour de ses obligations déclaratives et fiscales.",
    eligibilitySummary: [
      'Disposer d’un NIF actif.',
      'Être à jour des déclarations et paiements fiscaux exigibles.',
    ],
    criteriaFields: [
      { key: 'nif', label: 'Numéro d’Identification Fiscale (NIF)', type: 'text', required: true, maxLength: 40 },
      { key: 'raisonSociale', label: 'Nom ou raison sociale', type: 'text', required: true, maxLength: 140 },
      { key: 'objetAttestation', label: 'Objet (marché public, banque, etc.)', type: 'text', required: true, maxLength: 140 },
      { key: 'exerciceFiscal', label: 'Dernier exercice déclaré', type: 'number', required: true, placeholder: '2025' },
    ],
    requiredDocs: [
      { id: 'arf-d1', label: 'Attestation / carte NIF', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'arf-d2', label: 'Dernières quittances fiscales', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Direction Générale des Impôts / Centre fiscal (à confirmer)',
  }),
  makeProc({
    id: 'app-quitus-fiscal',
    code: 'DEM-FIN-QUITUS',
    categoryId: 'cat-fiscalite',
    domainKey: 'fiscalite_finances',
    procedureKind: 'delivrance',
    iconKey: 'Receipt',
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'Direction Générale des Impôts (DGI)',
    title: 'Quitus fiscal',
    shortTitle: 'Quitus fiscal',
    description:
      "Demande de quitus fiscal certifiant le règlement intégral des impôts exigibles pour une démarche ou cession.",
    eligibilitySummary: [
      'Être inscrit au fichier fiscal de la DGI.',
      'Conditions exactes à confirmer auprès du service fiscal.',
    ],
    criteriaFields: [
      { key: 'nif', label: 'Numéro d’Identification Fiscale (NIF)', type: 'text', required: true, maxLength: 40 },
      { key: 'periodeCouverte', label: 'Période fiscale concernée', type: 'text', required: true, maxLength: 80 },
      { key: 'motifQuitus', label: 'Motif de la demande de quitus', type: 'textarea', required: true, maxLength: 300 },
    ],
    requiredDocs: [
      { id: 'qf-d1', label: 'Carte NIF', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'qf-d2', label: 'Justificatifs de paiement récents', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Direction Générale des Impôts (à confirmer)',
  }),
  makeProc({
    id: 'app-paiement-impots',
    code: 'DEM-FIN-PAY',
    categoryId: 'cat-fiscalite',
    domainKey: 'fiscalite_finances',
    procedureKind: 'paiement',
    iconKey: 'Wallet',
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'DGI / Trésor Public (paiement réel via prestataire agréé uniquement)',
    title: 'Paiement des impôts et taxes',
    shortTitle: 'Paiement impôts & taxes',
    description:
      "Préparation d'un avis de règlement fiscal. Aucun encaissement réel n'est simulé sur cette plateforme sans confirmation d'un prestataire agréé.",
    eligibilitySummary: [
      'Disposer d’un avis d’imposition ou d’une déclaration validée.',
      'Tout paiement réel s’effectue exclusivement via le circuit officiel du Trésor / prestataire agréé.',
    ],
    criteriaFields: [
      { key: 'nif', label: 'Numéro d’Identification Fiscale (NIF)', type: 'text', required: true, maxLength: 40 },
      {
        key: 'typeImpot',
        label: 'Nature de l’impôt ou taxe',
        type: 'select',
        required: true,
        options: [
          { value: 'impot_synthetique', label: 'Impôt synthétique' },
          { value: 'tva', label: 'TVA' },
          { value: 'is_irpp', label: 'Impôt sur les sociétés / revenus' },
          { value: 'taxe_fonciere', label: 'Taxe foncière / immobilière' },
          { value: 'autre', label: 'Autre taxe officielle' },
        ],
      },
      { key: 'refAvis', label: "Référence de l'avis d'imposition", type: 'text', required: true, maxLength: 80 },
      { key: 'periode', label: 'Période / exercice', type: 'text', required: true, maxLength: 50 },
    ],
    requiredDocs: [
      { id: 'pi-d1', label: "Avis d'imposition ou déclaration fiscale", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Guichet officiel du Trésor / DGI (à confirmer)',
  }),
  makeProc({
    id: 'app-reclamation-fiscale',
    code: 'DEM-FIN-REC',
    categoryId: 'cat-fiscalite',
    domainKey: 'fiscalite_finances',
    procedureKind: 'reclamation',
    iconKey: 'AlertCircle',
    ministryId: 'min-fin',
    ministryName: "Ministère de l'Économie et des Finances",
    competentService: 'Direction du Contentieux Fiscal / DGI',
    title: 'Réclamation fiscale',
    shortTitle: 'Réclamation fiscale',
    description:
      "Dépôt d'une réclamation écrite contestant une imposition, un redressement ou une erreur de calcul fiscal.",
    eligibilitySummary: [
      'Identifier l’avis d’imposition contesté et joindre les justificatifs.',
    ],
    criteriaFields: [
      { key: 'nif', label: 'Numéro d’Identification Fiscale (NIF)', type: 'text', required: true, maxLength: 40 },
      { key: 'refAvisConteste', label: "Référence de l'avis contesté", type: 'text', required: true, maxLength: 80 },
      { key: 'objetContestation', label: 'Objet de la réclamation', type: 'text', required: true, maxLength: 140 },
      { key: 'exposeMotifs', label: 'Exposé détaillé des motifs', type: 'textarea', required: true, maxLength: 800 },
    ],
    requiredDocs: [
      { id: 'rf-d1', label: "Copie de l'avis contesté", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'rf-d2', label: 'Pièces justificatives à l’appui', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Centre fiscal / Direction du contentieux DGI (à confirmer)',
  }),

  // D. ÉDUCATION ET ENSEIGNEMENT SUPÉRIEUR (6 new — existing: 22 BAC)
  makeProc({
    id: 'app-releve-notes',
    code: 'DEM-EDU-REL',
    categoryId: 'cat-education',
    domainKey: 'education_superieur',
    procedureKind: 'delivrance',
    iconKey: 'FileSpreadsheet',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: 'OBEECS / Établissement ou Université compétente',
    title: 'Relevé de notes officiel',
    shortTitle: 'Relevé de notes',
    description:
      "Demande d'un relevé de notes officiel certifié (examens nationaux, Baccalauréat ou cursus supérieur).",
    eligibilitySummary: [
      'Être le candidat ou l’étudiant concerné (ou mandataire habilité).',
    ],
    criteriaFields: [
      {
        key: 'niveauExamen',
        label: 'Examen ou cycle concerné',
        type: 'select',
        required: true,
        options: [
          { value: 'bac', label: 'Baccalauréat (OBEECS)' },
          { value: 'bepc', label: 'BEPC' },
          { value: 'universitaire', label: 'Enseignement supérieur / Université' },
          { value: 'technique', label: 'Enseignement technique / professionnel' },
        ],
      },
      { key: 'etablissement', label: 'Établissement / faculté / centre d’examen', type: 'text', required: true, maxLength: 140 },
      { key: 'sessionAnnee', label: 'Année / session', type: 'text', required: true, maxLength: 40 },
      { key: 'matricule', label: 'Numéro de table ou matricule', type: 'text', required: false, maxLength: 60 },
      { key: 'serieOuFiliere', label: 'Série ou filière', type: 'text', required: true, maxLength: 80 },
    ],
    requiredDocs: [
      { id: 'rn-d1', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'rn-d2', label: 'Ancienne attestation ou carte étudiant', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'OBEECS ou scolarité compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-duplicata-diplome',
    code: 'DEM-EDU-DUP',
    categoryId: 'cat-education',
    domainKey: 'education_superieur',
    procedureKind: 'duplicata',
    iconKey: 'Award',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: 'OBEECS / Direction des examens compétente',
    title: 'Duplicata de diplôme',
    shortTitle: 'Duplicata de diplôme',
    description:
      "Demande de réémission d'attestation ou de duplicata de diplôme suite à perte ou détérioration.",
    eligibilitySummary: [
      "Selon le texte applicable, certains diplômes originaux ne font pas l'objet de duplicata — vérifier auprès de l'OBEECS ou de l'université.",
    ],
    criteriaFields: [
      { key: 'intituleDiplome', label: 'Intitulé exact du diplôme', type: 'text', required: true, maxLength: 140 },
      { key: 'anneeObtention', label: "Année d'obtention", type: 'number', required: true, placeholder: '2018' },
      { key: 'etablissementDelivrant', label: 'Institution / office délivrant', type: 'text', required: true, maxLength: 140 },
      {
        key: 'motif',
        label: 'Motif de la demande',
        type: 'select',
        required: true,
        options: [
          { value: 'perte', label: 'Perte' },
          { value: 'vol', label: 'Vol' },
          { value: 'deterioration', label: 'Détérioration' },
        ],
      },
      { key: 'refDeclarationPerte', label: 'Référence déclaration de perte', type: 'text', required: false, maxLength: 80 },
    ],
    requiredDocs: [
      { id: 'dd-d1', label: 'Déclaration de perte ou de vol', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'dd-d2', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'dd-d3', label: 'Copie de l’ancien diplôme ou attestation (si disponible)', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Service des examens / OBEECS (à confirmer)',
  }),
  makeProc({
    id: 'app-equivalence-diplome',
    code: 'DEM-EDU-EQV',
    categoryId: 'cat-education',
    domainKey: 'education_superieur',
    procedureKind: 'autorisation',
    iconKey: 'BookOpenCheck',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: "Service des équivalences — OBEECS / MESRIT",
    title: 'Équivalence de diplôme',
    shortTitle: 'Équivalence de diplôme',
    description:
      "Demande de reconnaissance officielle d'équivalence pour un diplôme obtenu à l'étranger ou dans un établissement spécifique.",
    eligibilitySummary: [
      'Diplôme délivré par un établissement reconnu.',
      'Pièces traduites si le diplôme n’est pas rédigé en français (à confirmer).',
    ],
    criteriaFields: [
      { key: 'diplomeEtranger', label: 'Intitulé du diplôme obtenu', type: 'text', required: true, maxLength: 160 },
      { key: 'paysObtention', label: 'Pays d’obtention', type: 'text', required: true, maxLength: 80 },
      { key: 'universite', label: 'Établissement / université', type: 'text', required: true, maxLength: 160 },
      { key: 'anneeObtention', label: "Année d'obtention", type: 'number', required: true, placeholder: '2022' },
      { key: 'specialite', label: 'Domaine / spécialité', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'eq-d1', label: 'Copie du diplôme et traduction officielle si nécessaire', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'eq-d2', label: 'Relevés de notes du cursus', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'eq-d3', label: "Copie du Baccalauréat ou diplôme antérieur", required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'OBEECS / MESRIT (à confirmer)',
  }),
  makeProc({
    id: 'app-attestation-scolarite',
    code: 'DEM-EDU-SCO',
    categoryId: 'cat-education',
    domainKey: 'education_superieur',
    procedureKind: 'delivrance',
    iconKey: 'School',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: "Établissement scolaire / Inspection / Scolarité universitaire",
    title: 'Attestation de scolarité',
    shortTitle: 'Attestation de scolarité',
    description:
      "Demande de certificat attestant l'inscription et la fréquentation effective d'un élève ou étudiant.",
    eligibilitySummary: ['Être inscrit régulièrement pour l’année académique concernée.'],
    criteriaFields: [
      { key: 'etablissement', label: 'Établissement / université', type: 'text', required: true, maxLength: 140 },
      { key: 'classeOuNiveau', label: 'Classe / niveau d’études', type: 'text', required: true, maxLength: 80 },
      { key: 'anneeAcademique', label: 'Année académique', type: 'text', required: true, placeholder: '2026-2027', maxLength: 20 },
      { key: 'matriculeEleve', label: 'Matricule (si disponible)', type: 'text', required: false, maxLength: 60 },
    ],
    requiredDocs: [
      { id: 'sco-d1', label: 'Reçu d’inscription ou carte scolaire / étudiant', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Administration de l’établissement concerné (à confirmer)',
  }),
  makeProc({
    id: 'app-bourse-universitaire',
    code: 'DEM-EDU-BRS',
    categoryId: 'cat-education',
    domainKey: 'education_superieur',
    procedureKind: 'inscription',
    iconKey: 'Landmark',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: 'ANAB / Commission des bourses (à confirmer)',
    title: "Demande de bourse ou d'aide universitaire",
    shortTitle: 'Bourse universitaire',
    description:
      "Constitution de dossier de demande de bourse nationale, aide sociale étudiante ou bourse de coopération.",
    eligibilitySummary: [
      'Critères académiques, d’âge et sociaux définis par les appels officiels (à confirmer).',
    ],
    criteriaFields: [
      {
        key: 'typeBourse',
        label: 'Type d’aide sollicitée',
        type: 'select',
        required: true,
        options: [
          { value: 'nationale', label: 'Bourse nationale d’études' },
          { value: 'aide_sociale', label: 'Aide universitaire / secours' },
          { value: 'etranger', label: 'Bourse de coopération à l’étranger' },
        ],
      },
      { key: 'universiteAccueil', label: 'Université / établissement d’accueil', type: 'text', required: true, maxLength: 140 },
      { key: 'filiere', label: 'Filière / discipline', type: 'text', required: true, maxLength: 100 },
      { key: 'niveauSollicite', label: 'Niveau d’études (L1, L2, Master, Doctorat)', type: 'text', required: true, maxLength: 60 },
      { key: 'moyenneGenerale', label: 'Dernière moyenne générale obtenue', type: 'text', required: false, maxLength: 20 },
    ],
    requiredDocs: [
      { id: 'brs-d1', label: 'Attestation du Baccalauréat ou dernier diplôme', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'brs-d2', label: 'Relevés de notes récents', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'brs-d3', label: 'Attestation d’inscription ou pré-inscription', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Agence compétente / Commission des bourses (à confirmer)',
  }),
  makeProc({
    id: 'app-concours-publics-edu',
    code: 'DEM-EDU-CONC',
    categoryId: 'cat-concours',
    domainKey: 'education_superieur',
    procedureKind: 'inscription',
    iconKey: 'ClipboardList',
    ministryId: 'min-edu',
    ministryName: "Ministère de l'Éducation Nationale",
    competentService: 'Direction des examens et concours / Écoles publiques',
    title: 'Inscription aux concours publics',
    shortTitle: 'Concours publics (Éducation)',
    description:
      "Dépôt de candidature aux concours d'entrée des écoles publiques, instituts de formation et examens nationaux.",
    eligibilitySummary: [
      'Respecter l’avis officiel d’ouverture du concours concerné.',
    ],
    criteriaFields: [
      { key: 'intituleConcours', label: 'Intitulé du concours visé', type: 'text', required: true, maxLength: 160 },
      { key: 'refArrete', label: "Référence de l'arrêté / communiqué (si connu)", type: 'text', required: false, maxLength: 80 },
      { key: 'centreExamen', label: 'Centre d’examen souhaité', type: 'select', required: true, options: NIGER_REGIONS.filter((r) => r !== 'Diaspora / Ambassade').map((r) => ({ value: r, label: r })) },
      { key: 'dernierDiplome', label: 'Diplôme requis présenté', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'cpe-d1', label: 'Copie du diplôme requis', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cpe-d2', label: "Extrait d'acte de naissance", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cpe-d3', label: 'Certificat de nationalité', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Direction des examens et concours (à confirmer)',
  }),

  // E. COMMERCE ET ENTREPRENEURIAT (6 new — existing: 29 Création entreprise)
  makeProc({
    id: 'app-modification-entreprise',
    code: 'DEM-COM-MOD',
    categoryId: 'cat-entreprises',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'declaration',
    iconKey: 'FileEdit',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: "Maison de l'Entreprise / Greffe RCCM",
    title: "Modification des informations d'une entreprise",
    shortTitle: 'Modification entreprise',
    description:
      "Déclaration de changement de gérant, siège social, dénomination, objet social ou capital d'une entreprise enregistrée.",
    eligibilitySummary: ['Entreprise régulièrement immatriculée au RCCM.'],
    criteriaFields: [
      { key: 'numeroRccm', label: 'Numéro RCCM actuel', type: 'text', required: true, maxLength: 80 },
      { key: 'nif', label: 'Numéro NIF', type: 'text', required: false, maxLength: 40 },
      {
        key: 'typeModification',
        label: 'Nature de la modification',
        type: 'select',
        required: true,
        options: [
          { value: 'siege', label: 'Transfert de siège social' },
          { value: 'dirigeant', label: 'Changement de gérant / dirigeant' },
          { value: 'objet', label: 'Extension ou modification d’objet social' },
          { value: 'capital', label: 'Modification du capital social' },
          { value: 'denomination', label: 'Changement de dénomination' },
        ],
      },
      { key: 'detailsModification', label: 'Détail des nouvelles informations', type: 'textarea', required: true, maxLength: 500 },
    ],
    requiredDocs: [
      { id: 'me-d1', label: 'Procès-verbal d’assemblée ou décision modificative', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'me-d2', label: 'Ancien certificat RCCM', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: "Maison de l'Entreprise / Greffe compétent (à confirmer)",
  }),
  makeProc({
    id: 'app-certificat-rccm',
    code: 'DEM-COM-RCCM',
    categoryId: 'cat-entreprises',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'delivrance',
    iconKey: 'Building2',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: "Greffe du Tribunal de Commerce / Maison de l'Entreprise",
    title: "Certificat d'immatriculation RCCM",
    shortTitle: 'Certificat RCCM',
    description:
      "Demande de copie ou d'extrait officiel du Registre du Commerce et du Crédit Mobilier.",
    eligibilitySummary: ['Entreprise déjà immatriculée au RCCM.'],
    criteriaFields: [
      { key: 'denomination', label: 'Dénomination sociale', type: 'text', required: true, maxLength: 140 },
      { key: 'numeroRccm', label: 'Numéro RCCM', type: 'text', required: true, maxLength: 80 },
      { key: 'usage', label: 'Organisme destinataire / motif', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'rccm-d1', label: "Pièce d'identité du représentant légal", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'rccm-d2', label: 'Copie de l’ancien RCCM (si disponible)', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: "Maison de l'Entreprise / Greffe (à confirmer)",
  }),
  makeProc({
    id: 'app-carte-commercant',
    code: 'DEM-COM-CARTE',
    categoryId: 'cat-commerce',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'delivrance',
    iconKey: 'IdCard',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: 'Chambre de Commerce / Direction du Commerce',
    title: 'Carte professionnelle de commerçant',
    shortTitle: 'Carte de commerçant',
    description:
      "Demande de délivrance ou renouvellement de la carte professionnelle d'exercice commercial.",
    eligibilitySummary: [
      'Être inscrit au RCCM et au fichier fiscal (modalités exactes à confirmer).',
    ],
    criteriaFields: [
      { key: 'numeroRccm', label: 'Numéro RCCM', type: 'text', required: true, maxLength: 80 },
      { key: 'nif', label: 'Numéro NIF', type: 'text', required: true, maxLength: 40 },
      { key: 'secteurCommerce', label: 'Secteur d’activité commerciale', type: 'text', required: true, maxLength: 120 },
      { key: 'localite', label: 'Ville / marché d’implantation', type: 'text', required: true, maxLength: 100 },
    ],
    requiredDocs: [
      { id: 'cc2-d1', label: 'Extrait RCCM', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cc2-d2', label: 'Attestation NIF', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cc2-d3', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Direction compétente du Commerce (à confirmer)',
  }),
  makeProc({
    id: 'app-autorisation-commerce',
    code: 'DEM-COM-AUT',
    categoryId: 'cat-commerce',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'autorisation',
    iconKey: 'Store',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: 'Direction Générale du Commerce',
    title: "Autorisation d'exercer une activité commerciale",
    shortTitle: 'Autorisation commerciale',
    description:
      "Autorisation administrative préalable pour certaines activités commerciales réglementées.",
    eligibilitySummary: [
      'Exigences sectorielles et conditions de moralité à confirmer selon la branche.',
    ],
    criteriaFields: [
      { key: 'activite', label: 'Activité commerciale envisagée', type: 'text', required: true, maxLength: 160 },
      { key: 'formeJuridique', label: 'Forme juridique', type: 'text', required: true, maxLength: 80 },
      { key: 'localisation', label: 'Lieu d’exploitation prévu', type: 'text', required: true, maxLength: 120 },
      { key: 'presentationProjet', label: 'Présentation synthétique de l’activité', type: 'textarea', required: true, maxLength: 500 },
    ],
    requiredDocs: [
      { id: 'ac-d1', label: 'Dossier administratif de l’entreprise (RCCM / NIF)', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ac-d2', label: "Pièce d'identité du promoteur", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Direction du Commerce compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-ouverture-etablissement',
    code: 'DEM-COM-OUV',
    categoryId: 'cat-commerce',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'autorisation',
    iconKey: 'DoorOpen',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: 'Administration sectorielle compétente & Mairie',
    title: "Autorisation d'ouverture d'établissement",
    shortTitle: 'Ouverture établissement',
    description:
      "Demande d'autorisation préalable d'ouverture d'un établissement commercial, artisanal, hôtelier ou de services.",
    eligibilitySummary: [
      'Conformité du local aux normes d’hygiène, de sécurité et d’urbanisme (à confirmer).',
    ],
    criteriaFields: [
      { key: 'nomEtablissement', label: 'Nom commercial de l’établissement', type: 'text', required: true, maxLength: 140 },
      { key: 'typeEtablissement', label: 'Type d’établissement', type: 'text', required: true, maxLength: 100 },
      { key: 'adresseLocal', label: 'Adresse complète du local', type: 'text', required: true, maxLength: 160 },
      { key: 'surfaceM2', label: 'Surface approximative (m²)', type: 'number', required: false, placeholder: '120' },
      { key: 'capaciteAccueil', label: 'Capacité d’accueil estimée', type: 'number', required: false },
    ],
    requiredDocs: [
      { id: 'oe-d1', label: 'Titre de propriété ou contrat de bail', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'oe-d2', label: 'Plan de situation / aménagement', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Service sectoriel compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-agrement-entreprise',
    code: 'DEM-COM-AGR',
    categoryId: 'cat-entreprises',
    domainKey: 'commerce_entrepreneuriat',
    procedureKind: 'autorisation',
    iconKey: 'BadgeCheck',
    ministryId: 'min-com',
    ministryName: "Ministère du Commerce et de l'Industrie",
    competentService: 'Commission technique sectorielle d’agrément',
    title: "Demande d'agrément d'entreprise",
    shortTitle: 'Agrément d’entreprise',
    description:
      "Constitution de dossier d'agrément technique ou sectoriel pour une entreprise opérant dans un domaine réglementé.",
    eligibilitySummary: [
      'Entreprise légalement constituée et à jour de ses obligations (à confirmer).',
    ],
    criteriaFields: [
      { key: 'denomination', label: 'Dénomination sociale', type: 'text', required: true, maxLength: 140 },
      { key: 'numeroRccm', label: 'Numéro RCCM', type: 'text', required: true, maxLength: 80 },
      { key: 'nif', label: 'Numéro NIF', type: 'text', required: true, maxLength: 40 },
      { key: 'domaineAgrement', label: 'Domaine / catégorie d’agrément sollicité', type: 'text', required: true, maxLength: 140 },
      { key: 'experience', label: 'Références techniques ou expérience', type: 'textarea', required: false, maxLength: 500 },
    ],
    requiredDocs: [
      { id: 'agr-d1', label: 'Statuts et extrait RCCM', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'agr-d2', label: 'Attestation de régularité fiscale', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Secrétariat de la commission compétente (à confirmer)',
  }),

  // F. FONCIER, HABITAT ET URBANISME (5 new)
  makeProc({
    id: 'app-titre-foncier',
    code: 'DEM-URB-TF',
    categoryId: 'cat-urbanisme',
    domainKey: 'foncier_habitat',
    procedureKind: 'delivrance',
    popular: true,
    iconKey: 'MapPin',
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: 'Direction des Affaires Domaniales / Conservation Foncière (à confirmer)',
    title: 'Demande de titre foncier',
    shortTitle: 'Titre foncier',
    description:
      "Pré-demande d'immatriculation et de constitution d'un titre foncier définitif sur une parcelle ou un bien immobilier.",
    eligibilitySummary: [
      'Justifier d’un acte d’attribution, de vente ou de droits coutumiers constatés (à confirmer).',
    ],
    criteriaFields: [
      { key: 'regionParcelle', label: 'Région de situation du terrain', type: 'select', required: true, options: NIGER_REGIONS.filter((r) => r !== 'Diaspora / Ambassade').map((r) => ({ value: r, label: r })) },
      { key: 'localisation', label: 'Quartier / lotissement / îlot / parcelle', type: 'text', required: true, maxLength: 160 },
      { key: 'superficieM2', label: 'Superficie approximative (m²)', type: 'number', required: true, placeholder: '400' },
      { key: 'originePropriete', label: 'Origine du droit (acte de cession, attribution, etc.)', type: 'text', required: true, maxLength: 140 },
    ],
    requiredDocs: [
      { id: 'tf-d1', label: 'Acte de cession ou d’attribution', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'tf-d2', label: 'Plan de levé topographique', required: false, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'tf-d3', label: "Pièce d'identité du demandeur", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Conservation foncière compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-attestation-propriete',
    code: 'DEM-URB-APF',
    categoryId: 'cat-urbanisme',
    domainKey: 'foncier_habitat',
    procedureKind: 'delivrance',
    iconKey: 'FileBadge',
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: 'Services domaniaux / mairie compétente',
    title: 'Attestation de propriété foncière',
    shortTitle: 'Propriété foncière',
    description:
      "Demande d'attestation administrative confirmant les droits enregistrés sur une parcelle ou un immeuble.",
    eligibilitySummary: ['Être le propriétaire inscrit ou son mandataire légal.'],
    criteriaFields: [
      { key: 'referenceTitre', label: 'Numéro de titre / acte de cession', type: 'text', required: true, maxLength: 80 },
      { key: 'localisation', label: 'Localisation exacte du bien', type: 'text', required: true, maxLength: 160 },
      { key: 'usageAttestation', label: 'Usage prévu (banque, justice, administration)', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'apf-d1', label: 'Copie de l’acte de propriété / cession', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'apf-d2', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Service domanial compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-permis-construire',
    code: 'DEM-URB-PC',
    categoryId: 'cat-urbanisme',
    domainKey: 'foncier_habitat',
    procedureKind: 'autorisation',
    popular: true,
    iconKey: 'HardHat',
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: "Collectivité locale & Services de l'urbanisme compétents",
    title: 'Permis de construire',
    shortTitle: 'Permis de construire',
    description:
      "Dépôt d'un dossier de demande d'autorisation préalable pour tout projet de construction, d'extension ou de réhabilitation majeure.",
    eligibilitySummary: [
      'Disposer d’un justificatif foncier valide sur la parcelle.',
      'Dossier architectural conforme aux règles d’urbanisme locales (à confirmer).',
    ],
    criteriaFields: [
      {
        key: 'typeConstruction',
        label: 'Nature du projet',
        type: 'select',
        required: true,
        options: [
          { value: 'habitation', label: 'Maison individuelle / habitation' },
          { value: 'immeuble', label: 'Immeuble collectif / R+' },
          { value: 'commercial', label: 'Local commercial / bureaux' },
          { value: 'extension', label: 'Extension / réhabilitation' },
        ],
      },
      { key: 'adresseTerrain', label: 'Adresse / référence de la parcelle', type: 'text', required: true, maxLength: 160 },
      { key: 'surfacePlancher', label: 'Surface de plancher prévue (m²)', type: 'number', required: true, placeholder: '180' },
      { key: 'nombreNiveaux', label: 'Nombre de niveaux (R+0, R+1…)', type: 'text', required: true, maxLength: 20 },
      { key: 'architecte', label: 'Architecte / bureau d’études (si applicable)', type: 'text', required: false, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'pc-d1', label: 'Titre foncier / acte de cession / attestation de parcelle', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'pc-d2', label: 'Plans architecturaux et plan de masse', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Mairie / Direction de l’urbanisme compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-certificat-urbanisme',
    code: 'DEM-URB-CU',
    categoryId: 'cat-urbanisme',
    domainKey: 'foncier_habitat',
    procedureKind: 'delivrance',
    iconKey: 'Compass',
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: "Service municipal / régional de l'urbanisme",
    title: "Certificat d'urbanisme",
    shortTitle: "Certificat d'urbanisme",
    description:
      "Document informatif précisant les règles d'urbanisme, servitudes et faisabilité applicables à un terrain donné.",
    eligibilitySummary: ['Ouvert à tout propriétaire, acquéreur potentiel ou mandataire.'],
    criteriaFields: [
      { key: 'localisationTerrain', label: 'Quartier / îlot / parcelle', type: 'text', required: true, maxLength: 160 },
      { key: 'commune', label: 'Commune / arrondissement', type: 'text', required: true, maxLength: 100 },
      { key: 'superficie', label: 'Superficie du terrain (m²)', type: 'number', required: false },
      { key: 'projetEnvisage', label: 'Projet envisagé (optionnel)', type: 'textarea', required: false, maxLength: 300 },
    ],
    requiredDocs: [
      { id: 'cu-d1', label: 'Plan de situation ou croquis de la parcelle', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Service de l’urbanisme compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-mutation-fonciere',
    code: 'DEM-URB-MUT',
    categoryId: 'cat-urbanisme',
    domainKey: 'foncier_habitat',
    procedureKind: 'declaration',
    iconKey: 'ArrowLeftRight',
    ministryId: 'min-urb',
    ministryName: "Ministère de l'Urbanisme et de l'Habitat",
    competentService: 'Conservation Foncière & Services fiscaux compétents',
    title: 'Mutation foncière',
    shortTitle: 'Mutation foncière',
    description:
      "Transfert officiel de propriété d'un bien foncier ou immobilier suite à vente, donation ou succession.",
    eligibilitySummary: ['Acte translatif de propriété régulièrement établi.'],
    criteriaFields: [
      { key: 'numeroTitre', label: 'Numéro de titre foncier / acte', type: 'text', required: true, maxLength: 80 },
      { key: 'nomCedant', label: 'Nom du cédant / ancien propriétaire', type: 'text', required: true, maxLength: 120 },
      {
        key: 'typeMutation',
        label: 'Type de mutation',
        type: 'select',
        required: true,
        options: [
          { value: 'vente', label: 'Vente / cession à titre onéreux' },
          { value: 'donation', label: 'Donation' },
          { value: 'succession', label: 'Succession / héritage' },
        ],
      },
      { key: 'dateActe', label: "Date de l'acte de mutation", type: 'date', required: true },
    ],
    requiredDocs: [
      { id: 'mf-d1', label: 'Acte de vente, donation ou dévolution successorale', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'mf-d2', label: 'Copie du titre foncier initial', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Conservation foncière compétente (à confirmer)',
  }),

  // G. EMPLOI ET PROTECTION SOCIALE (5 new)
  makeProc({
    id: 'app-attestation-travail',
    code: 'DEM-EMP-AT',
    categoryId: 'cat-emploi',
    domainKey: 'emploi_social',
    procedureKind: 'delivrance',
    iconKey: 'Briefcase',
    ministryId: 'min-fp',
    ministryName: 'Ministère de la Fonction Publique et du Travail',
    competentService: 'Service RH / Direction de la Fonction Publique compétente',
    title: 'Attestation de travail',
    shortTitle: 'Attestation de travail',
    description:
      "Demande d'attestation officielle de présence au poste ou de services accomplis pour les agents publics ou travailleurs concernés.",
    eligibilitySummary: ['Être agent en activité ou ancien agent justifiant de son matricule.'],
    criteriaFields: [
      { key: 'matricule', label: 'Matricule de solde / numéro agent', type: 'text', required: true, maxLength: 60 },
      { key: 'ministereOuEmployeur', label: 'Administration / organisme employeur', type: 'text', required: true, maxLength: 140 },
      { key: 'corpsOuPoste', label: 'Corps, grade ou poste occupé', type: 'text', required: true, maxLength: 120 },
      { key: 'objet', label: 'Objet de la demande', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'at-d1', label: 'Arrêté d’engagement ou dernier bulletin de solde', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'at-d2', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'DRH / Ministère de tutelle (à confirmer)',
  }),
  makeProc({
    id: 'app-concours-fonction-publique',
    code: 'DEM-FP-CONC',
    categoryId: 'cat-concours',
    domainKey: 'emploi_social',
    procedureKind: 'inscription',
    popular: true,
    iconKey: 'UserCheck',
    ministryId: 'min-fp',
    ministryName: 'Ministère de la Fonction Publique et du Travail',
    competentService: 'MFPTE — Direction des Concours',
    title: 'Inscription aux concours de la fonction publique',
    shortTitle: 'Concours Fonction Publique',
    description:
      "Dépôt de dossier de candidature pour les concours directs et professionnels de recrutement de la Fonction Publique du Niger.",
    eligibilitySummary: [
      'Être de nationalité nigérienne et remplir les conditions de l’arrêté d’ouverture.',
    ],
    criteriaFields: [
      { key: 'concoursVise', label: 'Intitulé du concours / emploi visé', type: 'text', required: true, maxLength: 160 },
      {
        key: 'categorie',
        label: 'Catégorie visée',
        type: 'select',
        required: true,
        options: [
          { value: 'A1', label: 'Catégorie A1' },
          { value: 'A2', label: 'Catégorie A2' },
          { value: 'A3', label: 'Catégorie A3' },
          { value: 'B1', label: 'Catégorie B1' },
          { value: 'B2', label: 'Catégorie B2' },
          { value: 'C', label: 'Catégorie C' },
          { value: 'D', label: 'Catégorie D' },
        ],
      },
      { key: 'centreComposition', label: 'Centre de composition souhaité', type: 'select', required: true, options: NIGER_REGIONS.filter((r) => r !== 'Diaspora / Ambassade').map((r) => ({ value: r, label: r })) },
      { key: 'diplomeObtenu', label: 'Diplôme présenté & spécialité', type: 'text', required: true, maxLength: 140 },
      { key: 'anneeDiplome', label: 'Année d’obtention du diplôme', type: 'number', required: true },
    ],
    requiredDocs: [
      { id: 'cfp-d1', label: "Extrait d'acte de naissance", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cfp-d2', label: 'Certificat de nationalité', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cfp-d3', label: 'Copie légalisée du diplôme requis', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'cfp-d4', label: 'Casier judiciaire bulletin n°3', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'MFPTE / Antennes régionales (à confirmer)',
  }),
  makeProc({
    id: 'app-pension-retraite',
    code: 'DEM-SOC-RET',
    categoryId: 'cat-social',
    domainKey: 'emploi_social',
    procedureKind: 'delivrance',
    iconKey: 'Clock',
    ministryId: 'min-fp',
    ministryName: 'Ministère de la Fonction Publique et du Travail',
    competentService: 'CNSS / FNR — Caisse de retraite compétente (à confirmer)',
    title: 'Demande de pension de retraite',
    shortTitle: 'Pension de retraite',
    description:
      "Constitution de dossier de liquidation des droits à pension de retraite (régime public ou privé).",
    eligibilitySummary: [
      'Avoir atteint les conditions d’âge ou d’annuités fixées par la caisse compétente (à confirmer).',
    ],
    criteriaFields: [
      {
        key: 'regime',
        label: 'Régime de retraite',
        type: 'select',
        required: true,
        options: [
          { value: 'cnss', label: 'Secteur privé / CNSS' },
          { value: 'fnr', label: 'Fonction publique / FNR' },
        ],
      },
      { key: 'numeroAssure', label: 'Numéro d’assuré / matricule', type: 'text', required: true, maxLength: 60 },
      { key: 'dateCessation', label: 'Date de cessation d’activité', type: 'date', required: true },
      { key: 'dernierEmployeur', label: 'Dernier employeur / administration', type: 'text', required: true, maxLength: 140 },
    ],
    requiredDocs: [
      { id: 'ret-d1', label: 'Acte de mise à la retraite ou certificat de cessation', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ret-d2', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ret-d3', label: 'RIB / coordonnées bancaires', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Agence CNSS / FNR compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-prestation-sociale',
    code: 'DEM-SOC-PREST',
    categoryId: 'cat-social',
    domainKey: 'emploi_social',
    procedureKind: 'delivrance',
    iconKey: 'HeartHandshake',
    ministryId: 'min-san',
    ministryName: 'Ministère de la Santé Publique',
    competentService: 'CNSS / Services sociaux compétents (à confirmer)',
    title: 'Demande de prestation sociale',
    shortTitle: 'Prestation sociale',
    description:
      "Dépôt d'une demande d'allocation familiale, d'aide sociale ou de prestation de protection sociale.",
    eligibilitySummary: [
      'Conditions d’éligibilité variables selon la prestation demandée (à confirmer).',
    ],
    criteriaFields: [
      {
        key: 'typePrestation',
        label: 'Type de prestation',
        type: 'select',
        required: true,
        options: [
          { value: 'allocations_familiales', label: 'Allocations familiales' },
          { value: 'maternite', label: 'Indemnité / aide maternité' },
          { value: 'accident_travail', label: 'Accident du travail' },
          { value: 'aide_sociale', label: 'Secours / accompagnement social' },
        ],
      },
      { key: 'numeroAssure', label: 'Numéro d’assuré social (si applicable)', type: 'text', required: false, maxLength: 60 },
      { key: 'nombrePersonnesCharge', label: 'Personnes à charge', type: 'number', required: false },
      { key: 'detailsDemande', label: 'Précisions sur la situation', type: 'textarea', required: true, maxLength: 500 },
    ],
    requiredDocs: [
      { id: 'ps-d1', label: "Pièce d'identité", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ps-d2', label: 'Justificatifs de situation familiale ou médicale', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Guichet social / CNSS compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-non-fonctionnaire',
    code: 'DEM-FP-NF',
    categoryId: 'cat-emploi',
    domainKey: 'emploi_social',
    procedureKind: 'delivrance',
    iconKey: 'UserMinus',
    ministryId: 'min-fp',
    ministryName: 'Ministère de la Fonction Publique et du Travail',
    competentService: 'MFPTE — Direction du Fichier Central',
    title: 'Attestation de non-fonctionnaire',
    shortTitle: 'Non-fonctionnaire',
    description:
      "Attestation certifiant que le demandeur ne figure pas parmi les agents permanents rémunérés par la Fonction Publique.",
    eligibilitySummary: ['Accessible aux citoyens nigériens pour constitution de dossiers officiels.'],
    criteriaFields: [
      { key: 'motif', label: 'Objet de la demande (bourse, concours, emploi)', type: 'text', required: true, maxLength: 140 },
      { key: 'situationActuelle', label: 'Situation actuelle (étudiant, demandeur d’emploi…)', type: 'text', required: true, maxLength: 100 },
    ],
    requiredDocs: [
      { id: 'nf-d1', label: "Extrait d'acte de naissance", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'nf-d2', label: "Pièce d'identité ou certificat de nationalité", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'MFPTE / antenne régionale (à confirmer)',
  }),

  // H. SERVICES CONSULAIRES ET DIASPORA (4 new)
  makeProc({
    id: 'app-immatriculation-consulaire',
    code: 'DEM-CONS-IMM',
    categoryId: 'cat-passeports',
    domainKey: 'consulaire_diaspora',
    procedureKind: 'inscription',
    popular: true,
    iconKey: 'Globe2',
    ministryId: 'min-mae',
    ministryName: "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    competentService: 'Ambassade / Consulat Général du Niger compétent',
    title: 'Immatriculation consulaire',
    shortTitle: 'Immatriculation consulaire',
    description:
      "Inscription des ressortissants nigériens résidant à l'étranger au registre de leur mission diplomatique ou consulaire.",
    eligibilitySummary: ['Être ressortissant nigérien résidant hors du Niger.'],
    criteriaFields: [
      { key: 'paysResidence', label: 'Pays de résidence', type: 'text', required: true, maxLength: 80 },
      { key: 'villeResidence', label: 'Ville de résidence', type: 'text', required: true, maxLength: 80 },
      { key: 'ambassadeCompetente', label: 'Ambassade ou consulat de rattachement', type: 'text', required: true, maxLength: 140 },
      { key: 'numeroPasseport', label: 'Numéro de passeport', type: 'text', required: false, maxLength: 40 },
      { key: 'contactUrgence', label: 'Personne à prévenir au Niger', type: 'text', required: true, maxLength: 140 },
    ],
    requiredDocs: [
      { id: 'ic-d1', label: 'Copie du passeport ou CNI nigérienne', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ic-d2', label: 'Justificatif de résidence à l’étranger', required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Ambassade / Consulat du Niger compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-legalisation-consulaire',
    code: 'DEM-CONS-LEG',
    categoryId: 'cat-passeports',
    domainKey: 'consulaire_diaspora',
    procedureKind: 'autorisation',
    iconKey: 'Shield',
    ministryId: 'min-mae',
    ministryName: "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    competentService: 'Direction des Affaires Juridiques / Consulat MAEC/NE',
    title: 'Légalisation consulaire',
    shortTitle: 'Légalisation consulaire',
    description:
      "Authentification de documents délivrés au Niger destinés à l'étranger ou de documents étrangers destinés à être utilisés au Niger.",
    eligibilitySummary: [
      'Document préalablement certifié par l’autorité émettrice compétente (à confirmer).',
    ],
    criteriaFields: [
      { key: 'natureDocument', label: 'Nature du document', type: 'text', required: true, maxLength: 120 },
      { key: 'paysEmetteur', label: 'Pays émetteur / de destination', type: 'text', required: true, maxLength: 80 },
      { key: 'posteConsulaire', label: 'Service MAEC/NE ou poste consulaire', type: 'text', required: true, maxLength: 120 },
    ],
    requiredDocs: [
      { id: 'lc-d1', label: 'Document à légaliser', required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'lc-d2', label: "Pièce d'identité / passeport", required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'MAEC/NE ou Ambassade compétente (à confirmer)',
  }),
  makeProc({
    id: 'app-etat-civil-etranger',
    code: 'DEM-CONS-EC',
    categoryId: 'cat-etat-civil',
    domainKey: 'consulaire_diaspora',
    procedureKind: 'delivrance',
    iconKey: 'FileText',
    ministryId: 'min-mae',
    ministryName: "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    competentService: "Service d'état civil consulaire — MAEC/NE",
    title: "Demande d'acte d'état civil à l'étranger",
    shortTitle: 'État civil à l’étranger',
    description:
      "Transcription ou demande d'extrait d'acte de naissance, mariage ou décès pour les Nigériens établis à l'étranger.",
    eligibilitySummary: ['Ressortissant nigérien résidant à l’étranger.'],
    criteriaFields: [
      {
        key: 'typeActe',
        label: "Type d'acte demandé",
        type: 'select',
        required: true,
        options: [
          { value: 'naissance', label: 'Acte de naissance / transcription' },
          { value: 'mariage', label: 'Acte de mariage' },
          { value: 'deces', label: 'Acte de décès' },
        ],
      },
      { key: 'paysEvenement', label: 'Pays où l’événement a eu lieu', type: 'text', required: true, maxLength: 80 },
      { key: 'posteConsulaire', label: 'Ambassade / Consulat saisi', type: 'text', required: true, maxLength: 140 },
      { key: 'dateEvenement', label: 'Date de l’événement', type: 'date', required: true },
    ],
    requiredDocs: [
      { id: 'ece-d1', label: "Acte local étranger (si transcription)", required: true, notes: UNCONFIRMED_DOC_NOTE },
      { id: 'ece-d2', label: 'Passeport ou carte consulaire', required: true, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Ambassade / Consulat compétent (à confirmer)',
  }),
  makeProc({
    id: 'app-assistance-consulaire',
    code: 'DEM-CONS-ASSIST',
    categoryId: 'cat-social',
    domainKey: 'consulaire_diaspora',
    procedureKind: 'reclamation',
    iconKey: 'LifeBuoy',
    ministryId: 'min-mae',
    ministryName: "Ministère des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    competentService: "Direction des Nigériens à l'Extérieur / Poste consulaire",
    title: 'Assistance consulaire',
    shortTitle: 'Assistance consulaire',
    description:
      "Signalement et demande d'accompagnement consulaire pour un ressortissant nigérien en difficulté à l'étranger.",
    eligibilitySummary: [
      'En cas d’urgence vitale immédiate, contacter directement les secours locaux et la mission diplomatique compétente.',
    ],
    criteriaFields: [
      {
        key: 'natureUrgence',
        label: 'Nature de la demande d’assistance',
        type: 'select',
        required: true,
        options: [
          { value: 'perte_papiers', label: 'Perte de papiers de voyage / laissez-passer' },
          { value: 'detresse', label: 'Situation sociale difficile / détresse' },
          { value: 'rapatriement', label: 'Information sur rapatriement' },
          { value: 'juridique', label: 'Assistance / orientation juridique' },
          { value: 'autre', label: 'Autre besoin consulaire' },
        ],
      },
      { key: 'paysLocalisation', label: 'Pays et ville où se trouve le ressortissant', type: 'text', required: true, maxLength: 120 },
      { key: 'descriptionBesoin', label: 'Exposé de la situation', type: 'textarea', required: true, maxLength: 700 },
      { key: 'contactLocal', label: 'Téléphone / contact local', type: 'text', required: true, maxLength: 60 },
    ],
    requiredDocs: [
      { id: 'ast-d1', label: "Copie d'une pièce d'identité (si disponible)", required: false, notes: UNCONFIRMED_DOC_NOTE },
    ],
    pickupLocation: 'Ambassade / Consulat / MAEC/NE',
  }),
];

/**
 * Non-destructively merges the 8 existing operational procedures + 41 new complementary
 * procedures into the store's applicationTypes without overwriting Superadmin edits!
 */
export function mergeNationalCatalog(existingTypes: ApplicationType[]): ApplicationType[] {
  const byId = new Map<string, ApplicationType>();
  for (const item of existingTypes) {
    const enrich = EXISTING_META_ENRICHMENT[item.id];
    byId.set(item.id, {
      ...item,
      domainKey: item.domainKey || enrich?.domainKey || 'identite_etat_civil',
      procedureKind: item.procedureKind || enrich?.procedureKind || 'delivrance',
      popular: item.popular ?? enrich?.popular ?? false,
      active: item.active !== undefined ? item.active : true,
      feeConfirmed: item.feeConfirmed ?? false,
      delayConfirmed: item.delayConfirmed ?? false,
      requiresHonorDeclaration:
        item.requiresHonorDeclaration ?? enrich?.requiresHonorDeclaration ?? true,
      iconKey: item.iconKey || enrich?.iconKey || 'FileText',
    });
  }
  for (const proc of COMPLEMENTARY_NATIONAL_PROCEDURES) {
    if (!byId.has(proc.id)) {
      byId.set(proc.id, structuredClone(proc));
    }
  }
  return Array.from(byId.values());
}
