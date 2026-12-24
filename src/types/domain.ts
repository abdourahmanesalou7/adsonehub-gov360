export type AppView =
  | 'portal'
  | 'services'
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
}

export interface CitationItem {
  id: string;
  uid: string;
  title: string;
  ministryName: string;
  sourceType: 'procedure' | 'document';
  classification: ClassificationLevel;
  reliabilityStatus: ReliabilityStatus;
  lastVerifiedAt: string;
  excerpt: string;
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
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  structured?: AssistantStructuredResponse;
  error?: string;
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
}

export interface ActiveSessionContext {
  userName: string;
  role: UserRole;
  ministryId: string | 'all';
  clearanceLabel: string;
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
