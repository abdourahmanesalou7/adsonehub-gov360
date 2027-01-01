import type {
  ActiveSessionContext,
  ApplicationPayment,
  ApplicationStatus,
  ApplicationType,
  AppointmentStatus,
  AssistantStructuredResponse,
  AuditEntry,
  AuditVerificationResult,
  AuthStatusResponse,
  CatalogDomainMeta,
  CitationItem,
  CitizenApplication,
  CitizenAppointment,
  CitizenComplaint,
  ClassificationLevel,
  ComplaintStatus,
  ContentReport,
  DatabaseStatus,
  DocumentHumanStatus,
  EmailDispatchStatus,
  ExecutiveAiBrief,
  GovDocument,
  GovDocumentOriginalPdf,
  IntelligenceOverview,
  IssuanceWorkflowStepTemplate,
  IssuedDocumentVerificationResult,
  IssuedOfficialDocument,
  LanguageCode,
  Ministry,
  MinistryDepartment,
  MinistryWebPortalInfo,
  ObservatoryOverview,
  PaymentMethod,
  PaymentProviderConfig,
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
  UploadedDocumentFile,
  UserRole,
  ValidationStatus,
} from '../types/domain';

// In-memory Bearer session token (never persisted to localStorage / sessionStorage)
let inMemorySessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

function buildAuthHeaders(_ctx?: ActiveSessionContext): Record<string, string> {
  const headers: Record<string, string> = {};
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  }
  return headers;
}

function buildHeaders(ctx: ActiveSessionContext): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...buildAuthHeaders(ctx),
  };
}

async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  retries = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, init);
      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        attempt < retries
      ) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
    }
  }
  const msg = lastError instanceof Error ? lastError.message : '';
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    throw new Error(
      'Impossible de joindre le serveur ADS GOV360 pour le moment (redémarrage ou connexion interrompue). Cliquez sur « Réessayer » dans quelques secondes.'
    );
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Connexion au serveur interrompue.');
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Erreur serveur (${res.status})`);
  }
  return data as T;
}

export async function fetchMeta(): Promise<{
  ministries: Ministry[];
  categories: ServiceCategory[];
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
}> {
  const res = await fetchWithRetry('/api/meta', { cache: 'no-store' });
  return handleJson(res);
}

export async function fetchProcedures(params: {
  q?: string;
  categoryId?: string;
  ministryId?: string;
  status?: string;
}): Promise<{ procedures: Procedure[]; total: number }> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.categoryId) sp.set('categoryId', params.categoryId);
  if (params.ministryId) sp.set('ministryId', params.ministryId);
  if (params.status) sp.set('status', params.status);
  const qs = sp.toString();
  const res = await fetchWithRetry(qs ? `/api/procedures?${qs}` : '/api/procedures', {
    cache: 'no-store',
  });
  return handleJson(res);
}

export class AssistantApiError extends Error {
  suggestedDocuments?: CitationItem[];
  suggestedWebSources?: CitationItem[];
  constructor(
    message: string,
    suggestedDocuments?: CitationItem[],
    suggestedWebSources?: CitationItem[]
  ) {
    super(message);
    this.name = 'AssistantApiError';
    this.suggestedDocuments = suggestedDocuments;
    this.suggestedWebSources = suggestedWebSources;
  }
}

export async function fetchOfficialMinistryPortals(): Promise<{
  portals: MinistryWebPortalInfo[];
}> {
  const res = await fetchWithRetry('/api/assistant/sources', { cache: 'no-store' });
  return handleJson(res);
}

export async function fetchPublicDocuments(params?: {
  q?: string;
  docType?: string;
  ministryId?: string;
  categoryId?: string;
}): Promise<{ documents: (GovDocument & { downloadUrl: string })[]; total: number }> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.docType && params.docType !== 'all') sp.set('docType', params.docType);
  if (params?.ministryId && params.ministryId !== 'all') sp.set('ministryId', params.ministryId);
  if (params?.categoryId && params.categoryId !== 'all') sp.set('categoryId', params.categoryId);
  const qs = sp.toString();
  const res = await fetchWithRetry(
    qs ? `/api/public/documents?${qs}` : '/api/public/documents',
    { cache: 'no-store' }
  );
  return handleJson(res);
}

export function buildPublicDocumentUrl(docId: string, download = false): string {
  const base = `/api/public/documents/${encodeURIComponent(docId)}/download`;
  return download ? `${base}?download=1` : base;
}

export async function askAssistant(
  ctx: ActiveSessionContext,
  payload: {
    question: string;
    mode: 'standard' | 'simplified' | 'compare';
    language: LanguageCode;
    history: { role: 'user' | 'assistant'; text: string }[];
    includeWebSearch?: boolean;
  }
): Promise<AssistantStructuredResponse> {
  const res = await fetch('/api/assistant/ask', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AssistantApiError(
      data?.error || `Erreur serveur (${res.status})`,
      Array.isArray(data?.suggestedDocuments) ? data.suggestedDocuments : undefined,
      Array.isArray(data?.suggestedWebSources) ? data.suggestedWebSources : undefined
    );
  }
  return data as AssistantStructuredResponse;
}

export async function fetchAdminDocuments(
  ctx: ActiveSessionContext,
  ministryFilter?: string
): Promise<{
  documents: GovDocument[];
  blockedByRbacCount: number;
  activeContext: ActiveSessionContext;
}> {
  const q = ministryFilter ? `?ministryId=${encodeURIComponent(ministryFilter)}` : '';
  const res = await fetch(`/api/admin/documents${q}`, {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function attemptReadDocument(
  ctx: ActiveSessionContext,
  docId: string
): Promise<{ document: GovDocument }> {
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}`, {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function classifyDocumentAi(
  ctx: ActiveSessionContext,
  payload: { title: string; excerpt: string }
): Promise<{
  suggestedCategoryId: string;
  suggestedDocType: GovDocument['docType'];
  suggestedClassification: ClassificationLevel;
  suggestedSummary: string;
  rationale: string;
}> {
  const res = await fetch('/api/admin/classify', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function uploadGovDocumentPdf(
  ctx: ActiveSessionContext,
  payload: { originalName: string; base64Data: string }
): Promise<{
  originalPdf: GovDocumentOriginalPdf;
  extractedText: string;
  suggestedTitle: string;
}> {
  const res = await fetch('/api/admin/documents/upload-pdf', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchAdminDocumentBlobUrl(
  ctx: ActiveSessionContext,
  docId: string,
  download = false
): Promise<{ blobUrl: string; filename: string }> {
  const q = download ? '?download=1' : '';
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}/file${q}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Impossible d'ouvrir le PDF (${res.status})`);
  }
  const cd = res.headers.get('content-disposition') || '';
  const m = cd.match(/filename="?([^";]+)"?/i);
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    filename: m?.[1] || 'acte_officiel.pdf',
  };
}

export async function createAdminDocument(
  ctx: ActiveSessionContext,
  payload: {
    title: string;
    summary: string;
    content: string;
    categoryId: string;
    docType: GovDocument['docType'];
    classification: ClassificationLevel;
    sourceReference?: string;
    ministryId?: string;
    originalPdf?: GovDocumentOriginalPdf;
  }
): Promise<{ document: GovDocument }> {
  const res = await fetch('/api/admin/documents', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateDocumentWorkflow(
  ctx: ActiveSessionContext,
  docId: string,
  status: ValidationStatus,
  reason?: string
): Promise<{ document: GovDocument }> {
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}/workflow`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ status, reason }),
  });
  return handleJson(res);
}

export async function fetchReports(
  ctx?: ActiveSessionContext
): Promise<{ reports: ContentReport[] }> {
  const res = await fetch('/api/reports', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function submitReport(
  ctx: ActiveSessionContext,
  payload: {
    targetType: ContentReport['targetType'];
    targetId: string;
    targetTitle: string;
    reason: ContentReport['reason'];
    comment: string;
  }
): Promise<{ report: ContentReport }> {
  const res = await fetch('/api/reports', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function resolveReport(
  ctx: ActiveSessionContext,
  reportId: string,
  status: ContentReport['status']
): Promise<{ report: ContentReport }> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ status }),
  });
  return handleJson(res);
}

export async function fetchIntelligenceOverview(
  ctx: ActiveSessionContext,
  period: PeriodFilter = 'all'
): Promise<IntelligenceOverview> {
  const res = await fetch(`/api/intelligence/overview?period=${encodeURIComponent(period)}`, {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function updateAdminDocument(
  ctx: ActiveSessionContext,
  docId: string,
  payload: Partial<{
    title: string;
    summary: string;
    content: string;
    sourceReference: string;
    categoryId: string;
    docType: GovDocument['docType'];
    classification: ClassificationLevel;
    originalPdf: GovDocumentOriginalPdf | null;
  }>
): Promise<{ document: GovDocument }> {
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchAdminUsers(
  ctx: ActiveSessionContext
): Promise<{ users: PlatformUser[] }> {
  const res = await fetch('/api/admin/users', {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function createAdminUser(
  ctx: ActiveSessionContext,
  payload: {
    fullName: string;
    email: string;
    role: UserRole;
    ministryId?: string;
    password?: string;
    generateTempPassword?: boolean;
  }
): Promise<{ user: PlatformUser; temporaryPassword?: string }> {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateAdminUser(
  ctx: ActiveSessionContext,
  userId: string,
  payload: { active?: boolean; role?: UserRole; ministryId?: string }
): Promise<{ user: PlatformUser }> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchSourcesRegistry(
  ctx: ActiveSessionContext
): Promise<{ sources: SourceRegistryItem[] }> {
  const res = await fetch('/api/superadmin/sources', {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function createMinistry(
  ctx: ActiveSessionContext,
  payload: {
    name: string;
    acronym: string;
    sector?: string;
    description?: string;
    address?: string;
  }
): Promise<{ ministry: Ministry }> {
  const res = await fetch('/api/superadmin/ministries', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchAdminAuditLogs(
  ctx: ActiveSessionContext
): Promise<{ logs: AuditEntry[] }> {
  const res = await fetch('/api/admin/audit', {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function fetchAuditLogs(
  ctx: ActiveSessionContext
): Promise<{ logs: AuditEntry[] }> {
  const res = await fetch('/api/superadmin/audit', {
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function updateAiSettings(
  ctx: ActiveSessionContext,
  payload: {
    strictGrounding?: boolean;
    requireHumanValidationForPublic?: boolean;
    outdatedThresholdDays?: number;
  }
): Promise<{
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
}> {
  const res = await fetch('/api/superadmin/ai-settings', {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

// Citizen Applications & Demo Payments
export async function fetchApplicationTypes(): Promise<{ types: ApplicationType[] }> {
  const res = await fetchWithRetry('/api/application-types', { cache: 'no-store' });
  return handleJson(res);
}

export async function fetchApplications(
  ctx: ActiveSessionContext,
  params?: { status?: string; typeId?: string; q?: string; refs?: string[] }
): Promise<{
  applications: CitizenApplication[];
  total: number;
  activeContext: ActiveSessionContext;
}> {
  const sp = new URLSearchParams();
  if (params?.status) sp.set('status', params.status);
  if (params?.typeId) sp.set('typeId', params.typeId);
  if (params?.q) sp.set('q', params.q);
  if (params?.refs && params.refs.length > 0) sp.set('refs', params.refs.join(','));
  const qs = sp.toString();
  const res = await fetchWithRetry(
    qs ? `/api/applications?${qs}` : '/api/applications',
    {
      headers: buildAuthHeaders(ctx),
      cache: 'no-store',
    }
  );
  return handleJson(res);
}

export async function trackApplicationByCode(
  referenceCode: string,
  email?: string
): Promise<{ application: Partial<CitizenApplication> & { referenceCode: string; status: ApplicationStatus; typeTitle: string; ministryName: string; feeAmountXof: number; currency: 'XOF'; createdAt: string; updatedAt: string; timeline: CitizenApplication['timeline'] }; verifiedOwner: boolean }> {
  const q = email ? `?email=${encodeURIComponent(email)}` : '';
  const res = await fetchWithRetry(
    `/api/applications/track/${encodeURIComponent(referenceCode.trim())}${q}`,
    { cache: 'no-store' }
  );
  return handleJson(res);
}

export async function createApplication(
  ctx: ActiveSessionContext,
  payload: {
    typeId: string;
    applicant: CitizenApplication['applicant'];
    criteriaAnswers: Record<string, string | boolean>;
    documentDeclarations: {
      docId: string;
      provided: boolean;
      referenceNumber: string;
      fileId?: string;
    }[];
    isDraft?: boolean;
    region?: string;
    dataConsentAccepted?: boolean;
    honorDeclarationAccepted?: boolean;
  }
): Promise<{ application: CitizenApplication }> {
  const res = await fetch('/api/applications', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export function buildUploadPreviewUrl(
  _ctx: ActiveSessionContext,
  fileId: string,
  options?: { email?: string; previewToken?: string }
): string {
  const sp = new URLSearchParams();
  if (options?.email) sp.set('email', options.email);
  if (options?.previewToken) sp.set('pt', options.previewToken);
  const qs = sp.toString();
  const base = `/api/uploads/${encodeURIComponent(fileId)}`;
  return qs ? `${base}?${qs}` : base;
}

export async function fetchUploadBlobUrl(
  ctx: ActiveSessionContext,
  fileId: string
): Promise<{ blobUrl: string; contentType: string }> {
  const res = await fetch(`/api/uploads/${encodeURIComponent(fileId)}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Accès refusé au justificatif (${res.status})`);
  }
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    contentType: res.headers.get('content-type') || blob.type,
  };
}

export async function uploadAndAnalyzeDocument(
  ctx: ActiveSessionContext,
  payload: {
    typeId: string;
    docId: string;
    originalName: string;
    mimeType: string;
    base64Data: string;
    applicant?: {
      fullName?: string;
      birthDate?: string;
      birthPlace?: string;
      idNumber?: string;
    };
  }
): Promise<{ file: UploadedDocumentFile }> {
  const res = await fetch('/api/uploads/analyze', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function replaceApplicationDocument(
  ctx: ActiveSessionContext,
  applicationId: string,
  docId: string,
  payload: {
    originalName: string;
    mimeType: string;
    base64Data: string;
    ownerEmail?: string;
  }
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(docId)}/upload`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify(payload),
    }
  );
  return handleJson(res);
}

export async function reanalyzeApplicationDocument(
  ctx: ActiveSessionContext,
  applicationId: string,
  docId: string,
  ownerEmail?: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(docId)}/reanalyze`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: ownerEmail ? JSON.stringify({ ownerEmail }) : undefined,
    }
  );
  return handleJson(res);
}

export async function validateApplicationDocumentHuman(
  ctx: ActiveSessionContext,
  applicationId: string,
  docId: string,
  decision: DocumentHumanStatus,
  note?: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(docId)}/validate`,
    {
      method: 'PATCH',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ decision, note }),
    }
  );
  return handleJson(res);
}

export async function payApplicationDemo(
  ctx: ActiveSessionContext,
  applicationId: string,
  payload: {
    method: PaymentMethod;
    payerIdentifier: string;
    idempotencyKey: string;
  }
): Promise<{
  payment: ApplicationPayment;
  application: CitizenApplication;
  duplicate: boolean;
}> {
  const res = await fetch(`/api/applications/${encodeURIComponent(applicationId)}/pay`, {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function submitApplicationComplement(
  ctx: ActiveSessionContext,
  applicationId: string,
  responseNote: string,
  ownerEmail?: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/complement`,
    {
      method: 'PATCH',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ responseNote, ...(ownerEmail ? { ownerEmail } : {}) }),
    }
  );
  return handleJson(res);
}

export async function updateApplicationStatus(
  ctx: ActiveSessionContext,
  applicationId: string,
  status: ApplicationStatus,
  note?: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/status`,
    {
      method: 'PATCH',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ status, note }),
    }
  );
  return handleJson(res);
}

// Superadmin Database & SQL Bootstrap
export async function fetchDatabaseStatus(
  ctx: ActiveSessionContext
): Promise<DatabaseStatus> {
  const res = await fetchWithRetry('/api/superadmin/database/status', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function downloadDatabaseScript(
  ctx: ActiveSessionContext,
  file: 'mysql_install.sql' | 'setup_mysql.sh' | 'setup_mysql.bat' | 'schema.sql' | 'seed.sql' | 'setup.sh'
): Promise<string> {
  const res = await fetch(`/api/superadmin/database/export/${encodeURIComponent(file)}`, {
    headers: buildHeaders(ctx),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Téléchargement refusé (${res.status})`);
  }
  return res.text();
}

export async function resetDemoDatabase(
  ctx: ActiveSessionContext
): Promise<{ ok: boolean; status: DatabaseStatus }> {
  const res = await fetch('/api/superadmin/database/reset-demo', {
    method: 'POST',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

// Authentication & Password Security
export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const headers: Record<string, string> = {};
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  }
  const res = await fetchWithRetry('/api/auth/status', { headers, cache: 'no-store' });
  return handleJson(res);
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; expiresAt: string; user: PlatformUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ token: string; expiresAt: string; user: PlatformUser }>(res);
  setSessionToken(data.token);
  return data;
}

export async function registerCitizen(payload: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ token: string; expiresAt: string; user: PlatformUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ token: string; expiresAt: string; user: PlatformUser }>(res);
  setSessionToken(data.token);
  return data;
}

export async function bootstrapSuperadmin(payload: {
  password: string;
  fullName?: string;
  email?: string;
}): Promise<{ token: string; expiresAt: string; user: PlatformUser }> {
  const res = await fetch('/api/auth/bootstrap-superadmin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ token: string; expiresAt: string; user: PlatformUser }>(res);
  setSessionToken(data.token);
  return data;
}

export async function changeAccountPassword(
  ctx: ActiveSessionContext,
  payload: {
    userId?: string;
    currentPassword?: string;
    newPassword?: string;
    generateTempPassword?: boolean;
  }
): Promise<{ ok: boolean; user: PlatformUser; temporaryPassword?: string }> {
  const res = await fetch('/api/auth/password', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

// Audit Integrity
export async function verifyAuditChainApi(
  ctx: ActiveSessionContext
): Promise<AuditVerificationResult> {
  const res = await fetchWithRetry('/api/superadmin/audit/verify', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

// Persistent Notifications
export async function fetchNotifications(
  ctx: ActiveSessionContext
): Promise<{ notifications: PlatformNotification[]; unreadCount: number }> {
  const res = await fetchWithRetry('/api/notifications', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function markNotificationReadApi(
  ctx: ActiveSessionContext,
  id: string
): Promise<{ notification: PlatformNotification }> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function markAllNotificationsReadApi(
  ctx: ActiveSessionContext
): Promise<{ ok: boolean; updatedCount: number }> {
  const res = await fetch('/api/notifications/read-all', {
    method: 'POST',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

// Electronic Payments, Receipt Verification & Financial Reconciliation
export async function fetchPaymentProviders(): Promise<{ providers: PaymentProviderConfig[] }> {
  const res = await fetchWithRetry('/api/payments/providers', { cache: 'no-store' });
  return handleJson(res);
}

export async function verifyReceiptOnline(
  receiptNumber: string,
  verificationCode?: string
): Promise<ReceiptVerificationResult> {
  const q = verificationCode ? `?code=${encodeURIComponent(verificationCode.trim())}` : '';
  const res = await fetch(
    `/api/payments/verify/${encodeURIComponent(receiptNumber.trim())}${q}`,
    { cache: 'no-store' }
  );
  const data = await res.json().catch(() => ({}));
  if (typeof data?.authentic === 'boolean') {
    return data as ReceiptVerificationResult;
  }
  throw new Error(data?.error || 'Impossible de vérifier cette quittance.');
}

export async function fetchPaymentLedger(
  ctx: ActiveSessionContext
): Promise<{
  ledger: (ApplicationPayment & {
    ministryId: string;
    ministryName: string;
    typeTitle: string;
  })[];
}> {
  const res = await fetchWithRetry('/api/admin/payments/ledger', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function fetchPaymentReconciliation(
  ctx: ActiveSessionContext
): Promise<PaymentReconciliationReport> {
  const res = await fetchWithRetry('/api/admin/payments/reconcile', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function runPaymentReconciliation(
  ctx: ActiveSessionContext
): Promise<PaymentReconciliationReport> {
  const res = await fetch('/api/admin/payments/reconcile', {
    method: 'POST',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function downloadPaymentsCsv(ctx: ActiveSessionContext): Promise<string> {
  const res = await fetch('/api/admin/payments/export.csv', {
    headers: buildAuthHeaders(ctx),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Export refusé (${res.status})`);
  }
  return res.text();
}

// AI Executive Briefing
export async function generateExecutiveAiBrief(
  ctx: ActiveSessionContext,
  period: PeriodFilter
): Promise<{ brief: ExecutiveAiBrief }> {
  const res = await fetch('/api/intelligence/brief', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ period }),
  });
  return handleJson(res);
}

// Official Generated PDF Documents & Email Dispatch
export async function fetchEmailStatus(): Promise<EmailDispatchStatus> {
  const res = await fetch('/api/email/status', { cache: 'no-store' });
  return handleJson(res);
}

export async function generateIssuedDocument(
  ctx: ActiveSessionContext,
  applicationId: string,
  options?: { sendEmail?: boolean; email?: string }
): Promise<{ application: CitizenApplication; issuedDocument: IssuedOfficialDocument }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/issued-document/generate`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify(options || { sendEmail: true }),
    }
  );
  return handleJson(res);
}

export async function resendIssuedDocumentEmail(
  ctx: ActiveSessionContext,
  applicationId: string,
  email?: string
): Promise<{ application: CitizenApplication; issuedDocument: IssuedOfficialDocument }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/issued-document/send-email`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ email }),
    }
  );
  return handleJson(res);
}

export function buildIssuedDocumentUrl(
  applicationId: string,
  options?: {
    ctx?: ActiveSessionContext;
    email?: string;
    download?: boolean;
  }
): string {
  const sp = new URLSearchParams();
  if (options?.download) sp.set('download', '1');
  if (options?.email) sp.set('email', options.email);
  const qs = sp.toString();
  const base = `/api/applications/${encodeURIComponent(applicationId)}/issued-document/download`;
  return qs ? `${base}?${qs}` : base;
}

export async function fetchIssuedDocumentBlobUrl(
  ctx: ActiveSessionContext,
  applicationId: string,
  download = false
): Promise<{ blobUrl: string; filename: string }> {
  const q = download ? '?download=1' : '';
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/issued-document/download${q}`,
    {
      headers: buildAuthHeaders(ctx),
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Impossible d'ouvrir le document (${res.status})`);
  }
  const cd = res.headers.get('content-disposition') || '';
  const m = cd.match(/filename="?([^";]+)"?/i);
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    filename: m?.[1] || 'document_officiel.pdf',
  };
}

export async function verifyIssuedDocument(
  verificationCode: string
): Promise<IssuedDocumentVerificationResult> {
  const res = await fetch(
    `/api/issued-documents/verify/${encodeURIComponent(verificationCode.trim())}`,
    { cache: 'no-store' }
  );
  const data = await res.json().catch(() => ({}));
  if (typeof data?.authentic === 'boolean') {
    return data as IssuedDocumentVerificationResult;
  }
  throw new Error(data?.error || 'Impossible de vérifier ce code de document.');
}

// =============================================================================
// MINISTRIES SIGNATORIES, DIGITAL SIGNATURES & MULTI-STEP WORKFLOWS
// =============================================================================

export interface MinistrySignatoryItem {
  id: string;
  code: string;
  acronym: string;
  name: string;
  ministerName: string;
  ministerTitle: string;
  hasMinisterSignature: boolean;
  ministerSignatureUpdatedAt?: string;
  ministerSignatureDataUrl?: string;
  directorName: string;
  directorTitle: string;
  hasDirectorSignature: boolean;
  directorSignatureUpdatedAt?: string;
  directorSignatureDataUrl?: string;
  prosecutorName?: string;
  prosecutorTitle?: string;
  hasProsecutorSignature?: boolean;
  prosecutorSignatureUpdatedAt?: string;
  prosecutorSignatureDataUrl?: string;
}

export interface WorkflowTemplateEntry {
  typeId: string;
  code: string;
  title: string;
  shortTitle: string;
  ministryId: string;
  ministryName: string;
  steps: IssuanceWorkflowStepTemplate[];
}

export async function fetchMinistrySignatories(
  ctx?: ActiveSessionContext
): Promise<{ signatories: MinistrySignatoryItem[] }> {
  const res = await fetchWithRetry('/api/ministries/signatories', {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function updateMinistrySignatory(
  ctx: ActiveSessionContext,
  ministryId: string,
  payload: {
    ministerName?: string;
    ministerTitle?: string;
    ministerSignatureDataUrl?: string | null;
    directorName?: string;
    directorTitle?: string;
    directorSignatureDataUrl?: string | null;
    prosecutorName?: string;
    prosecutorTitle?: string;
    prosecutorSignatureDataUrl?: string | null;
  }
): Promise<{ ministry: Ministry }> {
  const res = await fetch(
    `/api/superadmin/ministries/${encodeURIComponent(ministryId)}/signatory`,
    {
      method: 'PATCH',
      headers: buildHeaders(ctx),
      body: JSON.stringify(payload),
    }
  );
  return handleJson(res);
}

export async function fetchWorkflowTemplates(
  ctx: ActiveSessionContext
): Promise<{ workflows: WorkflowTemplateEntry[] }> {
  const res = await fetch('/api/superadmin/workflows', {
    headers: buildHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function saveWorkflowTemplate(
  ctx: ActiveSessionContext,
  typeId: string,
  steps: IssuanceWorkflowStepTemplate[]
): Promise<{ typeId: string; steps: IssuanceWorkflowStepTemplate[] }> {
  const res = await fetch(
    `/api/superadmin/workflows/${encodeURIComponent(typeId)}`,
    {
      method: 'PUT',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ steps }),
    }
  );
  return handleJson(res);
}

export async function advanceApplicationWorkflow(
  ctx: ActiveSessionContext,
  applicationId: string,
  payload: { stepId?: string; action: 'valide' | 'rejete' | 'renvoye'; note?: string }
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/workflow/advance`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify(payload),
    }
  );
  return handleJson(res);
}

export async function signApplicationAsMinister(
  ctx: ActiveSessionContext,
  applicationId: string,
  payload: {
    ministerName?: string;
    ministerTitle?: string;
    signatureDataUrl?: string;
    coSignatoryName?: string;
    coSignatoryTitle?: string;
    coSignatorySignatureDataUrl?: string;
    note?: string;
    sendEmail?: boolean;
    forceSkipPrior?: boolean;
  }
): Promise<{ application: CitizenApplication; issuedDocument?: IssuedOfficialDocument }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/workflow/sign`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify(payload),
    }
  );
  return handleJson(res);
}

// =============================================================================
// NATIONAL CATALOG (49 PROCEDURES), ASSIGNMENT & TRANSVERSAL SERVICES
// =============================================================================

export interface NationalCatalogResponse {
  domains: CatalogDomainMeta[];
  regions: string[];
  procedures: ApplicationType[];
  stats: {
    total: number;
    popular: number;
    recentlyAdded: number;
    ministriesCovered: number;
  };
}

export async function fetchNationalCatalog(
  ctx?: ActiveSessionContext,
  includeInactive = false
): Promise<NationalCatalogResponse> {
  const qs = includeInactive ? '?includeInactive=1' : '';
  const res = await fetchWithRetry(`/api/catalog/national${qs}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export interface MinistryAgentSummary {
  id: string;
  fullName: string;
  email: string;
  role: string;
  ministryId: string;
}

export async function fetchMinistryAgents(
  ctx: ActiveSessionContext
): Promise<{ agents: MinistryAgentSummary[] }> {
  const res = await fetch('/api/admin/ministry-agents', {
    headers: buildHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function assignApplicationToAgent(
  ctx: ActiveSessionContext,
  applicationId: string,
  assigneeUserId: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/admin/applications/${encodeURIComponent(applicationId)}/assign`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ assigneeUserId }),
    }
  );
  return handleJson(res);
}

export async function fetchObservatoryOverview(): Promise<ObservatoryOverview> {
  const res = await fetchWithRetry('/api/observatory/overview', { cache: 'no-store' });
  return handleJson(res);
}

export async function fetchAppointments(
  ctx?: ActiveSessionContext,
  opts?: { email?: string; ref?: string }
): Promise<{ appointments: CitizenAppointment[] }> {
  const params = new URLSearchParams();
  if (opts?.email) params.set('email', opts.email);
  if (opts?.ref) params.set('ref', opts.ref);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`/api/appointments${qs}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function createAppointment(payload: {
  ministryId: string;
  serviceName: string;
  region: string;
  citizenName: string;
  citizenEmail: string;
  citizenPhone: string;
  purpose: string;
  date: string;
  slot: string;
}): Promise<{ appointment: CitizenAppointment }> {
  const res = await fetch('/api/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateAppointmentStatusApi(
  ctx: ActiveSessionContext,
  id: string,
  status: AppointmentStatus,
  adminNote?: string
): Promise<{ appointment: CitizenAppointment }> {
  const res = await fetch(`/api/admin/appointments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ status, adminNote }),
  });
  return handleJson(res);
}

export async function fetchComplaints(
  ctx?: ActiveSessionContext,
  opts?: { email?: string; ref?: string }
): Promise<{ complaints: CitizenComplaint[] }> {
  const params = new URLSearchParams();
  if (opts?.email) params.set('email', opts.email);
  if (opts?.ref) params.set('ref', opts.ref);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`/api/complaints${qs}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function createComplaint(payload: {
  ministryId: string;
  applicationRef?: string;
  category: CitizenComplaint['category'];
  subject: string;
  description: string;
  citizenName: string;
  citizenEmail: string;
}): Promise<{ complaint: CitizenComplaint }> {
  const res = await fetch('/api/complaints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function respondComplaintApi(
  ctx: ActiveSessionContext,
  id: string,
  status: ComplaintStatus,
  adminResponse: string
): Promise<{ complaint: CitizenComplaint }> {
  const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ status, adminResponse }),
  });
  return handleJson(res);
}

export async function fetchQueueTickets(
  ctx?: ActiveSessionContext,
  email?: string
): Promise<{ tickets: QueueTicket[] }> {
  const qs = email ? `?email=${encodeURIComponent(email)}` : '';
  const res = await fetch(`/api/queue-tickets${qs}`, {
    headers: buildAuthHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function createQueueTicket(payload: {
  ministryId: string;
  serviceName: string;
  region: string;
  citizenName: string;
  citizenEmail: string;
}): Promise<{ ticket: QueueTicket }> {
  const res = await fetch('/api/queue-tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateQueueTicketStatusApi(
  ctx: ActiveSessionContext,
  id: string,
  status: QueueTicketStatus
): Promise<{ ticket: QueueTicket }> {
  const res = await fetch(`/api/admin/queue-tickets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
    body: JSON.stringify({ status }),
  });
  return handleJson(res);
}

export async function createCatalogType(
  ctx: ActiveSessionContext,
  payload: Partial<ApplicationType>
): Promise<{ type: ApplicationType }> {
  const res = await fetch('/api/superadmin/catalog/types', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateCatalogType(
  ctx: ActiveSessionContext,
  id: string,
  payload: Partial<ApplicationType>
): Promise<{ type: ApplicationType }> {
  const res = await fetch(`/api/superadmin/catalog/types/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function toggleCatalogTypeActive(
  ctx: ActiveSessionContext,
  id: string
): Promise<{ type: ApplicationType }> {
  const res = await fetch(`/api/superadmin/catalog/types/${encodeURIComponent(id)}/toggle`, {
    method: 'PATCH',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}

export async function fetchDepartments(
  ctx: ActiveSessionContext
): Promise<{ departments: MinistryDepartment[] }> {
  const res = await fetch('/api/superadmin/departments', {
    headers: buildHeaders(ctx),
    cache: 'no-store',
  });
  return handleJson(res);
}

export async function upsertDepartmentApi(
  ctx: ActiveSessionContext,
  payload: Partial<MinistryDepartment> & { ministryId: string; name: string; acronym: string }
): Promise<{ department: MinistryDepartment }> {
  const res = await fetch('/api/superadmin/departments', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteDepartmentApi(
  ctx: ActiveSessionContext,
  id: string
): Promise<{ deleted: boolean }> {
  const res = await fetch(`/api/superadmin/departments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildHeaders(ctx),
  });
  return handleJson(res);
}




