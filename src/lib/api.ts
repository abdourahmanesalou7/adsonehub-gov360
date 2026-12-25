import type {
  ActiveSessionContext,
  ApplicationPayment,
  ApplicationStatus,
  ApplicationType,
  AssistantStructuredResponse,
  AuditEntry,
  CitizenApplication,
  ClassificationLevel,
  ContentReport,
  DatabaseStatus,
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
  UploadedDocumentFile,
  UserRole,
  ValidationStatus,
} from '../types/domain';

function buildAuthHeaders(ctx: ActiveSessionContext): Record<string, string> {
  return {
    'x-gov360-role': ctx.role,
    'x-gov360-ministry': ctx.ministryId,
    'x-gov360-user': encodeURIComponent(ctx.userName),
  };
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

export async function askAssistant(
  ctx: ActiveSessionContext,
  payload: {
    question: string;
    mode: 'standard' | 'simplified' | 'compare';
    language: LanguageCode;
    history: { role: 'user' | 'assistant'; text: string }[];
  }
): Promise<AssistantStructuredResponse> {
  const res = await fetch('/api/assistant/ask', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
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

export async function fetchReports(): Promise<{ reports: ContentReport[] }> {
  const res = await fetch('/api/reports');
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
  }
): Promise<{ user: PlatformUser }> {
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
  payload: { active?: boolean; role?: UserRole }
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
  }
): Promise<{ application: CitizenApplication }> {
  const res = await fetch('/api/applications', {
    method: 'POST',
    headers: buildHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export function buildUploadPreviewUrl(ctx: ActiveSessionContext, fileId: string): string {
  const sp = new URLSearchParams({
    role: ctx.role,
    ministryId: ctx.ministryId,
  });
  return `/api/uploads/${encodeURIComponent(fileId)}?${sp.toString()}`;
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
  docId: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(docId)}/reanalyze`,
    {
      method: 'POST',
      headers: buildHeaders(ctx),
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
  responseNote: string
): Promise<{ application: CitizenApplication }> {
  const res = await fetch(
    `/api/applications/${encodeURIComponent(applicationId)}/complement`,
    {
      method: 'PATCH',
      headers: buildHeaders(ctx),
      body: JSON.stringify({ responseNote }),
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

