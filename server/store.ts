import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActiveSessionContext,
  ApplicationPayment,
  ApplicationStatus,
  ApplicationType,
  AppointmentStatus,
  AuditEntry,
  AuditVerificationResult,
  CitizenApplication,
  CitizenAppointment,
  CitizenComplaint,
  ClassificationLevel,
  ComplaintStatus,
  ContentReport,
  DatabaseStatus,
  DocumentAnalysisResult,
  DocumentHumanStatus,
  GovDocument,
  IntelligenceOverview,
  LanguageCode,
  Ministry,
  MinistryDepartment,
  ObservatoryOverview,
  PaymentMethod,
  PaymentReconciliationReport,
  PeriodFilter,
  PlatformNotification,
  PlatformUser,
  Procedure,
  QueueTicket,
  QueueTicketStatus,
  ReceiptVerificationResult,
  ServiceCategory,
  SourceRegistryItem,
  UnansweredQuery,
  UploadedDocumentFile,
  UserRole,
  ValidationStatus,
} from '../src/types/domain.ts';
import {
  computeAuditHash,
  signPaymentReceipt,
  verifyAuditChain,
  verifyPaymentReceiptCode,
} from './auth/security.ts';
import {
  SEED_AUDIT,
  SEED_DOCUMENTS,
  SEED_MINISTRIES,
  SEED_PROCEDURES,
  SEED_REPORTS,
  SEED_USERS,
  SERVICE_CATEGORIES,
} from './data/seed.ts';
import {
  SEED_APPLICATION_TYPES,
  SEED_APPLICATIONS,
  SEED_PAYMENTS,
} from './data/applicationTypes.ts';
import {
  mergeNationalCatalog,
  NATIONAL_CATALOG_DOMAINS,
} from './data/nationalCatalog.ts';
import { applyMinistryGovernanceToStore } from './data/ministryGovernance.ts';
import {
  applyWorkflowAndSignatoryDefaults,
  DEFAULT_WORKFLOW_TEMPLATES,
  instantiateWorkflowSteps,
} from './data/workflowGovernance.ts';
import { type MysqlSyncSnapshot, scheduleMysqlSync } from './db/mysql.ts';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE_PATH = path.resolve(DATA_DIR, 'db.json');
const DB_TEMP_PATH = path.resolve(DATA_DIR, 'db.json.tmp');

// Verify path confinement inside server/data
if (!DB_FILE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Chemin de stockage de base de données non autorisé.');
}

export interface StoredUploadRecord extends UploadedDocumentFile {
  storageKey: string;
  applicationId?: string;
  ministryId?: string;
}

interface PersistedState {
  schemaVersion: number;
  lastSavedAt: string;
  ministries: Ministry[];
  categories: ServiceCategory[];
  procedures: Procedure[];
  documents: GovDocument[];
  reports: ContentReport[];
  auditLogs: AuditEntry[];
  users: PlatformUser[];
  userCredentials: Record<string, string>;
  notifications: PlatformNotification[];
  unansweredQueries: UnansweredQuery[];
  applicationTypes: ApplicationType[];
  applications: CitizenApplication[];
  payments: ApplicationPayment[];
  uploads: StoredUploadRecord[];
  appointments?: CitizenAppointment[];
  complaints?: CitizenComplaint[];
  queueTickets?: QueueTicket[];
  departments?: MinistryDepartment[];
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
}

function buildSeedNotifications(): PlatformNotification[] {
  const ts = nowTimestamp();
  return [
    {
      id: 'notif-init-1',
      timestamp: ts,
      title: 'Chaîne d’audit cryptographique active',
      message: 'Chaque action sensible est horodatée et chaînée par empreinte SHA-256.',
      severity: 'success',
      targetView: 'superadmin',
      ministryId: 'all',
      audienceRoles: ['superadmin', 'admin_ministeriel'],
      read: false,
    },
    {
      id: 'notif-init-2',
      timestamp: ts,
      title: 'Dossiers citoyens en attente d’instruction',
      message: 'Consultez la file d’instruction ministérielle pour examiner les pièces justificatives.',
      severity: 'info',
      targetView: 'admin',
      ministryId: 'all',
      audienceRoles: ['validateur', 'admin_ministeriel', 'superadmin'],
      read: false,
    },
  ];
}

function buildSeedState(): PersistedState {
  return {
    schemaVersion: 3,
    lastSavedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    ministries: structuredClone(SEED_MINISTRIES),
    categories: structuredClone(SERVICE_CATEGORIES),
    procedures: structuredClone(SEED_PROCEDURES),
    documents: structuredClone(SEED_DOCUMENTS),
    reports: structuredClone(SEED_REPORTS),
    auditLogs: structuredClone(SEED_AUDIT),
    users: structuredClone(SEED_USERS),
    userCredentials: {},
    notifications: buildSeedNotifications(),
    unansweredQueries: [],
    applicationTypes: structuredClone(SEED_APPLICATION_TYPES),
    applications: structuredClone(SEED_APPLICATIONS),
    payments: structuredClone(SEED_PAYMENTS),
    uploads: [],
    appointments: [],
    complaints: [],
    queueTickets: [],
    departments: [],
    aiSettings: {
      strictGrounding: true,
      requireHumanValidationForPublic: true,
      outdatedThresholdDays: 365,
      activeModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
      demoWatermarkEnabled: true,
    },
  };
}

function isWithinPeriod(dateStr: string, period: PeriodFilter): boolean {
  if (period === 'all') return true;
  const target = new Date(dateStr.slice(0, 10)).getTime();
  if (Number.isNaN(target)) return true;
  const days = period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const now = new Date('2026-12-24').getTime();
  return now - target <= days * 24 * 60 * 60 * 1000;
}

export const ALLOWED_APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  brouillon: ['soumise', 'paiement_en_attente', 'en_attente_verification', 'rejetee'],
  soumise: ['en_attente_verification', 'en_instruction', 'complement_requis', 'rejetee'],
  paiement_en_attente: ['payee_demo', 'en_attente_verification', 'rejetee'],
  payee_demo: ['en_attente_verification', 'en_instruction', 'complement_requis', 'rejetee'],
  en_attente_verification: ['en_instruction', 'complement_requis', 'en_attente_validation', 'rejetee'],
  en_instruction: ['complement_requis', 'en_attente_validation', 'approuvee', 'prete_au_retrait', 'rejetee'],
  complement_requis: ['en_attente_verification', 'en_instruction', 'rejetee'],
  en_attente_validation: ['en_instruction', 'complement_requis', 'approuvee', 'prete_au_retrait', 'rejetee'],
  approuvee: ['prete_au_retrait', 'cloturee', 'rejetee'],
  prete_au_retrait: ['cloturee'],
  rejetee: ['cloturee'],
  cloturee: [],
};

function nowTimestamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function generateReferenceCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `GOV360-${new Date().getFullYear()}-${num}`;
}

function generateReceiptNumber(): string {
  const num = crypto.randomInt(100000, 999999);
  return `QUITT-GOV-${new Date().getFullYear()}-${num}`;
}

class Gov360Store {
  ministries: Ministry[] = [];
  categories: ServiceCategory[] = [];
  procedures: Procedure[] = [];
  documents: GovDocument[] = [];
  reports: ContentReport[] = [];
  auditLogs: AuditEntry[] = [];
  users: PlatformUser[] = [];
  userCredentials: Record<string, string> = {};
  notifications: PlatformNotification[] = [];
  unansweredQueries: UnansweredQuery[] = [];
  applicationTypes: ApplicationType[] = [];
  applications: CitizenApplication[] = [];
  payments: ApplicationPayment[] = [];
  uploads: StoredUploadRecord[] = [];
  appointments: CitizenAppointment[] = [];
  complaints: CitizenComplaint[] = [];
  queueTickets: QueueTicket[] = [];
  departments: MinistryDepartment[] = [];
  lastSavedAt = nowTimestamp();
  aiSettings = {
    strictGrounding: true,
    requireHumanValidationForPublic: true,
    outdatedThresholdDays: 365,
    activeModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
    demoWatermarkEnabled: true,
  };

  constructor() {
    this.loadOrSeed();
  }

  private applyState(state: PersistedState): void {
    this.ministries = state.ministries;
    this.categories = state.categories;
    this.procedures = state.procedures;
    this.documents = state.documents;
    this.reports = state.reports;
    this.auditLogs = state.auditLogs;
    this.users = state.users;
    this.userCredentials = state.userCredentials || {};
    this.notifications =
      Array.isArray(state.notifications) && state.notifications.length > 0
        ? state.notifications
        : buildSeedNotifications();
    this.unansweredQueries = state.unansweredQueries || [];
    this.applicationTypes = mergeNationalCatalog(
      state.applicationTypes && state.applicationTypes.length > 0
        ? state.applicationTypes
        : structuredClone(SEED_APPLICATION_TYPES)
    );
    this.applications = state.applications || structuredClone(SEED_APPLICATIONS);
    this.appointments = Array.isArray(state.appointments) ? state.appointments : [];
    this.complaints = Array.isArray(state.complaints) ? state.complaints : [];
    this.queueTickets = Array.isArray(state.queueTickets) ? state.queueTickets : [];
    this.departments = Array.isArray(state.departments) ? state.departments : [];
    const legacyMethodMap: Record<string, PaymentMethod> = {
      mynita: 'mynita',
      amanata: 'amanata',
      carte_bancaire: 'carte_bancaire',
      airtel_money_demo: 'mynita',
      moov_money_demo: 'amanata',
      zamani_cash_demo: 'mynita',
      carte_bancaire_demo: 'carte_bancaire',
      tresor_quittance_demo: 'carte_bancaire',
    };
    this.payments = (state.payments || structuredClone(SEED_PAYMENTS)).map((p) => {
      const normalizedMethod = legacyMethodMap[String(p.method)] || 'mynita';
      const migrated = normalizedMethod !== p.method;
      const nextPayment = { ...p, method: normalizedMethod };
      if (migrated || !nextPayment.verificationCode || !nextPayment.receiptSignature) {
        const signed = signPaymentReceipt({
          receiptNumber: nextPayment.receiptNumber,
          referenceCode: nextPayment.referenceCode,
          amountXof: nextPayment.amountXof,
          currency: nextPayment.currency,
          paidAt: nextPayment.paidAt,
          method: nextPayment.method,
        });
        return {
          ...nextPayment,
          verificationCode: signed.verificationCode,
          receiptSignature: signed.signature,
          reconciled: Boolean(nextPayment.reconciled),
        };
      }
      return nextPayment;
    });
    this.uploads = state.uploads || [];
    const incomingAiSettings = state.aiSettings || this.aiSettings;
    const defaultGroqModel = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
    const migratedModel =
      !incomingAiSettings.activeModel || /^gemini/i.test(incomingAiSettings.activeModel)
        ? defaultGroqModel
        : incomingAiSettings.activeModel;
    this.aiSettings = {
      ...incomingAiSettings,
      activeModel: migratedModel,
    };
    this.lastSavedAt = state.lastSavedAt || nowTimestamp();

    // Ensure MAEC/NE, DST passport co-management, and competent services are always attached
    applyMinistryGovernanceToStore({
      ministries: this.ministries,
      procedures: this.procedures,
      applicationTypes: this.applicationTypes,
      applications: this.applications,
    });
    // Ensure default minister signatories & multi-step issuance circuits exist without overwriting user edits
    applyWorkflowAndSignatoryDefaults({
      ministries: this.ministries,
      applicationTypes: this.applicationTypes,
      applications: this.applications,
    });
  }

  private loadOrSeed(): void {
    try {
      if (fs.existsSync(DB_FILE_PATH)) {
        const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (parsed && Array.isArray(parsed.ministries) && Array.isArray(parsed.procedures)) {
          const fallback = buildSeedState();
          this.applyState({
            ...fallback,
            ...parsed,
            // Non-destructive merge preserves Superadmin edits & newly added catalog procedures
            applicationTypes:
              Array.isArray(parsed.applicationTypes) && parsed.applicationTypes.length > 0
                ? parsed.applicationTypes
                : fallback.applicationTypes,
          });
          return;
        }
      }
    } catch (err) {
      console.warn('Base locale corrompue ou illisible, réinitialisation depuis les données initiales:', err);
    }
    const seed = buildSeedState();
    this.applyState(seed);
    this.persist();
  }

  persist(): void {
    this.lastSavedAt = nowTimestamp();
    const payload: PersistedState = {
      schemaVersion: 3,
      lastSavedAt: this.lastSavedAt,
      ministries: this.ministries,
      categories: this.categories,
      procedures: this.procedures,
      documents: this.documents,
      reports: this.reports,
      auditLogs: this.auditLogs,
      users: this.users,
      userCredentials: this.userCredentials,
      notifications: this.notifications,
      unansweredQueries: this.unansweredQueries,
      applicationTypes: this.applicationTypes,
      applications: this.applications,
      payments: this.payments,
      uploads: this.uploads,
      appointments: this.appointments,
      complaints: this.complaints,
      queueTickets: this.queueTickets,
      departments: this.departments,
      aiSettings: this.aiSettings,
    };
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_TEMP_PATH, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(DB_TEMP_PATH, DB_FILE_PATH);
    } catch (err) {
      console.error('Échec de sauvegarde atomique db.json:', err);
    }
    scheduleMysqlSync(this.getPersistableSnapshot());
  }

  getPersistableSnapshot(): MysqlSyncSnapshot {
    return {
      ministries: this.ministries,
      categories: this.categories,
      users: this.users,
      userCredentials: this.userCredentials,
      procedures: this.procedures,
      applicationTypes: this.applicationTypes,
      applications: this.applications,
      payments: this.payments,
      auditLogs: this.auditLogs,
      aiSettings: this.aiSettings,
    };
  }

  resetDemoDatabase(ctx: ActiveSessionContext): void {
    const seed = buildSeedState();
    this.applyState(seed);
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: 'all',
      action: 'Réinitialisation de la base de données',
      target: 'server/data/db.json',
      outcome: 'autorise',
    });
    this.persist();
  }

  getDatabaseStatus(): DatabaseStatus {
    let fileSizeBytes = 0;
    try {
      if (fs.existsSync(DB_FILE_PATH)) {
        fileSizeBytes = fs.statSync(DB_FILE_PATH).size;
      }
    } catch {
      fileSizeBytes = 0;
    }

    return {
      mode: 'mock_file_persisted',
      storagePath: 'server/data/db.json',
      lastSavedAt: this.lastSavedAt,
      fileSizeBytes,
      realDbReady: true,
      availableScripts: [
        {
          file: 'mysql_install.sql',
          engine: 'mysql',
          label: 'mysql_install.sql',
          description: 'Fichier SQL unique tout-en-un : crée ads_gov360, les 18 tables InnoDB et les données initiales (compatible phpMyAdmin, Workbench, XAMPP, CLI).',
        },
        {
          file: 'setup_mysql.sh',
          engine: 'mysql',
          label: 'setup_mysql.sh',
          description: 'Lanceur automatique exécutable pour Linux, macOS et Git Bash.',
        },
        {
          file: 'setup_mysql.bat',
          engine: 'mysql',
          label: 'setup_mysql.bat',
          description: 'Installateur Windows en un double-clic (XAMPP, WAMP, Laragon, MySQL).',
        },
        {
          file: 'schema.sql',
          engine: 'postgresql',
          label: 'schema.sql',
          description: 'Schéma PostgreSQL complet (18 tables, clés étrangères, index et triggers).',
        },
        {
          file: 'seed.sql',
          engine: 'postgresql',
          label: 'seed.sql',
          description: 'Données initiales idempotentes (ON CONFLICT DO NOTHING).',
        },
        {
          file: 'setup.sh',
          engine: 'postgresql',
          label: 'setup.sh',
          description: 'Script exécutable en une commande pour créer toute votre base PostgreSQL.',
        },
      ],
      tables: [
        { table: 'ministries', description: 'Ministères & espaces institutionnels', rowCount: this.ministries.length },
        { table: 'service_categories', description: 'Domaines de services publics', rowCount: this.categories.length },
        { table: 'procedures', description: 'Fiches catalogue publiques', rowCount: this.procedures.length },
        { table: 'documents', description: 'Base documentaire & classifications', rowCount: this.documents.length },
        { table: 'application_types', description: 'Formulaires en ligne & redevances', rowCount: this.applicationTypes.length },
        { table: 'applications', description: 'Demandes citoyennes enregistrées', rowCount: this.applications.length },
        { table: 'application_documents', description: 'Pièces téléversées & pré-analyses', rowCount: this.uploads.length },
        { table: 'payments', description: 'Règlements électroniques & quittances', rowCount: this.payments.length },
        { table: 'users', description: 'Comptes & rôles RBAC', rowCount: this.users.length },
        { table: 'reports', description: 'Signalements d’informations', rowCount: this.reports.length },
        { table: 'unanswered_queries', description: 'Questions sans source suffisante', rowCount: this.unansweredQueries.length },
        { table: 'audit_logs', description: 'Journal d’audit immuable', rowCount: this.auditLogs.length },
      ],
    };
  }

  toPublicUpload(record: StoredUploadRecord): UploadedDocumentFile {
    const { storageKey: _ignored, applicationId: _a, ministryId: _m, ...pub } = record;
    return pub;
  }

  registerUpload(record: StoredUploadRecord): UploadedDocumentFile {
    this.uploads.unshift(record);
    this.persist();
    return this.toPublicUpload(record);
  }

  hydrateApplication(app: CitizenApplication): CitizenApplication {
    const payment = this.payments.find(
      (p) => p.applicationId === app.id && p.status === 'confirme_demo'
    );
    const enrichedDocs = app.documentDeclarations.map((d) => {
      if (!d.fileId) return d;
      const found = this.uploads.find((u) => u.id === d.fileId);
      return found ? { ...d, uploadedFile: this.toPublicUpload(found) } : d;
    });

    const uploadedFiles = enrichedDocs
      .map((d) => d.uploadedFile)
      .filter((f): f is UploadedDocumentFile => Boolean(f));

    const analyzed = uploadedFiles.filter((f) => f.analysisStatus === 'analyse' && f.analysis);
    const aiGlobalScore =
      analyzed.length > 0
        ? Math.round(
            analyzed.reduce((acc, f) => {
              const a = f.analysis!;
              const avg = (a.legibilityScore + a.completenessScore) / 2;
              const penalty = !a.matchesExpectedType
                ? -45
                : a.recommendedVerdict === 'rejet_suggere'
                ? -30
                : a.recommendedVerdict === 'a_verifier'
                ? -10
                : 0;
              return acc + Math.max(0, Math.min(100, avg + penalty));
            }, 0) / analyzed.length
          )
        : undefined;

    const hasCriticalOrReject = uploadedFiles.some(
      (f) => f.analysis?.recommendedVerdict === 'rejet_suggere' || f.analysisStatus === 'erreur'
    );
    const aiGlobalStatus: CitizenApplication['aiGlobalStatus'] =
      uploadedFiles.length === 0
        ? 'incomplete'
        : hasCriticalOrReject || (typeof aiGlobalScore === 'number' && aiGlobalScore < 65)
        ? 'alerte_detectee'
        : 'pret_pour_revue';

    const humanDocsValidatedCount = uploadedFiles.filter(
      (f) => f.humanValidationStatus === 'valide_humain'
    ).length;

    return {
      ...app,
      documentDeclarations: enrichedDocs,
      aiGlobalScore,
      aiGlobalStatus,
      humanDocsValidatedCount,
      ...(payment ? { payment, paymentId: payment.id } : {}),
    };
  }

  linkUploadsToApplication(app: CitizenApplication): void {
    for (const d of app.documentDeclarations) {
      if (!d.fileId) continue;
      const found = this.uploads.find((u) => u.id === d.fileId);
      if (found) {
        found.applicationId = app.id;
        found.ministryId = app.ministryId;
      }
    }
    this.persist();
  }

  updateUploadAnalysis(
    fileId: string,
    result:
      | { ok: true; analysis: DocumentAnalysisResult }
      | { ok: false; error: string }
  ): StoredUploadRecord | null {
    const rec = this.uploads.find((u) => u.id === fileId);
    if (!rec) return null;
    if (result.ok) {
      rec.analysisStatus = 'analyse';
      rec.analysis = result.analysis;
      rec.analysisError = undefined;
    } else {
      rec.analysisStatus = 'erreur';
      rec.analysisError = result.error;
    }
    // Always preserve mandatory human validation gate on re-analysis
    if (!rec.humanValidationStatus) {
      rec.humanValidationStatus = 'en_attente';
    }
    this.persist();
    return rec;
  }

  validateApplicationDocumentHuman(params: {
    applicationId: string;
    docId: string;
    decision: DocumentHumanStatus;
    note?: string;
    ctx: ActiveSessionContext;
  }): CitizenApplication {
    const app = this.applications.find((a) => a.id === params.applicationId);
    if (!app) {
      throw new Error('Demande introuvable.');
    }
    const decl = app.documentDeclarations.find((d) => d.docId === params.docId);
    if (!decl || !decl.fileId) {
      throw new Error('Aucune pièce téléversée pour ce justificatif.');
    }
    const upload = this.uploads.find((u) => u.id === decl.fileId);
    if (!upload) {
      throw new Error('Fichier justificatif introuvable.');
    }
    const cleanNote = (params.note || '').trim().slice(0, 400);
    if (params.decision === 'refuse_humain' && !cleanNote) {
      throw new Error('Un motif explicite est obligatoire pour refuser une pièce justificative.');
    }

    const ts = nowTimestamp();
    upload.humanValidationStatus = params.decision;
    upload.humanValidatedBy = params.ctx.userName;
    upload.humanValidatedAt = ts;
    upload.humanValidationNote = cleanNote || undefined;

    app.updatedAt = ts;
    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: app.status,
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      note:
        params.decision === 'valide_humain'
          ? `Pièce validée par le service : « ${decl.label} ».${cleanNote ? ` (${cleanNote})` : ''}`
          : `Pièce refusée par le service : « ${decl.label} » — ${cleanNote}`,
    });

    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action:
        params.decision === 'valide_humain'
          ? 'Validation pièce justificative'
          : 'Refus pièce justificative',
      target: `${app.referenceCode} / ${decl.docId}`,
      outcome: 'autorise',
    });

    this.addNotification({
      title:
        params.decision === 'valide_humain'
          ? 'Pièce justificative validée'
          : 'Pièce justificative refusée',
      message: `${app.referenceCode} — « ${decl.label} » ${
        params.decision === 'valide_humain' ? 'validée' : 'refusée'
      } par ${params.ctx.userName}.`,
      severity: params.decision === 'valide_humain' ? 'success' : 'warning',
      targetView: params.decision === 'valide_humain' ? 'admin' : 'demandes',
      ministryId: app.ministryId,
      audienceRoles: ['citoyen', 'validateur', 'admin_ministeriel', 'superadmin'],
      referenceCode: app.referenceCode,
    });

    this.persist();
    return this.hydrateApplication(app);
  }

  createApplication(params: {
    type: ApplicationType;
    applicant: CitizenApplication['applicant'];
    criteriaAnswers: Record<string, string | boolean>;
    documentDeclarations: CitizenApplication['documentDeclarations'];
    ctx: ActiveSessionContext;
    isDraft?: boolean;
    region?: string;
    dataConsentAccepted?: boolean;
    honorDeclarationAccepted?: boolean;
  }): CitizenApplication {
    const ts = nowTimestamp();
    const id = `app-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    let referenceCode = generateReferenceCode();
    while (this.applications.some((a) => a.referenceCode === referenceCode)) {
      referenceCode = generateReferenceCode();
    }

    const requiresPayment = params.type.demoFeeAmountXof > 0;
    const initialStatus: ApplicationStatus = params.isDraft
      ? 'brouillon'
      : requiresPayment
      ? 'paiement_en_attente'
      : 'soumise';

    const initialNote = params.isDraft
      ? 'Brouillon de pré-demande enregistré par le citoyen.'
      : requiresPayment
      ? 'Demande créée en ligne — en attente de règlement de la redevance.'
      : 'Pré-demande soumise — en attente de prise en charge et de confirmation des frais éventuels par l’administration compétente.';

    const appRecord: CitizenApplication = {
      id,
      referenceCode,
      typeId: params.type.id,
      typeCode: params.type.code,
      typeTitle: params.type.title,
      ministryId: params.type.ministryId,
      ministryName: params.type.ministryName,
      competentService: params.type.competentService,
      coManagingMinistryIds: params.type.coManagingMinistryIds,
      coManagingMinistryNames: params.type.coManagingMinistryNames,
      status: initialStatus,
      applicant: params.applicant,
      criteriaAnswers: params.criteriaAnswers,
      documentDeclarations: params.documentDeclarations,
      // Canonical fee computed strictly server-side
      feeAmountXof: params.type.demoFeeAmountXof,
      currency: 'XOF',
      createdAt: ts,
      updatedAt: ts,
      region: params.region || 'Niamey',
      dataConsentAccepted: Boolean(params.dataConsentAccepted ?? true),
      honorDeclarationAccepted: Boolean(params.honorDeclarationAccepted ?? false),
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: ts,
          status: initialStatus,
          actorName: params.applicant.fullName,
          actorRole: params.ctx.role,
          note: initialNote,
        },
      ],
      workflowSteps: (() => {
        const templates =
          params.type.workflowSteps && params.type.workflowSteps.length > 0
            ? params.type.workflowSteps
            : DEFAULT_WORKFLOW_TEMPLATES[params.type.id];
        return templates ? instantiateWorkflowSteps(templates) : undefined;
      })(),
      dataOrigin: 'demo',
    };

    this.applications.unshift(appRecord);
    this.linkUploadsToApplication(appRecord);
    this.logAudit({
      actorName: params.applicant.fullName,
      actorRole: params.ctx.role,
      ministryId: params.type.ministryId,
      action: `Dépôt demande citoyenne (${params.type.code})`,
      target: referenceCode,
      outcome: 'autorise',
    });
    const targetMinistries = new Set<string>([
      params.type.ministryId,
      ...(params.type.coManagingMinistryIds || []),
    ]);
    for (const minId of targetMinistries) {
      this.addNotification({
        title:
          minId === params.type.ministryId
            ? 'Nouvelle demande enregistrée'
            : 'Demande interministérielle (co-gestion)',
        message: `${referenceCode} (${params.type.shortTitle}) — en attente de règlement.`,
        severity: 'info',
        targetView: 'admin',
        ministryId: minId,
        audienceRoles: ['validateur', 'admin_ministeriel', 'superadmin'],
        referenceCode,
      });
    }
    this.persist();
    return this.hydrateApplication(appRecord);
  }

  recordDemoPayment(params: {
    applicationId: string;
    method: PaymentMethod;
    payerIdentifier: string;
    idempotencyKey: string;
    ctx: ActiveSessionContext;
  }): { payment: ApplicationPayment; application: CitizenApplication; duplicate: boolean } {
    const app = this.applications.find((a) => a.id === params.applicationId);
    if (!app) {
      throw new Error('Demande introuvable.');
    }

    // Idempotency check
    const existingByKey = this.payments.find(
      (p) => p.idempotencyKey === params.idempotencyKey && p.applicationId === app.id
    );
    if (existingByKey) {
      return { payment: existingByKey, application: this.hydrateApplication(app), duplicate: true };
    }

    // Prevent double payment
    const existingConfirmed = this.payments.find(
      (p) => p.applicationId === app.id && p.status === 'confirme_demo'
    );
    if (existingConfirmed) {
      return { payment: existingConfirmed, application: this.hydrateApplication(app), duplicate: true };
    }

    if (app.status !== 'paiement_en_attente') {
      throw new Error(`Paiement impossible : le dossier est au statut « ${app.status} ».`);
    }

    // Canonical amount always derived from server record
    const amountXof = app.feeAmountXof;
    const rawId = params.payerIdentifier.replace(/\s+/g, '');
    const masked =
      params.method === 'carte_bancaire'
        ? `•••• ${rawId.slice(-4)}`
        : rawId.length > 4
        ? `${rawId.slice(0, 4)} •••• ${rawId.slice(-2)}`
        : rawId;

    const ts = nowTimestamp();
    const receiptNumber = generateReceiptNumber();
    const signed = signPaymentReceipt({
      receiptNumber,
      referenceCode: app.referenceCode,
      amountXof,
      currency: 'XOF',
      paidAt: ts,
      method: params.method,
    });
    const payment: ApplicationPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      receiptNumber,
      applicationId: app.id,
      referenceCode: app.referenceCode,
      amountXof,
      currency: 'XOF',
      method: params.method,
      payerPhoneOrCardLast4: masked,
      status: 'confirme_demo',
      idempotencyKey: params.idempotencyKey,
      paidAt: ts,
      isDemoTransaction: true,
      note: 'Quittance électronique signée et horodatée par la plateforme ADS GOV360.',
      verificationCode: signed.verificationCode,
      receiptSignature: signed.signature,
      gatewayRef: `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      reconciled: false,
    };

    this.payments.unshift(payment);
    app.paymentId = payment.id;
    app.status = 'payee_demo';
    app.updatedAt = ts;
    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: 'payee_demo',
      actorName: 'Passerelle de paiement',
      actorRole: params.ctx.role,
      note: `Règlement électronique confirmé (${amountXof.toLocaleString('fr-FR')} FCFA) — Quittance ${payment.receiptNumber} · Code de contrôle ${signed.verificationCode}.`,
    });

    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action: `Règlement confirmé (${params.method})`,
      target: `${app.referenceCode} / ${payment.receiptNumber}`,
      outcome: 'autorise',
    });
    this.addNotification({
      title: 'Quittance électronique délivrée',
      message: `${payment.receiptNumber} (${amountXof.toLocaleString('fr-FR')} FCFA) pour le dossier ${app.referenceCode}.`,
      severity: 'success',
      targetView: 'demandes',
      ministryId: app.ministryId,
      audienceRoles: ['citoyen', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin'],
      referenceCode: app.referenceCode,
    });
    this.persist();
    return { payment, application: this.hydrateApplication(app), duplicate: false };
  }

  submitCitizenComplement(params: {
    applicationId: string;
    responseNote: string;
    ctx: ActiveSessionContext;
  }): CitizenApplication | null {
    const app = this.applications.find((a) => a.id === params.applicationId);
    if (!app) return null;
    if (app.status !== 'complement_requis') {
      throw new Error("Aucun complément n'est actuellement attendu pour cette demande.");
    }
    const ts = nowTimestamp();
    app.citizenComplementResponse = params.responseNote.slice(0, 800);
    app.status = 'en_instruction';
    app.updatedAt = ts;
    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: 'en_instruction',
      actorName: app.applicant.fullName,
      actorRole: params.ctx.role,
      note: `Complément transmis par le demandeur : ${app.citizenComplementResponse}`,
    });
    this.logAudit({
      actorName: app.applicant.fullName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action: 'Transmission complément citoyen',
      target: app.referenceCode,
      outcome: 'autorise',
    });
    this.persist();
    return this.hydrateApplication(app);
  }

  transitionApplicationStatus(params: {
    applicationId: string;
    targetStatus: ApplicationStatus;
    note?: string;
    ctx: ActiveSessionContext;
  }): CitizenApplication {
    const app = this.applications.find((a) => a.id === params.applicationId);
    if (!app) {
      throw new Error('Demande introuvable.');
    }
    const allowed = ALLOWED_APPLICATION_TRANSITIONS[app.status] || [];
    if (!allowed.includes(params.targetStatus)) {
      throw new Error(
        `Transition non autorisée de « ${app.status} » vers « ${params.targetStatus} ».`
      );
    }
    const cleanNote = (params.note || '').trim().slice(0, 600);
    if (
      (params.targetStatus === 'rejetee' || params.targetStatus === 'complement_requis') &&
      !cleanNote
    ) {
      throw new Error('Un motif explicite est obligatoire pour cette décision.');
    }

    const ts = nowTimestamp();
    app.status = params.targetStatus;
    app.updatedAt = ts;
    if (params.targetStatus === 'complement_requis') {
      app.complementRequestNote = cleanNote;
    } else if (
      params.targetStatus === 'rejetee' ||
      params.targetStatus === 'approuvee' ||
      params.targetStatus === 'prete_au_retrait'
    ) {
      app.decisionNote = cleanNote || 'Décision enregistrée par le service habilité.';
    }

    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: params.targetStatus,
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      note: cleanNote || `Statut mis à jour vers ${params.targetStatus}.`,
    });

    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action: `Instruction demande → ${params.targetStatus}`,
      target: app.referenceCode,
      outcome: 'autorise',
    });
    this.persist();
    this.addNotification({
      title: `Dossier mis à jour : ${params.targetStatus.replace(/_/g, ' ')}`,
      message: `${app.referenceCode} (${app.typeTitle})${cleanNote ? ` — ${cleanNote}` : ''}`,
      severity:
        params.targetStatus === 'rejetee'
          ? 'alert'
          : params.targetStatus === 'complement_requis'
          ? 'warning'
          : 'success',
      targetView: 'demandes',
      ministryId: app.ministryId,
      audienceRoles: ['citoyen', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin'],
      referenceCode: app.referenceCode,
    });
    return this.hydrateApplication(app);
  }

  // Safe public projection (never leaks passwordHash)
  toPublicUser(user: PlatformUser): PlatformUser {
    return {
      ...user,
      hasPassword: Boolean(this.userCredentials[user.id]),
    };
  }

  isSuperadminClaimed(): boolean {
    const supers = this.users.filter((u) => u.role === 'superadmin');
    return supers.some((u) => Boolean(this.userCredentials[u.id]));
  }

  addNotification(
    entry: Omit<PlatformNotification, 'id' | 'timestamp' | 'read'>
  ): PlatformNotification {
    const item: PlatformNotification = {
      id: `ntf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      timestamp: nowTimestamp(),
      read: false,
      ...entry,
    };
    this.notifications.unshift(item);
    if (this.notifications.length > 120) {
      this.notifications.pop();
    }
    this.persist();
    return item;
  }

  getVisibleNotifications(ctx: ActiveSessionContext): PlatformNotification[] {
    return this.notifications.filter((n) => {
      if (!n.audienceRoles.includes(ctx.role)) return false;
      if (ctx.role === 'citoyen') {
        // Citizens only ever see public citizen-audience notifications (never internal ministry notices)
        return n.ministryId === 'all';
      }
      if (!ctx.authenticated) {
        return false;
      }
      if (ctx.role === 'superadmin' || ctx.role === 'decideur' || n.ministryId === 'all') {
        return true;
      }
      return n.ministryId === ctx.ministryId;
    });
  }

  markNotificationRead(id: string): PlatformNotification | null {
    const found = this.notifications.find((n) => n.id === id);
    if (!found) return null;
    found.read = true;
    this.persist();
    return found;
  }

  markAllNotificationsRead(ctx: ActiveSessionContext): number {
    const visible = this.getVisibleNotifications(ctx);
    let count = 0;
    for (const n of visible) {
      if (!n.read) {
        n.read = true;
        count += 1;
      }
    }
    this.persist();
    return count;
  }

  verifyPaymentReceipt(
    receiptNumber: string,
    verificationCode?: string
  ): ReceiptVerificationResult {
    const normalized = receiptNumber.trim().toUpperCase();
    const payment = this.payments.find(
      (p) => p.receiptNumber.toUpperCase() === normalized
    );
    if (!payment) {
      return {
        authentic: false,
        receiptNumber: normalized,
        message: 'Aucune quittance enregistrée sous ce numéro dans le registre ADS GOV360.',
      };
    }
    const app = this.applications.find((a) => a.id === payment.applicationId);
    const hasCode = Boolean(verificationCode && verificationCode.trim().length > 0);
    if (hasCode) {
      const ok = verifyPaymentReceiptCode(
        {
          receiptNumber: payment.receiptNumber,
          referenceCode: payment.referenceCode,
          amountXof: payment.amountXof,
          currency: payment.currency,
          paidAt: payment.paidAt,
          method: payment.method,
        },
        payment.verificationCode,
        verificationCode!
      );
      if (!ok) {
        return {
          authentic: false,
          receiptNumber: payment.receiptNumber,
          message: 'Le code de contrôle saisi ne correspond pas à la signature de cette quittance.',
        };
      }
    }
    return {
      authentic: true,
      receiptNumber: payment.receiptNumber,
      referenceCode: payment.referenceCode,
      typeTitle: app?.typeTitle,
      ministryName: app?.ministryName,
      amountXof: payment.amountXof,
      currency: payment.currency,
      method: payment.method,
      paidAt: payment.paidAt,
      reconciled: Boolean(payment.reconciled),
      message: hasCode
        ? 'Quittance authentique et signature cryptographique vérifiée.'
        : 'Quittance présente au registre. Saisissez le code de contrôle (VRF-XXXX-XXXX) pour vérifier la signature.',
    };
  }

  reconcilePayments(
    ctx: ActiveSessionContext,
    markReconciled = false
  ): PaymentReconciliationReport {
    const ts = nowTimestamp();
    const methodLabels: Record<PaymentMethod, string> = {
      mynita: 'MyNita',
      amanata: 'AmanaTa',
      carte_bancaire: 'Carte Bancaire (GIM-UEMOA)',
    };

    const discrepancies: PaymentReconciliationReport['discrepancies'] = [];
    const seenKeys = new Set<string>();
    const methodAgg = new Map<PaymentMethod, { count: number; amountXof: number }>();
    const ministryAgg = new Map<string, { name: string; count: number; amountXof: number }>();

    let confirmedCount = 0;
    let reconciledCount = 0;
    let totalConfirmedXof = 0;

    for (const p of this.payments) {
      if (seenKeys.has(p.idempotencyKey)) {
        discrepancies.push({
          paymentId: p.id,
          receiptNumber: p.receiptNumber,
          referenceCode: p.referenceCode,
          issue: 'Clé d’idempotence dupliquée détectée.',
        });
      }
      seenKeys.add(p.idempotencyKey);

      const app = this.applications.find((a) => a.id === p.applicationId);
      if (!app) {
        discrepancies.push({
          paymentId: p.id,
          receiptNumber: p.receiptNumber,
          referenceCode: p.referenceCode,
          issue: 'Transaction orpheline : dossier administratif introuvable.',
        });
      } else if (p.amountXof !== app.feeAmountXof) {
        discrepancies.push({
          paymentId: p.id,
          receiptNumber: p.receiptNumber,
          referenceCode: p.referenceCode,
          issue: `Écart de montant : encaissé ${p.amountXof} FCFA vs attendu ${app.feeAmountXof} FCFA.`,
        });
      }

      if (p.status === 'confirme_demo') {
        confirmedCount += 1;
        totalConfirmedXof += p.amountXof;
        if (markReconciled && !p.reconciled && discrepancies.every((d) => d.paymentId !== p.id)) {
          p.reconciled = true;
          p.reconciledAt = ts;
          p.reconciledBy = ctx.userName;
        }
        if (p.reconciled) {
          reconciledCount += 1;
        }

        const mEntry = methodAgg.get(p.method) || { count: 0, amountXof: 0 };
        mEntry.count += 1;
        mEntry.amountXof += p.amountXof;
        methodAgg.set(p.method, mEntry);

        if (app) {
          const minEntry = ministryAgg.get(app.ministryId) || {
            name: app.ministryName,
            count: 0,
            amountXof: 0,
          };
          minEntry.count += 1;
          minEntry.amountXof += p.amountXof;
          ministryAgg.set(app.ministryId, minEntry);
        }
      }
    }

    const pendingApps = this.applications.filter((a) => a.status === 'paiement_en_attente');
    const pendingExpectedXof = pendingApps.reduce((sum, a) => sum + a.feeAmountXof, 0);

    if (markReconciled) {
      this.logAudit({
        actorName: ctx.userName,
        actorRole: ctx.role,
        ministryId: 'all',
        action: 'Rapprochement financier exécuté',
        target: `${reconciledCount}/${confirmedCount} quittances rapprochées · ${totalConfirmedXof.toLocaleString('fr-FR')} FCFA`,
        outcome: 'autorise',
      });
      this.persist();
    }

    return {
      checkedAt: ts,
      totalTransactions: this.payments.length,
      confirmedCount,
      reconciledCount,
      unreconciledCount: confirmedCount - reconciledCount,
      totalConfirmedXof,
      pendingApplicationsCount: pendingApps.length,
      pendingExpectedXof,
      discrepancies,
      byMethod: Array.from(methodAgg.entries()).map(([method, v]) => ({
        method,
        label: methodLabels[method],
        count: v.count,
        amountXof: v.amountXof,
      })),
      byMinistry: Array.from(ministryAgg.entries()).map(([ministryId, v]) => ({
        ministryId,
        ministryName: v.name,
        count: v.count,
        amountXof: v.amountXof,
      })),
    };
  }

  verifyAuditIntegrity(): AuditVerificationResult {
    const res = verifyAuditChain(this.auditLogs);
    return {
      ...res,
      checkedAt: nowTimestamp(),
    };
  }

  logAudit(entry: Omit<AuditEntry, 'id' | 'timestamp' | 'prevHash' | 'entryHash'>): void {
    const timestamp = nowTimestamp();
    const prevHash = this.auditLogs[0]?.entryHash || 'GENESIS';
    const baseEntry: AuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      prevHash,
      ...entry,
    };
    baseEntry.entryHash = computeAuditHash(baseEntry, prevHash);
    this.auditLogs.unshift(baseEntry);
    if (this.auditLogs.length > 300) {
      this.auditLogs.pop();
    }
    this.persist();
  }

  recordUnansweredQuery(params: {
    question: string;
    role: UserRole;
    language: LanguageCode;
  }): void {
    const trimmed = params.question.trim().slice(0, 220);
    if (!trimmed) return;
    this.unansweredQueries.unshift({
      id: `uq-${Date.now()}`,
      question: trimmed,
      timestamp: nowTimestamp().slice(0, 16),
      role: params.role,
      language: params.language,
      status: 'a_documenter',
    });
    if (this.unansweredQueries.length > 50) {
      this.unansweredQueries.pop();
    }
    this.persist();
  }

  getSourcesRegistry(): SourceRegistryItem[] {
    const procSources: SourceRegistryItem[] = this.procedures.map((p) => ({
      id: p.id,
      uid: p.code,
      title: p.title,
      sourceType: 'procedure',
      ministryName: p.ministryName,
      classification: 'public',
      validationStatus: 'publie',
      reliabilityStatus: p.reliabilityStatus,
      lastVerifiedAt: p.lastVerifiedAt,
      dataOrigin: p.dataOrigin,
    }));
    const docSources: SourceRegistryItem[] = this.documents.map((d) => ({
      id: d.id,
      uid: d.uid,
      title: d.title,
      sourceType: 'document',
      ministryName: d.ministryName,
      classification: d.classification,
      validationStatus: d.validationStatus,
      reliabilityStatus: d.reliabilityStatus,
      lastVerifiedAt: d.updatedAt,
      dataOrigin: d.dataOrigin,
    }));
    return [...procSources, ...docSources];
  }

  getIntelligenceOverview(
    ctx: ActiveSessionContext,
    period: PeriodFilter = 'all'
  ): IntelligenceOverview {
    const baseDocs =
      ctx.role === 'superadmin' || ctx.role === 'decideur'
        ? this.documents
        : this.documents.filter((d) => d.ministryId === ctx.ministryId);
    const baseApps =
      ctx.role === 'superadmin' || ctx.role === 'decideur'
        ? this.applications
        : this.applications.filter(
            (a) =>
              a.ministryId === ctx.ministryId ||
              Boolean(a.coManagingMinistryIds?.includes(ctx.ministryId))
          );

    const scopedDocs = baseDocs.filter((d) => isWithinPeriod(d.updatedAt, period));
    const scopedApps = baseApps.filter((a) => isWithinPeriod(a.createdAt, period));
    const scopedProcs = this.procedures.filter((p) =>
      isWithinPeriod(p.lastVerifiedAt, period)
    );
    const scopedReports = this.reports.filter((r) =>
      isWithinPeriod(r.createdAt, period)
    );
    const scopedAudit = this.auditLogs.filter((a) =>
      isWithinPeriod(a.timestamp, period)
    );
    const scopedUnanswered = this.unansweredQueries.filter((u) =>
      isWithinPeriod(u.timestamp, period)
    );

    const scopedAppIds = new Set(scopedApps.map((a) => a.id));
    const scopedPayments = this.payments.filter(
      (p) => p.status === 'confirme_demo' && scopedAppIds.has(p.applicationId)
    );
    const scopedUploads = this.uploads.filter(
      (u) => !u.applicationId || scopedAppIds.has(u.applicationId)
    );

    const methodLabels: Record<PaymentMethod, string> = {
      mynita: 'MyNita',
      amanata: 'AmanaTa',
      carte_bancaire: 'Carte Bancaire',
    };

    const byPaymentMethod = (Object.keys(methodLabels) as PaymentMethod[]).map((method) => {
      const items = scopedPayments.filter((p) => p.method === method);
      return {
        method,
        label: methodLabels[method],
        count: items.length,
        amountXof: items.reduce((s, p) => s + p.amountXof, 0),
      };
    });

    const byMinistry = this.ministries.map((m) => {
      const mDocs = scopedDocs.filter((d) => d.ministryId === m.id);
      const mApps = scopedApps.filter((a) => a.ministryId === m.id);
      const mAppIds = new Set(mApps.map((a) => a.id));
      const mRevenue = scopedPayments
        .filter((p) => mAppIds.has(p.applicationId))
        .reduce((s, p) => s + p.amountXof, 0);
      const publishedDocs = mDocs.filter((d) => d.validationStatus === 'publie').length;
      const pendingDocs = mDocs.filter(
        (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
      ).length;
      const outdatedDocs = mDocs.filter((d) => d.reliabilityStatus === 'outdated').length;
      const coveragePct =
        mDocs.length > 0 ? Math.round((publishedDocs / mDocs.length) * 100) : 0;
      return {
        ministryId: m.id,
        acronym: m.acronym,
        name: m.name,
        totalDocs: mDocs.length,
        publishedDocs,
        pendingDocs,
        outdatedDocs,
        coveragePct,
        appsTotal: mApps.length,
        appsApproved: mApps.filter(
          (a) => a.status === 'approuvee' || a.status === 'prete_au_retrait'
        ).length,
        revenueXof: mRevenue,
      };
    });

    const reliabilityLabels: Record<string, string> = {
      official_verified: 'Officielle validée',
      unverified_demo: 'Référentiel à confirmer',
      outdated: 'Ancienne / à re-vérifier',
      unavailable: 'Indisponible',
    };

    const classLabels: Record<ClassificationLevel, string> = {
      public: 'Public',
      interne: 'Interne',
      confidentiel: 'Confidentiel',
      acces_restreint: 'Accès restreint',
    };

    const byReliability = (
      ['official_verified', 'unverified_demo', 'outdated', 'unavailable'] as const
    ).map((status) => ({
      status,
      label: reliabilityLabels[status],
      count:
        scopedDocs.filter((d) => d.reliabilityStatus === status).length +
        scopedProcs.filter((p) => p.reliabilityStatus === status).length,
    }));

    const byClassification = (
      ['public', 'interne', 'confidentiel', 'acces_restreint'] as const
    ).map((level) => ({
      level,
      label: classLabels[level],
      count: scopedDocs.filter((d) => d.classification === level).length,
    }));

    const applicationsApproved = scopedApps.filter(
      (a) => a.status === 'approuvee' || a.status === 'prete_au_retrait'
    ).length;
    const applicationsInProgress = scopedApps.filter(
      (a) => a.status === 'payee_demo' || a.status === 'en_instruction'
    ).length;
    const applicationsComplement = scopedApps.filter(
      (a) => a.status === 'complement_requis'
    ).length;
    const applicationsRejected = scopedApps.filter((a) => a.status === 'rejetee').length;
    const decidedCount = applicationsApproved + applicationsRejected;
    const approvalRatePct =
      decidedCount > 0 ? Math.round((applicationsApproved / decidedCount) * 100) : 100;
    const totalRevenueXof = scopedPayments.reduce((s, p) => s + p.amountXof, 0);
    const pendingRevenueXof = scopedApps
      .filter((a) => a.status === 'paiement_en_attente')
      .reduce((s, a) => s + a.feeAmountXof, 0);

    // Real average elapsed hours between creation and last update on processed dossiers
    const elapsedHoursList: number[] = [];
    for (const a of scopedApps) {
      if (a.status === 'paiement_en_attente') continue;
      const t0 = new Date(a.createdAt.replace(' ', 'T')).getTime();
      const t1 = new Date(a.updatedAt.replace(' ', 'T')).getTime();
      if (!Number.isNaN(t0) && !Number.isNaN(t1) && t1 >= t0) {
        elapsedHoursList.push((t1 - t0) / 3600000);
      }
    }
    const avgProcessingHours =
      elapsedHoursList.length > 0
        ? Math.round(
            (elapsedHoursList.reduce((s, v) => s + v, 0) / elapsedHoursList.length) * 10
          ) / 10
        : null;

    const emptyCats = this.categories.filter(
      (cat) => !this.procedures.some((p) => p.categoryId === cat.id)
    );

    const informationGaps = [
      ...this.procedures
        .filter((p) => p.reliabilityStatus === 'outdated')
        .map((p) => ({
          id: `gap-p-${p.id}`,
          category: 'Fraîcheur réglementaire',
          issue: `Procédure "${p.title}" non re-vérifiée depuis le ${p.lastVerifiedAt}`,
          priority: 'haute' as const,
          ministryName: p.ministryName,
        })),
      {
        id: 'gap-cost-official',
        category: 'Validation tarifaire',
        issue:
          'Rattachement des décrets tarifaires et références budgétaires à consolider par ministère.',
        priority: 'haute' as const,
        ministryName: 'Transverse (tous ministères)',
      },
      ...(emptyCats.length > 0
        ? [
            {
              id: 'gap-cats-empty',
              category: 'Couverture sectorielle',
              issue: `${emptyCats.length} domaine(s) sans fiche détaillée : ${emptyCats
                .map((c) => c.label)
                .join(', ')}.`,
              priority: 'moyenne' as const,
              ministryName: 'Ministères sectoriels',
            },
          ]
        : []),
      {
        id: 'gap-lang-nat',
        category: 'Langues nationales',
        issue:
          'Glossaires nationaux Haoussa, Zarma, Kanouri et Tamasheq en cours de consolidation.',
        priority: 'moyenne' as const,
        ministryName: 'Transverse (tous ministères)',
      },
    ];

    return {
      period,
      totals: {
        procedures: scopedProcs.length,
        documents: scopedDocs.length,
        publishedPublic: scopedDocs.filter(
          (d) => d.classification === 'public' && d.validationStatus === 'publie'
        ).length,
        pendingValidation: scopedDocs.filter(
          (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
        ).length,
        outdatedItems:
          scopedDocs.filter((d) => d.reliabilityStatus === 'outdated').length +
          scopedProcs.filter((p) => p.reliabilityStatus === 'outdated').length,
        openReports: scopedReports.filter((r) => r.status !== 'resolu').length,
        confidentialProtected: scopedDocs.filter(
          (d) =>
            d.classification === 'confidentiel' || d.classification === 'acces_restreint'
        ).length,
        unansweredCount: scopedUnanswered.length,
        applicationsTotal: scopedApps.length,
        applicationsApproved,
        applicationsInProgress,
        applicationsComplement,
        applicationsRejected,
        approvalRatePct,
        totalRevenueXof,
        paidTransactionsCount: scopedPayments.length,
        pendingRevenueXof,
        documentsAnalyzedCount: scopedUploads.filter((u) => u.analysisStatus === 'analyse').length,
        documentsValidatedCount: scopedUploads.filter(
          (u) => u.humanValidationStatus === 'valide_humain'
        ).length,
        documentsRefusedCount: scopedUploads.filter(
          (u) => u.humanValidationStatus === 'refuse_humain'
        ).length,
        avgProcessingHours,
        unreadNotificationsCount: this.getVisibleNotifications(ctx).filter((n) => !n.read).length,
      },
      byMinistry,
      byPaymentMethod,
      byReliability,
      byClassification,
      unansweredQueries: scopedUnanswered,
      openReports: scopedReports.filter((r) => r.status !== 'resolu'),
      informationGaps,
      recentAudit: scopedAudit.slice(0, 12),
    };
  }

  transitionDocument(
    id: string,
    targetStatus: ValidationStatus,
    ctx: ActiveSessionContext,
    rejectionReason?: string
  ): GovDocument | null {
    const doc = this.documents.find((d) => d.id === id);
    if (!doc) return null;
    doc.validationStatus = targetStatus;
    doc.updatedAt = new Date().toISOString().slice(0, 10);
    if (targetStatus === 'valide' || targetStatus === 'publie') {
      doc.validatedBy = ctx.userName;
      doc.rejectionReason = undefined;
      if (targetStatus === 'publie') {
        doc.publishedAt = doc.updatedAt;
      }
    }
    if (targetStatus === 'rejete' && rejectionReason) {
      doc.rejectionReason = rejectionReason;
    }
    this.persist();
    return doc;
  }

  // ===========================================================================
  // NATIONAL CATALOG MANAGEMENT, AGENT ASSIGNMENT & TRANSVERSAL SERVICES
  // ===========================================================================

  assignApplication(params: {
    applicationId: string;
    assigneeUserId: string;
    ctx: ActiveSessionContext;
  }): CitizenApplication {
    const app = this.applications.find((a) => a.id === params.applicationId);
    if (!app) throw new Error('Demande introuvable.');
    const assignee = this.users.find((u) => u.id === params.assigneeUserId && u.active);
    if (!assignee) throw new Error('Agent introuvable ou inactif.');
    const allowedMinistries = new Set([app.ministryId, ...(app.coManagingMinistryIds || [])]);
    if (
      assignee.role !== 'superadmin' &&
      assignee.ministryId !== 'all' &&
      !allowedMinistries.has(assignee.ministryId)
    ) {
      throw new Error("Isolation ministérielle : cet agent n'appartient pas au ministère compétent.");
    }
    const ts = nowTimestamp();
    app.assignedToUserId = assignee.id;
    app.assignedToName = assignee.fullName;
    app.updatedAt = ts;
    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: app.status,
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      note: `Dossier affecté à ${assignee.fullName} (${assignee.role}).`,
    });
    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action: 'Affectation dossier à un agent',
      target: `${app.referenceCode} -> ${assignee.email}`,
      outcome: 'autorise',
    });
    this.persist();
    return this.hydrateApplication(app);
  }

  upsertApplicationType(item: ApplicationType, ctx: ActiveSessionContext): ApplicationType {
    const idx = this.applicationTypes.findIndex((t) => t.id === item.id);
    const saved: ApplicationType = {
      ...item,
      active: item.active !== undefined ? item.active : true,
      dataOrigin: 'demo',
    };
    if (idx >= 0) {
      this.applicationTypes[idx] = saved;
    } else {
      this.applicationTypes.push(saved);
    }
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: saved.ministryId,
      action: idx >= 0 ? 'Mise à jour démarche catalogue' : 'Ajout démarche catalogue',
      target: `${saved.code} — ${saved.title}`,
      outcome: 'autorise',
    });
    this.persist();
    return saved;
  }

  createAppointment(input: {
    ministryId: string;
    serviceName: string;
    region: string;
    citizenName: string;
    citizenEmail: string;
    citizenPhone: string;
    purpose: string;
    date: string;
    slot: string;
  }): CitizenAppointment {
    const ministry = this.ministries.find((m) => m.id === input.ministryId);
    const ts = nowTimestamp();
    const ref = `RDV-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    const record: CitizenAppointment = {
      id: `rdv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      referenceCode: ref,
      ministryId: input.ministryId,
      ministryName: ministry?.name || 'Administration compétente',
      serviceName: input.serviceName,
      region: input.region,
      citizenName: input.citizenName,
      citizenEmail: input.citizenEmail.toLowerCase(),
      citizenPhone: input.citizenPhone,
      purpose: input.purpose,
      date: input.date,
      slot: input.slot,
      status: 'en_attente',
      createdAt: ts,
    };
    this.appointments.unshift(record);
    this.addNotification({
      title: 'Nouvelle demande de rendez-vous',
      message: `${ref} — ${input.citizenName} (${input.date} · ${input.slot}).`,
      severity: 'info',
      targetView: 'admin',
      ministryId: input.ministryId,
      audienceRoles: ['validateur', 'admin_ministeriel', 'superadmin'],
      referenceCode: ref,
    });
    this.persist();
    return record;
  }

  updateAppointmentStatus(
    id: string,
    status: AppointmentStatus,
    adminNote: string | undefined,
    ctx: ActiveSessionContext
  ): CitizenAppointment {
    const rec = this.appointments.find((r) => r.id === id);
    if (!rec) throw new Error('Rendez-vous introuvable.');
    rec.status = status;
    if (adminNote !== undefined) rec.adminNote = adminNote;
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: rec.ministryId,
      action: `Mise à jour rendez-vous (${status})`,
      target: rec.referenceCode,
      outcome: 'autorise',
    });
    this.persist();
    return rec;
  }

  createComplaint(input: {
    ministryId: string;
    applicationRef?: string;
    category: CitizenComplaint['category'];
    subject: string;
    description: string;
    citizenName: string;
    citizenEmail: string;
  }): CitizenComplaint {
    const ministry = this.ministries.find((m) => m.id === input.ministryId);
    const ts = nowTimestamp();
    const ref = `REC-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    const record: CitizenComplaint = {
      id: `rec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      referenceCode: ref,
      ministryId: input.ministryId,
      ministryName: ministry?.name || 'Administration compétente',
      applicationRef: input.applicationRef,
      category: input.category,
      subject: input.subject,
      description: input.description,
      citizenName: input.citizenName,
      citizenEmail: input.citizenEmail.toLowerCase(),
      status: 'nouvelle',
      createdAt: ts,
      updatedAt: ts,
    };
    this.complaints.unshift(record);
    this.addNotification({
      title: 'Nouvelle réclamation citoyenne',
      message: `${ref} — ${input.subject}.`,
      severity: 'warning',
      targetView: 'admin',
      ministryId: input.ministryId,
      audienceRoles: ['validateur', 'admin_ministeriel', 'superadmin'],
      referenceCode: ref,
    });
    this.persist();
    return record;
  }

  respondComplaint(
    id: string,
    status: ComplaintStatus,
    adminResponse: string,
    ctx: ActiveSessionContext
  ): CitizenComplaint {
    const rec = this.complaints.find((c) => c.id === id);
    if (!rec) throw new Error('Réclamation introuvable.');
    rec.status = status;
    rec.adminResponse = adminResponse;
    rec.updatedAt = nowTimestamp();
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: rec.ministryId,
      action: `Traitement réclamation (${status})`,
      target: rec.referenceCode,
      outcome: 'autorise',
    });
    this.persist();
    return rec;
  }

  createQueueTicket(input: {
    ministryId: string;
    serviceName: string;
    region: string;
    citizenName: string;
    citizenEmail: string;
  }): QueueTicket {
    const ministry = this.ministries.find((m) => m.id === input.ministryId);
    const activeAhead = this.queueTickets.filter(
      (t) =>
        t.ministryId === input.ministryId &&
        t.region === input.region &&
        (t.status === 'en_attente' || t.status === 'appele')
    ).length;
    const seq = String(activeAhead + 1).padStart(3, '0');
    const acronym = (ministry?.acronym || 'SRV').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase();
    const record: QueueTicket = {
      id: `tkt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ticketCode: `${acronym}-${seq}`,
      ministryId: input.ministryId,
      ministryName: ministry?.name || 'Administration compétente',
      serviceName: input.serviceName,
      region: input.region,
      citizenName: input.citizenName,
      citizenEmail: input.citizenEmail.toLowerCase(),
      position: activeAhead + 1,
      estimatedWaitMin: (activeAhead + 1) * 12,
      status: 'en_attente',
      createdAt: nowTimestamp(),
    };
    this.queueTickets.unshift(record);
    this.persist();
    return record;
  }

  updateQueueTicketStatus(
    id: string,
    status: QueueTicketStatus,
    ctx: ActiveSessionContext
  ): QueueTicket {
    const rec = this.queueTickets.find((t) => t.id === id);
    if (!rec) throw new Error('Ticket introuvable.');
    rec.status = status;
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: rec.ministryId,
      action: `Mise à jour file d'attente (${status})`,
      target: rec.ticketCode,
      outcome: 'autorise',
    });
    this.persist();
    return rec;
  }

  upsertDepartment(
    dept: Omit<MinistryDepartment, 'id' | 'createdAt'> & { id?: string },
    ctx: ActiveSessionContext
  ): MinistryDepartment {
    const id = dept.id || `dept-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const existing = this.departments.find((d) => d.id === id);
    const saved: MinistryDepartment = {
      id,
      ministryId: dept.ministryId,
      name: dept.name,
      acronym: dept.acronym,
      region: dept.region,
      headName: dept.headName,
      active: dept.active,
      createdAt: existing?.createdAt || nowTimestamp(),
    };
    if (existing) {
      Object.assign(existing, saved);
    } else {
      this.departments.push(saved);
    }
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: saved.ministryId,
      action: existing ? 'Modification direction/service' : 'Création direction/service',
      target: `${saved.acronym} — ${saved.name}`,
      outcome: 'autorise',
    });
    this.persist();
    return saved;
  }

  deleteDepartment(id: string, ctx: ActiveSessionContext): boolean {
    const idx = this.departments.findIndex((d) => d.id === id);
    if (idx < 0) return false;
    const [removed] = this.departments.splice(idx, 1);
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: removed.ministryId,
      action: 'Suppression direction/service',
      target: `${removed.acronym} — ${removed.name}`,
      outcome: 'autorise',
    });
    this.persist();
    return true;
  }

  getObservatoryOverview(): ObservatoryOverview {
    const apps = this.applications;
    const approved = apps.filter(
      (a) => a.status === 'approuvee' || a.status === 'prete_au_retrait' || a.status === 'cloturee'
    );
    const rejected = apps.filter((a) => a.status === 'rejetee');
    const inProgress = apps.filter(
      (a) =>
        a.status !== 'approuvee' &&
        a.status !== 'prete_au_retrait' &&
        a.status !== 'rejetee' &&
        a.status !== 'cloturee' &&
        a.status !== 'brouillon'
    );

    const byMinistry = this.ministries.map((m) => {
      const mProcs = this.applicationTypes.filter((t) => t.ministryId === m.id && t.active !== false);
      const mApps = apps.filter((a) => a.ministryId === m.id);
      const mAppd = mApps.filter(
        (a) => a.status === 'approuvee' || a.status === 'prete_au_retrait' || a.status === 'cloturee'
      ).length;
      const mRej = mApps.filter((a) => a.status === 'rejetee').length;
      const decided = mAppd + mRej;
      return {
        ministryId: m.id,
        acronym: m.acronym,
        name: m.name,
        proceduresCount: mProcs.length,
        applicationsTotal: mApps.length,
        applicationsApproved: mAppd,
        applicationsRejected: mRej,
        approvalRatePct: decided > 0 ? Math.round((mAppd / decided) * 100) : 0,
      };
    });

    const regionCounts = new Map<string, number>();
    for (const a of apps) {
      const reg = a.region || 'Niamey';
      regionCounts.set(reg, (regionCounts.get(reg) || 0) + 1);
    }

    const byDomain = NATIONAL_CATALOG_DOMAINS.map((d) => {
      const dTypes = this.applicationTypes.filter((t) => t.domainKey === d.key && t.active !== false);
      const typeIds = new Set(dTypes.map((t) => t.id));
      const count = apps.filter((a) => typeIds.has(a.typeId)).length;
      return {
        domainKey: d.key,
        label: d.shortLabel,
        proceduresCount: dTypes.length,
        applicationsCount: count,
      };
    });

    const processedDurations = approved
      .map((a) => {
        const start = new Date(a.createdAt.replace(' ', 'T')).getTime();
        const end = new Date(a.updatedAt.replace(' ', 'T')).getTime();
        return Number.isFinite(start) && Number.isFinite(end) && end >= start
          ? (end - start) / 3600000
          : null;
      })
      .filter((x): x is number => x !== null);
    const avgProcessingHours =
      processedDurations.length > 0
        ? Math.round((processedDurations.reduce((s, v) => s + v, 0) / processedDurations.length) * 10) / 10
        : null;

    return {
      generatedAt: nowTimestamp(),
      totals: {
        catalogProcedures: this.applicationTypes.length,
        activeProcedures: this.applicationTypes.filter((t) => t.active !== false).length,
        applicationsTotal: apps.length,
        applicationsInProgress: inProgress.length,
        applicationsApproved: approved.length,
        applicationsRejected: rejected.length,
        avgProcessingHours,
        appointmentsTotal: this.appointments.length,
        complaintsTotal: this.complaints.length,
        complaintsResolved: this.complaints.filter(
          (c) => c.status === 'repondue' || c.status === 'cloturee'
        ).length,
        queueTicketsActive: this.queueTickets.filter(
          (t) => t.status === 'en_attente' || t.status === 'appele'
        ).length,
      },
      byMinistry,
      byRegion: Array.from(regionCounts.entries())
        .map(([region, count]) => ({ region, count }))
        .sort((a, b) => b.count - a.count),
      byDomain,
    };
  }
}

export const store = new Gov360Store();
