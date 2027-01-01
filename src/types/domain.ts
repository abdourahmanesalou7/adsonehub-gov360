export type AppView =
  | 'portal'
  | 'services'
  | 'demandes'
  | 'assistant'
  | 'admin'
  | 'intelligence'
  | 'superadmin';

export type ReliabilityStatus =
  | 'official_verified'
  | 'outdated'
  | 'unverified_demo'
  | 'unavailable';

export type ClassificationLevel =
  | 'public'
  | 'interne'
  | 'confidentiel'
  | 'acces_restreint';

export type ValidationStatus =
  | 'brouillon'
  | 'en_revision'
  | 'valide'
  | 'publie'
  | 'archive'
  | 'rejete';

export type UserRole =
  | 'citoyen'
  | 'redacteur'
  | 'validateur'
  | 'admin_ministeriel'
  | 'decideur'
  | 'superadmin';

export type LanguageCode = 'fr' | 'ha' | 'dje' | 'knc' | 'tzm';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  status: 'active' | 'roadmap';
  note: string;
}

export interface Ministry {
  id: string;
  code: string;
  name: string;
  acronym: string;
  sector: string;
  description: string;
  address: string;
  contact: string;
  website: string;
  dataOrigin: 'demo' | 'official_verified';
  ministerName?: string;
  ministerTitle?: string;
  ministerSignatureDataUrl?: string;
  ministerSignatureUpdatedAt?: string;
  directorName?: string;
  directorTitle?: string;
  directorSignatureDataUrl?: string;
  directorSignatureUpdatedAt?: string;
  prosecutorName?: string;
  prosecutorTitle?: string;
  prosecutorSignatureDataUrl?: string;
  prosecutorSignatureUpdatedAt?: string;
}

export type IssuanceStepStatus =
  | 'en_attente'
  | 'en_cours'
  | 'valide'
  | 'signe'
  | 'rejete'
  | 'renvoye';

export interface IssuanceWorkflowStepTemplate {
  order: number;
  id: string;
  label: string;
  ministryId: string;
  ministryAcronym: string;
  serviceName: string;
  roleDescription: string;
  requiresMinisterSignature?: boolean;
  /** Signatory slot used when requiresMinisterSignature is true. Defaults to 'minister'. Use 'director' for Greffier en Chef on Casier Judiciaire B3. */
  signatorySlot?: 'minister' | 'director' | 'prosecutor';
}

export interface IssuanceWorkflowStepState extends IssuanceWorkflowStepTemplate {
  status: IssuanceStepStatus;
  actorName?: string;
  actorRole?: UserRole;
  completedAt?: string;
  note?: string;
  signatureHash?: string;
  signedByMinisterName?: string;
  signedByMinisterTitle?: string;
  signatureDataUrlSnapshot?: string;
}

export interface MinisterSignatureRecord {
  ministryId: string;
  ministryName: string;
  ministerName: string;
  ministerTitle: string;
  signatureDataUrl?: string;
  signedAt: string;
  signedByUser: string;
  signatureHash: string;
  verificationCode: string;
  signatorySlot?: 'minister' | 'director' | 'prosecutor';
  coSignatoryName?: string;
  coSignatoryTitle?: string;
  coSignatorySignatureDataUrl?: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  label: string;
  description: string;
  countHint?: number;
}

export interface ProcedureStep {
  order: number;
  title: string;
  description: string;
  where?: string;
}

export interface ProcedureDocument {
  id: string;
  label: string;
  required: boolean;
  notes?: string;
}

export interface Procedure {
  id: string;
  code: string;
  title: string;
  categoryId: string;
  ministryId: string;
  ministryName: string;
  competentService?: string;
  coManagingMinistryIds?: string[];
  coManagingMinistryNames?: string[];
  summary: string;
  eligibility: string[];
  requiredDocuments: ProcedureDocument[];
  steps: ProcedureStep[];
  costLabel: string;
  delayLabel: string;
  address: string;
  contact: string;
  officialLinks: { label: string; url: string }[];
  documentRefs: string[];
  lastVerifiedAt: string;
  reliabilityStatus: ReliabilityStatus;
  dataOrigin: 'demo' | 'official_verified';
  tags: string[];
}

export interface GovDocumentOriginalPdf {
  storageKey: string;
  originalName: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  isScanned: boolean;
  uploadedAt: string;
}

export interface GovDocument {
  id: string;
  uid: string;
  title: string;
  ministryId: string;
  ministryName: string;
  categoryId: string;
  docType: 'Décret' | 'Arrêté' | 'Circulaire' | 'Guide' | 'Rapport' | 'Formulaire' | 'Note';
  sourceReference: string;
  summary: string;
  content: string;
  classification: ClassificationLevel;
  validationStatus: ValidationStatus;
  reliabilityStatus: ReliabilityStatus;
  dataOrigin: 'demo' | 'official_verified';
  version: string;
  publishedAt: string;
  updatedAt: string;
  authorName: string;
  validatedBy?: string;
  rejectionReason?: string;
  originalPdf?: GovDocumentOriginalPdf;
}

export interface CitationItem {
  id: string;
  uid: string;
  title: string;
  ministryName: string;
  sourceType: 'procedure' | 'document' | 'web_ministry';
  classification: ClassificationLevel;
  reliabilityStatus: ReliabilityStatus;
  lastVerifiedAt: string;
  excerpt: string;
  downloadable?: boolean;
  downloadUrl?: string;
  docType?: GovDocument['docType'];
  sourceReference?: string;
  externalUrl?: string;
  sourceDomain?: string;
  publishedDate?: string;
  isLiveWeb?: boolean;
}

export interface ConsultedWebSource {
  id: string;
  acronym: string;
  name: string;
  domain: string;
  url: string;
  matchedCount: number;
  status: 'ok' | 'timeout' | 'unavailable';
  fetchedAt: string;
}

export interface MinistryWebPortalInfo {
  id: string;
  acronym: string;
  name: string;
  domain: string;
  url: string;
  sectors: string[];
  category?: 'presidence' | 'ministere' | 'agence' | 'structure';
  mode: 'wp_json' | 'html' | 'direct';
}

export interface AssistantStructuredResponse {
  reliabilityStatus: ReliabilityStatus;
  answer: string;
  steps: string[];
  citations: CitationItem[];
  disclaimer: string;
  recommendedAdministration: string;
  followUpSuggestions: string[];
  isDemoContext: boolean;
  modelUsed: string;
  languageNote?: string;
  webSourcesConsulted?: ConsultedWebSource[];
  webSearchEnabled?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  structured?: AssistantStructuredResponse;
  error?: string;
  suggestedDocuments?: CitationItem[];
  suggestedWebSources?: CitationItem[];
}

export interface ConversationThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ContentReport {
  id: string;
  targetType: 'procedure' | 'document' | 'assistant_answer';
  targetId: string;
  targetTitle: string;
  reason: 'obsolete' | 'incorrect' | 'missing_info' | 'other';
  comment: string;
  status: 'nouveau' | 'en_cours' | 'resolu';
  createdAt: string;
  reporterLabel: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  ministryId: string | 'all';
  action: string;
  target: string;
  classification?: ClassificationLevel;
  outcome: 'autorise' | 'refuse';
  prevHash?: string;
  entryHash?: string;
}

export interface AuditVerificationResult {
  intact: boolean;
  checkedCount: number;
  brokenEntryId?: string;
  checkedAt: string;
}

export interface ActiveSessionContext {
  userId?: string;
  userEmail?: string;
  userName: string;
  role: UserRole;
  ministryId: string | 'all';
  clearanceLabel: string;
  authenticated?: boolean;
  authMethod?: 'session_token' | 'workspace_profile';
}

export type PeriodFilter = 'all' | '30d' | '90d' | '365d';

export interface PlatformUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  ministryId: string | 'all';
  active: boolean;
  lastActiveAt: string;
  dataOrigin: 'demo';
  hasPassword?: boolean;
}

export interface AuthStatusResponse {
  superadminClaimed: boolean;
  envPasscodeConfigured: boolean;
  authenticatedUser: PlatformUser | null;
}

export interface PlatformNotification {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'alert';
  targetView: AppView;
  ministryId: string | 'all';
  audienceRoles: UserRole[];
  referenceCode?: string;
  read: boolean;
}

export interface UnansweredQuery {
  id: string;
  question: string;
  timestamp: string;
  role: UserRole;
  language: LanguageCode;
  status: 'a_documenter' | 'en_cours' | 'resolu';
}

export interface SourceRegistryItem {
  id: string;
  uid: string;
  title: string;
  sourceType: 'procedure' | 'document';
  ministryName: string;
  classification: ClassificationLevel;
  validationStatus: string;
  reliabilityStatus: ReliabilityStatus;
  lastVerifiedAt: string;
  dataOrigin: 'demo' | 'official_verified';
}

export interface IntelligenceOverview {
  period: PeriodFilter;
  totals: {
    procedures: number;
    documents: number;
    publishedPublic: number;
    pendingValidation: number;
    outdatedItems: number;
    openReports: number;
    confidentialProtected: number;
    unansweredCount: number;
    // National operational KPIs
    applicationsTotal: number;
    applicationsApproved: number;
    applicationsInProgress: number;
    applicationsComplement: number;
    applicationsRejected: number;
    approvalRatePct: number;
    totalRevenueXof: number;
    paidTransactionsCount: number;
    pendingRevenueXof: number;
    documentsAnalyzedCount: number;
    documentsValidatedCount: number;
    documentsRefusedCount: number;
    avgProcessingHours: number | null;
    unreadNotificationsCount: number;
  };
  byMinistry: {
    ministryId: string;
    acronym: string;
    name: string;
    totalDocs: number;
    publishedDocs: number;
    pendingDocs: number;
    outdatedDocs: number;
    coveragePct: number;
    appsTotal: number;
    appsApproved: number;
    revenueXof: number;
  }[];
  byPaymentMethod: {
    method: PaymentMethod;
    label: string;
    count: number;
    amountXof: number;
  }[];
  byReliability: {
    status: ReliabilityStatus;
    label: string;
    count: number;
  }[];
  byClassification: {
    level: ClassificationLevel;
    label: string;
    count: number;
  }[];
  unansweredQueries: UnansweredQuery[];
  openReports: ContentReport[];
  informationGaps: {
    id: string;
    category: string;
    issue: string;
    priority: 'haute' | 'moyenne' | 'basse';
    ministryName: string;
  }[];
  recentAudit: AuditEntry[];
}

export interface ExecutiveAiBrief {
  generatedAt: string;
  period: PeriodFilter;
  modelUsed: string;
  executiveSummary: string;
  keyStrengths: string[];
  operationalBottlenecks: string[];
  actionPriorities: { title: string; owner: string; horizon: string }[];
  financialSummary: string;
}

export type ApplicationStatus =
  | 'brouillon'
  | 'soumise'
  | 'paiement_en_attente'
  | 'payee_demo'
  | 'en_attente_verification'
  | 'en_instruction'
  | 'complement_requis'
  | 'en_attente_validation'
  | 'approuvee'
  | 'prete_au_retrait'
  | 'rejetee'
  | 'cloturee';

export type CatalogDomainKey =
  | 'identite_etat_civil'
  | 'justice_territoire'
  | 'fiscalite_finances'
  | 'education_superieur'
  | 'commerce_entrepreneuriat'
  | 'foncier_habitat'
  | 'emploi_social'
  | 'consulaire_diaspora';

export type ProcedureKind =
  | 'delivrance'
  | 'renouvellement'
  | 'duplicata'
  | 'declaration'
  | 'paiement'
  | 'autorisation'
  | 'inscription'
  | 'reclamation';

export interface CatalogDomainMeta {
  key: CatalogDomainKey;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
}

export type PaymentMethod =
  | 'mynita'
  | 'amanata'
  | 'carte_bancaire';

export type CriterionFieldType = 'text' | 'date' | 'select' | 'number' | 'checkbox' | 'textarea';

export interface CriterionField {
  key: string;
  label: string;
  type: CriterionFieldType;
  required: boolean;
  placeholder?: string;
  helperText?: string;
  options?: { value: string; label: string }[];
  maxLength?: number;
}

export interface ApplicationRequiredDoc {
  id: string;
  label: string;
  required: boolean;
  notes?: string;
}

export interface ApplicationType {
  id: string;
  code: string;
  procedureId?: string;
  categoryId: string;
  ministryId: string;
  ministryName: string;
  competentService?: string;
  coManagingMinistryIds?: string[];
  coManagingMinistryNames?: string[];
  title: string;
  shortTitle: string;
  description: string;
  demoFeeAmountXof: number;
  feeDisclaimer: string;
  indicativeDelayLabel: string;
  eligibilitySummary: string[];
  criteriaFields: CriterionField[];
  requiredDocs: ApplicationRequiredDoc[];
  pickupLocation: string;
  workflowSteps?: IssuanceWorkflowStepTemplate[];
  domainKey?: CatalogDomainKey;
  procedureKind?: ProcedureKind;
  popular?: boolean;
  recentlyAdded?: boolean;
  active?: boolean;
  feeConfirmed?: boolean;
  delayConfirmed?: boolean;
  requiresHonorDeclaration?: boolean;
  iconKey?: string;
  createdAt?: string;
  dataOrigin: 'demo';
}

export type DocumentAiVerdict = 'conforme_a_valider' | 'a_verifier' | 'rejet_suggere';

export type DocumentHumanStatus = 'en_attente' | 'valide_humain' | 'refuse_humain';

export interface DocumentAnomaly {
  severity: 'info' | 'attention' | 'critique';
  message: string;
}

export interface DocumentExtractedField {
  label: string;
  value: string;
  matchesApplicant: 'oui' | 'non' | 'non_verifiable';
}

export interface DocumentAnalysisResult {
  analyzedAt: string;
  modelUsed: string;
  detectedDocumentType: string;
  matchesExpectedType: boolean;
  legibilityScore: number;
  completenessScore: number;
  confidenceLabel: 'elevee' | 'moyenne' | 'faible';
  recommendedVerdict: DocumentAiVerdict;
  summary: string;
  extractedFields: DocumentExtractedField[];
  anomalies: DocumentAnomaly[];
}

export interface UploadedDocumentFile {
  id: string;
  docId: string;
  docLabel: string;
  originalName: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  analysisStatus: 'en_cours' | 'analyse' | 'erreur';
  analysis?: DocumentAnalysisResult;
  analysisError?: string;
  humanValidationStatus: DocumentHumanStatus;
  humanValidatedBy?: string;
  humanValidatedAt?: string;
  humanValidationNote?: string;
  previewToken?: string;
}

export interface ApplicationDocDeclaration {
  docId: string;
  label: string;
  provided: boolean;
  referenceNumber: string;
  fileId?: string;
  uploadedFile?: UploadedDocumentFile;
}

export interface ApplicationTimelineEvent {
  id: string;
  timestamp: string;
  status: ApplicationStatus;
  actorName: string;
  actorRole: UserRole;
  note: string;
}

export interface ApplicationPayment {
  id: string;
  receiptNumber: string;
  applicationId: string;
  referenceCode: string;
  amountXof: number;
  currency: 'XOF';
  method: PaymentMethod;
  payerPhoneOrCardLast4: string;
  status: 'confirme_demo' | 'echoue_demo';
  idempotencyKey: string;
  paidAt: string;
  isDemoTransaction: true;
  note: string;
  verificationCode?: string;
  receiptSignature?: string;
  gatewayRef?: string;
  reconciled?: boolean;
  reconciledAt?: string;
  reconciledBy?: string;
}

export interface PaymentProviderConfig {
  id: PaymentMethod;
  name: string;
  operator: string;
  channel: 'mobile_money' | 'carte' | 'tresor';
  status: 'actif_production' | 'pret_integration';
  apiConfigured: boolean;
  webhookConfigured: boolean;
  webhookPath: string;
  envKeyName: string;
  settlementCycle: string;
}

export interface PaymentReconciliationReport {
  checkedAt: string;
  totalTransactions: number;
  confirmedCount: number;
  reconciledCount: number;
  unreconciledCount: number;
  totalConfirmedXof: number;
  pendingApplicationsCount: number;
  pendingExpectedXof: number;
  discrepancies: {
    paymentId: string;
    receiptNumber: string;
    referenceCode: string;
    issue: string;
  }[];
  byMethod: {
    method: PaymentMethod;
    label: string;
    count: number;
    amountXof: number;
  }[];
  byMinistry: {
    ministryId: string;
    ministryName: string;
    count: number;
    amountXof: number;
  }[];
}

export interface ReceiptVerificationResult {
  authentic: boolean;
  receiptNumber: string;
  referenceCode?: string;
  typeTitle?: string;
  ministryName?: string;
  amountXof?: number;
  currency?: 'XOF';
  method?: PaymentMethod;
  paidAt?: string;
  reconciled?: boolean;
  message: string;
}

export type IssuedDocumentTemplate =
  | 'acte_naissance'
  | 'casier_judiciaire'
  | 'certificat_nationalite'
  | 'attestation_bac'
  | 'convocation_passeport'
  | 'creation_entreprise';

export interface IssuedOfficialDocument {
  id: string;
  documentNumber: string;
  template: IssuedDocumentTemplate;
  title: string;
  fileName: string;
  storageKey: string;
  sha256: string;
  verificationCode: string;
  signatureHash: string;
  issuedAt: string;
  issuedByName: string;
  issuedByRole: UserRole;
  ministryId: string;
  ministryName: string;
  competentService?: string;
  ministerName?: string;
  ministerTitle?: string;
  ministerSignatureDataUrl?: string;
  ministerSignedAt?: string;
  directorName?: string;
  directorTitle?: string;
  directorSignatureDataUrl?: string;
  prosecutorName?: string;
  prosecutorTitle?: string;
  prosecutorSignatureDataUrl?: string;
  signatorySlot?: 'minister' | 'director' | 'prosecutor';
  emailStatus: 'envoye' | 'en_attente_smtp' | 'echec';
  emailSentTo?: string;
  emailSentAt?: string;
  emailMessageId?: string;
  emailError?: string;
}

export interface IssuedDocumentVerificationResult {
  authentic: boolean;
  verificationCode: string;
  documentNumber?: string;
  template?: IssuedDocumentTemplate;
  title?: string;
  ministryName?: string;
  holderInitials?: string;
  issuedAt?: string;
  sha256Prefix?: string;
  message: string;
}

export interface EmailDispatchStatus {
  configured: boolean;
  host?: string;
  port?: number;
  secure?: boolean;
  fromAddress?: string;
}

export interface CitizenApplication {
  id: string;
  referenceCode: string;
  typeId: string;
  typeCode: string;
  typeTitle: string;
  ministryId: string;
  ministryName: string;
  competentService?: string;
  coManagingMinistryIds?: string[];
  coManagingMinistryNames?: string[];
  status: ApplicationStatus;
  applicant: {
    fullName: string;
    birthDate: string;
    birthPlace: string;
    nationality: string;
    email: string;
    phone: string;
    address: string;
    idNumber: string;
  };
  criteriaAnswers: Record<string, string | boolean>;
  documentDeclarations: ApplicationDocDeclaration[];
  aiGlobalScore?: number;
  aiGlobalStatus?: 'pret_pour_revue' | 'alerte_detectee' | 'incomplete';
  humanDocsValidatedCount?: number;
  feeAmountXof: number;
  currency: 'XOF';
  paymentId?: string;
  payment?: ApplicationPayment;
  complementRequestNote?: string;
  citizenComplementResponse?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
  timeline: ApplicationTimelineEvent[];
  workflowSteps?: IssuanceWorkflowStepState[];
  ministerSignature?: MinisterSignatureRecord;
  issuedDocument?: IssuedOfficialDocument;
  assignedToUserId?: string;
  assignedToName?: string;
  region?: string;
  dataConsentAccepted?: boolean;
  honorDeclarationAccepted?: boolean;
  dataOrigin: 'demo';
}

export interface DatabaseTableStat {
  table: string;
  description: string;
  rowCount: number;
}

export type DatabaseScriptFile =
  | 'mysql_install.sql'
  | 'setup_mysql.sh'
  | 'setup_mysql.bat'
  | 'schema.sql'
  | 'seed.sql'
  | 'setup.sh';

export interface DatabaseStatus {
  mode: 'mock_file_persisted';
  storagePath: string;
  lastSavedAt: string;
  fileSizeBytes: number;
  realDbReady: boolean;
  availableScripts: {
    file: DatabaseScriptFile;
    engine: 'mysql' | 'postgresql';
    label: string;
    description: string;
  }[];
  tables: DatabaseTableStat[];
}

export type AppointmentStatus = 'en_attente' | 'confirme' | 'honore' | 'annule';

export interface CitizenAppointment {
  id: string;
  referenceCode: string;
  ministryId: string;
  ministryName: string;
  serviceName: string;
  region: string;
  citizenName: string;
  citizenEmail: string;
  citizenPhone: string;
  purpose: string;
  date: string;
  slot: string;
  status: AppointmentStatus;
  adminNote?: string;
  createdAt: string;
}

export type ComplaintStatus = 'nouvelle' | 'en_analyse' | 'repondue' | 'cloturee';

export interface CitizenComplaint {
  id: string;
  referenceCode: string;
  ministryId: string;
  ministryName: string;
  applicationRef?: string;
  category: 'retard' | 'erreur_dossier' | 'accueil' | 'document_manquant' | 'autre';
  subject: string;
  description: string;
  citizenName: string;
  citizenEmail: string;
  status: ComplaintStatus;
  adminResponse?: string;
  createdAt: string;
  updatedAt: string;
}

export type QueueTicketStatus = 'en_attente' | 'appele' | 'servi' | 'annule';

export interface QueueTicket {
  id: string;
  ticketCode: string;
  ministryId: string;
  ministryName: string;
  serviceName: string;
  region: string;
  citizenName: string;
  citizenEmail: string;
  position: number;
  estimatedWaitMin: number;
  status: QueueTicketStatus;
  createdAt: string;
}

export interface MinistryDepartment {
  id: string;
  ministryId: string;
  name: string;
  acronym: string;
  region: string;
  headName?: string;
  active: boolean;
  createdAt: string;
}

export interface ObservatoryOverview {
  generatedAt: string;
  totals: {
    catalogProcedures: number;
    activeProcedures: number;
    applicationsTotal: number;
    applicationsInProgress: number;
    applicationsApproved: number;
    applicationsRejected: number;
    avgProcessingHours: number | null;
    appointmentsTotal: number;
    complaintsTotal: number;
    complaintsResolved: number;
    queueTicketsActive: number;
  };
  byMinistry: {
    ministryId: string;
    acronym: string;
    name: string;
    proceduresCount: number;
    applicationsTotal: number;
    applicationsApproved: number;
    applicationsRejected: number;
    approvalRatePct: number;
  }[];
  byRegion: {
    region: string;
    count: number;
  }[];
  byDomain: {
    domainKey: CatalogDomainKey;
    label: string;
    proceduresCount: number;
    applicationsCount: number;
  }[];
}


