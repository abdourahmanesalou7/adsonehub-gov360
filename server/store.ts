import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActiveSessionContext,
  ApplicationPayment,
  ApplicationStatus,
  ApplicationType,
  AuditEntry,
  CitizenApplication,
  ClassificationLevel,
  ContentReport,
  DatabaseStatus,
  DocumentAnalysisResult,
  DocumentHumanStatus,
  GovDocument,
  IntelligenceOverview,
  LanguageCode,
  Ministry,
  PaymentMethod,
  PeriodFilter,
  PlatformUser,
  Procedure,
  ServiceCategory,
  SourceRegistryItem,
  UnansweredQuery,
  UploadedDocumentFile,
  UserRole,
  ValidationStatus,
} from '../src/types/domain.ts';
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
  unansweredQueries: UnansweredQuery[];
  applicationTypes: ApplicationType[];
  applications: CitizenApplication[];
  payments: ApplicationPayment[];
  uploads: StoredUploadRecord[];
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
}

function buildSeedState(): PersistedState {
  return {
    schemaVersion: 2,
    lastSavedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    ministries: structuredClone(SEED_MINISTRIES),
    categories: structuredClone(SERVICE_CATEGORIES),
    procedures: structuredClone(SEED_PROCEDURES),
    documents: structuredClone(SEED_DOCUMENTS),
    reports: structuredClone(SEED_REPORTS),
    auditLogs: structuredClone(SEED_AUDIT),
    users: structuredClone(SEED_USERS),
    unansweredQueries: [],
    applicationTypes: structuredClone(SEED_APPLICATION_TYPES),
    applications: structuredClone(SEED_APPLICATIONS),
    payments: structuredClone(SEED_PAYMENTS),
    uploads: [],
    aiSettings: {
      strictGrounding: true,
      requireHumanValidationForPublic: true,
      outdatedThresholdDays: 365,
      activeModel: 'gemini-helium',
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
  paiement_en_attente: ['payee_demo', 'rejetee'],
  payee_demo: ['en_instruction', 'complement_requis', 'rejetee'],
  en_instruction: ['complement_requis', 'approuvee', 'prete_au_retrait', 'rejetee'],
  complement_requis: ['en_instruction', 'rejetee'],
  approuvee: ['prete_au_retrait', 'rejetee'],
  prete_au_retrait: [],
  rejetee: [],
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
  return `QUITT-DEMO-${new Date().getFullYear()}-${num}`;
}

class Gov360Store {
  ministries: Ministry[] = [];
  categories: ServiceCategory[] = [];
  procedures: Procedure[] = [];
  documents: GovDocument[] = [];
  reports: ContentReport[] = [];
  auditLogs: AuditEntry[] = [];
  users: PlatformUser[] = [];
  unansweredQueries: UnansweredQuery[] = [];
  applicationTypes: ApplicationType[] = [];
  applications: CitizenApplication[] = [];
  payments: ApplicationPayment[] = [];
  uploads: StoredUploadRecord[] = [];
  lastSavedAt = nowTimestamp();
  aiSettings = {
    strictGrounding: true,
    requireHumanValidationForPublic: true,
    outdatedThresholdDays: 365,
    activeModel: 'gemini-helium',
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
    this.unansweredQueries = state.unansweredQueries || [];
    this.applicationTypes =
      state.applicationTypes && state.applicationTypes.length > 0
        ? state.applicationTypes
        : structuredClone(SEED_APPLICATION_TYPES);
    this.applications = state.applications || structuredClone(SEED_APPLICATIONS);
    this.payments = state.payments || structuredClone(SEED_PAYMENTS);
    this.uploads = state.uploads || [];
    this.aiSettings = state.aiSettings || this.aiSettings;
    this.lastSavedAt = state.lastSavedAt || nowTimestamp();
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
            applicationTypes: fallback.applicationTypes, // always keep canonical catalog synchronized
          });
          return;
        }
      }
    } catch (err) {
      console.warn('Base fictive corrompue ou illisible, réinitialisation depuis les données initiales:', err);
    }
    const seed = buildSeedState();
    this.applyState(seed);
    this.persist();
  }

  persist(): void {
    this.lastSavedAt = nowTimestamp();
    const payload: PersistedState = {
      schemaVersion: 2,
      lastSavedAt: this.lastSavedAt,
      ministries: this.ministries,
      categories: this.categories,
      procedures: this.procedures,
      documents: this.documents,
      reports: this.reports,
      auditLogs: this.auditLogs,
      users: this.users,
      unansweredQueries: this.unansweredQueries,
      applicationTypes: this.applicationTypes,
      applications: this.applications,
      payments: this.payments,
      uploads: this.uploads,
      aiSettings: this.aiSettings,
    };
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_TEMP_PATH, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(DB_TEMP_PATH, DB_FILE_PATH);
    } catch (err) {
      console.error('Échec de sauvegarde atomique db.json:', err);
    }
  }

  resetDemoDatabase(ctx: ActiveSessionContext): void {
    const seed = buildSeedState();
    this.applyState(seed);
    this.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: 'all',
      action: 'Réinitialisation base de données fictive',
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
        { table: 'application_types', description: 'Formulaires en ligne & tarifs démo', rowCount: this.applicationTypes.length },
        { table: 'applications', description: 'Demandes citoyennes enregistrées', rowCount: this.applications.length },
        { table: 'application_documents', description: 'Pièces téléversées & analyses IA', rowCount: this.uploads.length },
        { table: 'payments', description: 'Paiements simulés & quittances', rowCount: this.payments.length },
        { table: 'users', description: 'Comptes & rôles RBAC', rowCount: this.users.length },
        { table: 'reports', description: 'Signalements d’informations', rowCount: this.reports.length },
        { table: 'unanswered_queries', description: 'Questions IA sans source suffisante', rowCount: this.unansweredQueries.length },
        { table: 'audit_logs', description: 'Journal d’audit immuable (démo)', rowCount: this.auditLogs.length },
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
          ? `Pièce validée humainement : « ${decl.label} ».${cleanNote ? ` (${cleanNote})` : ''}`
          : `Pièce refusée humainement : « ${decl.label} » — ${cleanNote}`,
    });

    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action:
        params.decision === 'valide_humain'
          ? 'Validation humaine pièce justificative'
          : 'Refus humain pièce justificative',
      target: `${app.referenceCode} / ${decl.docId}`,
      outcome: 'autorise',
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
  }): CitizenApplication {
    const ts = nowTimestamp();
    const id = `app-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    let referenceCode = generateReferenceCode();
    while (this.applications.some((a) => a.referenceCode === referenceCode)) {
      referenceCode = generateReferenceCode();
    }

    const appRecord: CitizenApplication = {
      id,
      referenceCode,
      typeId: params.type.id,
      typeCode: params.type.code,
      typeTitle: params.type.title,
      ministryId: params.type.ministryId,
      ministryName: params.type.ministryName,
      status: 'paiement_en_attente',
      applicant: params.applicant,
      criteriaAnswers: params.criteriaAnswers,
      documentDeclarations: params.documentDeclarations,
      // Canonical fee computed strictly server-side
      feeAmountXof: params.type.demoFeeAmountXof,
      currency: 'XOF',
      createdAt: ts,
      updatedAt: ts,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: ts,
          status: 'paiement_en_attente',
          actorName: params.applicant.fullName,
          actorRole: params.ctx.role,
          note: 'Demande créée en ligne — en attente de paiement simulé (démonstration).',
        },
      ],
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
      params.method === 'carte_bancaire_demo'
        ? `•••• ${rawId.slice(-4)}`
        : rawId.length > 4
        ? `${rawId.slice(0, 4)} •••• ${rawId.slice(-2)}`
        : rawId;

    const ts = nowTimestamp();
    const payment: ApplicationPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      receiptNumber: generateReceiptNumber(),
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
      note: 'Paiement simulé dans un environnement de démonstration — aucun prélèvement réel.',
    };

    this.payments.unshift(payment);
    app.paymentId = payment.id;
    app.status = 'payee_demo';
    app.updatedAt = ts;
    app.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: ts,
      status: 'payee_demo',
      actorName: 'Passerelle de démonstration',
      actorRole: params.ctx.role,
      note: `Paiement simulé confirmé (${amountXof.toLocaleString('fr-FR')} FCFA) — Reçu ${payment.receiptNumber}.`,
    });

    this.logAudit({
      actorName: params.ctx.userName,
      actorRole: params.ctx.role,
      ministryId: app.ministryId,
      action: `Paiement démo confirmé (${params.method})`,
      target: `${app.referenceCode} / ${payment.receiptNumber}`,
      outcome: 'autorise',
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
      app.decisionNote = cleanNote || 'Décision enregistrée par le service habilité (démo).';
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
    return this.hydrateApplication(app);
  }

  logAudit(entry: Omit<AuditEntry, 'id' | 'timestamp'>): void {
    const timestamp = nowTimestamp();
    this.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      ...entry,
    });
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

    const scopedDocs = baseDocs.filter((d) => isWithinPeriod(d.updatedAt, period));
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

    const byMinistry = this.ministries.map((m) => {
      const mDocs = scopedDocs.filter((d) => d.ministryId === m.id);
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
      };
    });

    const reliabilityLabels: Record<string, string> = {
      official_verified: 'Officielle validée',
      unverified_demo: 'Démonstration / à valider',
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
          'Les coûts officiels vérifiés et références budgétaires ne sont pas encore rattachés aux fiches.',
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
          'Glossaires officiels Haoussa, Zarma, Kanouri et Tamasheq en attente de validation linguistique.',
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
      },
      byMinistry,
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
}

export const store = new Gov360Store();
