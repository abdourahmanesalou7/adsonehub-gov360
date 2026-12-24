import type {
  ActiveSessionContext,
  AssistantStructuredResponse,
  AuditEntry,
  ClassificationLevel,
  ContentReport,
  GovDocument,
  IntelligenceOverview,
  LanguageCode,
  Ministry,
  PeriodFilter,
  PlatformUser,
  Procedure,
  ServiceCategory,
  SourceRegistryItem,
  UserRole,
  ValidationStatus,
} from '../types/domain';

function buildHeaders(ctx: ActiveSessionContext): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-gov360-role': ctx.role,
    'x-gov360-ministry': ctx.ministryId,
    'x-gov360-user': encodeURIComponent(ctx.userName),
  };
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
  const res = await fetch('/api/meta');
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
  const res = await fetch(`/api/procedures?${sp.toString()}`);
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
