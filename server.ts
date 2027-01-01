import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  ApplicationStatus,
  ApplicationType,
  AppointmentStatus,
  CitizenComplaint,
  ClassificationLevel,
  ComplaintStatus,
  DocumentHumanStatus,
  GovDocument,
  GovDocumentOriginalPdf,
  IssuanceWorkflowStepTemplate,
  LanguageCode,
  Ministry,
  PaymentMethod,
  PeriodFilter,
  PlatformUser,
  QueueTicketStatus,
  UserRole,
  ValidationStatus,
} from './src/types/domain.ts';
import {
  NATIONAL_CATALOG_DOMAINS,
  NIGER_REGIONS,
} from './server/data/nationalCatalog.ts';
import {
  classifyDocumentWithAi,
  generateExecutiveBriefWithAi,
  retrieveAuthorizedSources,
  runGovAssistantRag,
} from './server/ai/rag.ts';
import { getGroqStatus, mapGroqError } from './server/ai/client.ts';
import {
  getOfficialMinistryPortals,
  searchOfficialMinistrySites,
} from './server/ai/ministryWebSearch.ts';
import { analyzeUploadedDocumentWithAi } from './server/ai/documentAnalyzer.ts';
import {
  readStoredFile,
  storeUploadedDocument,
} from './server/storage/uploads.ts';
import {
  buildAsciiDownloadFilename,
  getGovDocumentPdfPath,
  isValidGovDocStorageKey,
  readGovDocumentPdf,
  sanitizeGovPdfFilename,
  storeGovDocumentPdf,
  storeGovDocumentPdfStream,
} from './server/storage/govDocuments.ts';
import { getEmailStatus } from './server/documents/mailer.ts';
import { readIssuedPdf } from './server/documents/storage.ts';
import { generateGovActPdf } from './server/documents/pdfGenerator.ts';
import {
  dispatchIssuedDocumentEmail,
  generateAndIssueOfficialDocument,
  resolveTemplateForApplicationType,
  verifyIssuedDocumentRecord,
} from './server/documents/issuer.ts';
import {
  DEFAULT_WORKFLOW_TEMPLATES,
  instantiateWorkflowSteps,
  isValidSignatureDataUrl,
} from './server/data/workflowGovernance.ts';
import {
  canAccessAdmin,
  canAccessApplication,
  canAccessIntelligence,
  canAccessSuperadmin,
  canCreateDocument,
  canManageUsers,
  canManageWorkflow,
  canPublishPublicly,
  canReadDocument,
  isApplicationOwner,
  isStaffRole,
  parseSessionContext,
} from './server/auth/rbac.ts';
import {
  escapeCsvCell,
  generateTemporaryPassword,
  hashPassword,
  signAuthToken,
  signUploadPreviewToken,
  validatePasswordStrength,
  verifyAuthToken,
  verifyPassword,
  verifyUploadPreviewToken,
  verifyWebhookSignature,
} from './server/auth/security.ts';
import { getPaymentProvidersStatus } from './server/payments/providers.ts';
import { getMysqlStatus, initMysqlBridge } from './server/db/mysql.ts';
import { store } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(
  express.json({
    limit: '35mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf-8');
    },
  })
);

function verifyOriginalPdfRef(raw: unknown): GovDocumentOriginalPdf | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const storageKey = String(candidate.storageKey || '');
  if (!isValidGovDocStorageKey(storageKey)) return undefined;
  const meta = getGovDocumentPdfPath(storageKey);
  if (!meta) return undefined;
  const candidateSha = typeof candidate.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(candidate.sha256)
    ? candidate.sha256.toLowerCase()
    : '';
  let sha256 = candidateSha;
  if (!sha256 || meta.sizeBytes <= 30 * 1024 * 1024) {
    const buf = readGovDocumentPdf(storageKey);
    if (!buf) return undefined;
    sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  }
  const pageCount = Math.max(1, Math.min(2000, Number(candidate.pageCount) || 1));
  return {
    storageKey,
    originalName: sanitizeGovPdfFilename(String(candidate.originalName || 'acte_officiel.pdf')),
    sizeBytes: meta.sizeBytes,
    sha256,
    pageCount,
    isScanned: Boolean(candidate.isScanned),
    uploadedAt:
      typeof candidate.uploadedAt === 'string' && candidate.uploadedAt
        ? candidate.uploadedAt
        : new Date().toISOString(),
  };
}

function sanitizeDocTextContent(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (/^%PDF-\d\.\d/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    platform: 'ADS GOV360',
    editor: 'ADS ONEHUB',
    ai: getGroqStatus(),
    email: getEmailStatus(),
    database: getMysqlStatus(),
    security: {
      auditHashChain: true,
      signedReceipts: true,
      bearerTokens: true,
    },
  });
});

app.get('/api/ai/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getGroqStatus());
});

app.get('/api/email/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getEmailStatus());
});

// =============================================================================
// AUTHENTICATION, SESSIONS & PASSWORD MANAGEMENT (SCRYPT + HMAC BEARER)
// =============================================================================

app.get('/api/auth/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const verified = verifyAuthToken(req.headers['authorization']);
  const user = verified ? store.users.find((u) => u.id === verified.sub && u.active) : null;
  res.json({
    superadminClaimed: store.isSuperadminClaimed(),
    envPasscodeConfigured: Boolean(process.env.SUPERADMIN_INITIAL_PASSWORD?.trim()),
    authenticatedUser: user ? store.toPublicUser(user) : null,
  });
});

app.get('/api/auth/me', (req, res) => {
  const verified = verifyAuthToken(req.headers['authorization']);
  if (!verified) {
    res.status(401).json({ error: 'Session expirée ou non authentifiée.' });
    return;
  }
  const user = store.users.find((u) => u.id === verified.sub && u.active);
  if (!user) {
    res.status(401).json({ error: 'Compte introuvable ou suspendu.' });
    return;
  }
  res.json({ user: store.toPublicUser(user) });
});

app.post('/api/auth/bootstrap-superadmin', (req, res) => {
  const envConfigured = Boolean(process.env.SUPERADMIN_INITIAL_PASSWORD?.trim());
  if (envConfigured) {
    res.status(403).json({
      error: 'Le mot de passe superadministrateur est géré par la configuration serveur.',
    });
    return;
  }
  if (store.isSuperadminClaimed()) {
    res.status(409).json({
      error: 'Le compte superadministrateur est déjà initialisé.',
    });
    return;
  }
  const password = String(req.body?.password || '');
  const strengthErr = validatePasswordStrength(password);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  let superUser = store.users.find((u) => u.role === 'superadmin');
  if (!superUser) {
    superUser = {
      id: `usr-super-${Date.now()}`,
      fullName: sanitizeText(req.body?.fullName || 'Superadministrateur ADS', 80),
      email: sanitizeText(req.body?.email || 'superadmin@gouv.ne', 120).toLowerCase(),
      role: 'superadmin',
      ministryId: 'all',
      active: true,
      lastActiveAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      dataOrigin: 'demo',
    };
    store.users.push(superUser);
  }
  store.userCredentials[superUser.id] = hashPassword(password);
  store.persist();
  store.logAudit({
    actorName: superUser.fullName,
    actorRole: 'superadmin',
    ministryId: 'all',
    action: 'Initialisation du mot de passe superadministrateur',
    target: superUser.email,
    outcome: 'autorise',
  });
  const { token, expiresAt } = signAuthToken(superUser);
  res.status(201).json({ token, expiresAt, user: store.toPublicUser(superUser) });
});

app.post('/api/auth/register', (req, res) => {
  const fullName = sanitizeText(req.body?.fullName, 100);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');

  if (!fullName || !isValidEmail(email)) {
    res.status(400).json({ error: 'Nom complet et adresse e-mail valide requis.' });
    return;
  }
  const strengthErr = validatePasswordStrength(password);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'Un compte existe déjà avec cette adresse e-mail.' });
    return;
  }

  const newUser: PlatformUser = {
    id: `usr-cit-${Date.now()}`,
    fullName,
    email,
    role: 'citoyen',
    ministryId: 'all',
    active: true,
    lastActiveAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    dataOrigin: 'demo',
  };
  store.users.unshift(newUser);
  store.userCredentials[newUser.id] = hashPassword(password);
  store.persist();
  store.logAudit({
    actorName: newUser.fullName,
    actorRole: 'citoyen',
    ministryId: 'all',
    action: 'Inscription compte citoyen sécurisé',
    target: newUser.email,
    outcome: 'autorise',
  });
  const { token, expiresAt } = signAuthToken(newUser);
  res.status(201).json({ token, expiresAt, user: store.toPublicUser(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    res.status(400).json({ error: 'Adresse e-mail et mot de passe requis.' });
    return;
  }

  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !user.active) {
    store.logAudit({
      actorName: email,
      actorRole: 'citoyen',
      ministryId: 'all',
      action: 'Tentative de connexion refusée',
      target: email,
      outcome: 'refuse',
    });
    res.status(401).json({ error: 'Identifiants invalides ou compte suspendu.' });
    return;
  }

  // Env passcode overrides claimed fallback hash for superadmin
  const envPass = process.env.SUPERADMIN_INITIAL_PASSWORD?.trim();
  const isEnvSuperadmin = user.role === 'superadmin' && Boolean(envPass);
  if (!isEnvSuperadmin && !store.userCredentials[user.id]) {
    store.logAudit({
      actorName: user.fullName,
      actorRole: user.role,
      ministryId: user.ministryId,
      action: 'Tentative de connexion sur compte sans mot de passe activé',
      target: user.email,
      outcome: 'refuse',
    });
    res.status(403).json({
      code: 'password_not_set',
      error:
        "Ce compte n’a pas encore de mot de passe activé. Ouvrez « Console Superadministrateur → Comptes » (ou demandez à un administrateur) et cliquez sur « Mot de passe » pour activer l’accès.",
    });
    return;
  }

  let ok = false;
  if (isEnvSuperadmin && envPass) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    ok = crypto.timingSafeEqual(a, b);
  } else {
    ok = verifyPassword(password, store.userCredentials[user.id]);
  }

  if (!ok) {
    store.logAudit({
      actorName: user.fullName,
      actorRole: user.role,
      ministryId: user.ministryId,
      action: 'Échec de vérification du mot de passe',
      target: user.email,
      outcome: 'refuse',
    });
    res.status(401).json({ error: 'Mot de passe incorrect pour ce compte.' });
    return;
  }

  user.lastActiveAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
  store.logAudit({
    actorName: user.fullName,
    actorRole: user.role,
    ministryId: user.ministryId,
    action: 'Connexion sécurisée réussie',
    target: user.email,
    outcome: 'autorise',
  });
  const { token, expiresAt } = signAuthToken(user);
  res.json({ token, expiresAt, user: store.toPublicUser(user) });
});

app.post('/api/auth/password', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const generateTemp = Boolean(req.body?.generateTempPassword);
  const rawNewPassword = String(req.body?.newPassword || '');
  const targetUserId = sanitizeText(req.body?.userId || ctx.userId || '', 80);

  const targetUser = store.users.find((u) => u.id === targetUserId);
  if (!targetUser) {
    res.status(404).json({ error: 'Compte introuvable.' });
    return;
  }

  const isSelf = Boolean(ctx.authenticated && ctx.userId === targetUser.id);
  const isSuper = ctx.role === 'superadmin';
  const isMinAdminSameScope =
    ctx.role === 'admin_ministeriel' &&
    targetUser.ministryId === ctx.ministryId &&
    targetUser.role !== 'superadmin' &&
    targetUser.role !== 'decideur';

  if (!isSelf && !isSuper && !isMinAdminSameScope) {
    res.status(403).json({ error: 'Action non autorisée sur ce compte.' });
    return;
  }

  let effectivePassword = rawNewPassword;
  let temporaryPassword: string | undefined;
  if (generateTemp) {
    if (!isSuper && !isMinAdminSameScope) {
      res.status(403).json({ error: 'Seul un administrateur peut générer un mot de passe temporaire.' });
      return;
    }
    temporaryPassword = generateTemporaryPassword();
    effectivePassword = temporaryPassword;
  } else {
    const strengthErr = validatePasswordStrength(effectivePassword);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }
  }

  if (isSelf && !isSuper && !generateTemp) {
    const currentPassword = String(req.body?.currentPassword || '');
    if (!verifyPassword(currentPassword, store.userCredentials[targetUser.id])) {
      res.status(400).json({ error: 'Le mot de passe actuel est incorrect.' });
      return;
    }
  }

  store.userCredentials[targetUser.id] = hashPassword(effectivePassword);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: targetUser.ministryId,
    action: isSelf
      ? 'Changement de mot de passe'
      : generateTemp
      ? 'Génération mot de passe temporaire'
      : 'Définition / réinitialisation mot de passe compte',
    target: targetUser.email,
    outcome: 'autorise',
  });
  store.persist();
  res.json({
    ok: true,
    user: store.toPublicUser(targetUser),
    ...(temporaryPassword ? { temporaryPassword } : {}),
  });
});

// =============================================================================
// PERSISTENT NOTIFICATIONS
// =============================================================================

app.get('/api/notifications', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const notifications = store.getVisibleNotifications(ctx);
  res.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
  });
});

app.patch('/api/notifications/:id/read', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const visible = store.getVisibleNotifications(ctx);
  if (!visible.some((n) => n.id === req.params.id)) {
    res.status(404).json({ error: 'Notification introuvable.' });
    return;
  }
  const updated = store.markNotificationRead(req.params.id);
  if (!updated) {
    res.status(404).json({ error: 'Notification introuvable.' });
    return;
  }
  res.json({ notification: updated });
});

app.post('/api/notifications/read-all', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const updatedCount = store.markAllNotificationsRead(ctx);
  res.json({ ok: true, updatedCount });
});

// Public catalogue endpoints
app.get('/api/meta', (_req, res) => {
  res.json({
    ministries: store.ministries,
    categories: store.categories,
    aiSettings: store.aiSettings,
  });
});

app.get('/api/procedures', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const categoryId = String(req.query.categoryId || '');
  const ministryId = String(req.query.ministryId || '');
  const status = String(req.query.status || '');

  let results = store.procedures;
  if (categoryId && categoryId !== 'all') {
    results = results.filter((p) => p.categoryId === categoryId);
  }
  if (ministryId && ministryId !== 'all') {
    results = results.filter((p) => p.ministryId === ministryId);
  }
  if (status && status !== 'all') {
    results = results.filter((p) => p.reliabilityStatus === status);
  }
  if (q) {
    results = results.filter((p) => {
      const hay = `${p.title} ${p.summary} ${p.ministryName} ${p.tags.join(' ')} ${p.requiredDocuments.map((d) => d.label).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }
  res.json({ procedures: results, total: results.length });
});

app.get('/api/procedures/:id', (req, res) => {
  const proc = store.procedures.find((p) => p.id === req.params.id);
  if (!proc) {
    res.status(404).json({ error: 'Procédure introuvable.' });
    return;
  }
  res.json({ procedure: proc });
});

// Public Official Acts & Texts (Journal officiel numérique — STRICT public + publie filter)
app.get('/api/public/documents', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const docType = String(req.query.docType || '').trim();
  const ministryId = String(req.query.ministryId || '').trim();
  const categoryId = String(req.query.categoryId || '').trim();

  let results = store.documents.filter(
    (d) => d.classification === 'public' && d.validationStatus === 'publie'
  );

  if (docType && docType !== 'all') {
    results = results.filter((d) => d.docType === docType);
  }
  if (ministryId && ministryId !== 'all') {
    results = results.filter((d) => d.ministryId === ministryId);
  }
  if (categoryId && categoryId !== 'all') {
    results = results.filter((d) => d.categoryId === categoryId);
  }
  if (q) {
    results = results.filter((d) => {
      const hay = `${d.title} ${d.summary} ${d.content} ${d.uid} ${d.sourceReference} ${d.docType} ${d.ministryName}`.toLowerCase();
      return hay.includes(q);
    });
  }

  results = [...results].sort((a, b) =>
    String(b.publishedAt || b.updatedAt).localeCompare(String(a.publishedAt || a.updatedAt))
  );

  res.json({
    documents: results.map((d) => ({
      ...d,
      downloadUrl: `/api/public/documents/${encodeURIComponent(d.id)}/download`,
    })),
    total: results.length,
  });
});

app.get('/api/public/documents/:id/download', async (req, res) => {
  try {
    const doc = store.documents.find((d) => d.id === req.params.id);
    if (!doc || doc.classification !== 'public' || doc.validationStatus !== 'publie') {
      res.status(404).json({ error: 'Acte officiel public introuvable ou non publié.' });
      return;
    }

    const isDownload = req.query.download === '1' || req.query.download === 'true';

    // Prefer streaming the original uploaded official PDF verbatim (byte-for-byte intact)
    if (doc.originalPdf?.storageKey) {
      const pdfMeta = getGovDocumentPdfPath(doc.originalPdf.storageKey);
      if (pdfMeta) {
        const fileName = buildAsciiDownloadFilename(doc.originalPdf.originalName);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', String(pdfMeta.sizeBytes));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-ADS-PDF-Mode', 'original-intact');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
        );
        fs.createReadStream(pdfMeta.filePath).pipe(res);
        return;
      }
    }

    const pdfBytes = Buffer.from(await generateGovActPdf(doc));
    const safeSlug = `${doc.docType}-${doc.uid}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 72);
    const fileName = `${safeSlug || 'acte_officiel'}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(pdfBytes.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
    );
    res.end(pdfBytes);
  } catch (err) {
    console.error('Erreur génération PDF acte officiel:', err);
    res.status(500).json({ error: 'Impossible de générer le PDF officiel de ce document.' });
  }
});

// List of TLS-verified official Niger ministry web portals consulted live by the AI assistant
app.get('/api/assistant/sources', (_req, res) => {
  res.json({ portals: getOfficialMinistryPortals() });
});

// Assistant IA RAG endpoint (strictly server-side Groq OpenAI SDK + ACL pre-filtering + live official web search)
app.post('/api/assistant/ask', async (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const question = String(req.body?.question || '').trim();
  const mode = (req.body?.mode || 'standard') as 'standard' | 'simplified' | 'compare';
  const language = (req.body?.language || 'fr') as LanguageCode;
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  const includeWebSearch = req.body?.includeWebSearch !== false;

  try {
    if (!question || question.length < 2) {
      res.status(400).json({ error: 'Veuillez saisir une question administrative.' });
      return;
    }

    const result = await runGovAssistantRag({
      question,
      mode,
      language,
      ctx,
      procedures: store.procedures,
      documents: store.documents,
      history,
      includeWebSearch,
    });

    if (result.reliabilityStatus === 'unavailable') {
      store.recordUnansweredQuery({
        question,
        role: ctx.role,
        language,
      });
    }

    const liveWebCount = result.citations.filter((c) => c.isLiveWeb).length;
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: `Requête Assistant IA (${mode}, ${language}${includeWebSearch ? ', web officiel' : ''})`,
      target: `${result.citations.length} source(s) (${liveWebCount} web officiel) · ${result.reliabilityStatus}`,
      outcome: 'autorise',
    });

    res.json(result);
  } catch (err) {
    const mapped = mapGroqError(err);
    // Surface matching publicly downloadable official documents honestly even if Groq is unavailable
    const suggestedDocuments =
      question.length >= 2
        ? retrieveAuthorizedSources(question, ctx, [], store.documents, 2).filter(
            (c) => c.downloadable && c.downloadUrl
          )
        : [];
    // Also surface live official Niger ministry web links when enabled (concise, max 2)
    let suggestedWebSources: Awaited<ReturnType<typeof searchOfficialMinistrySites>>['citations'] = [];
    if (includeWebSearch && question.length >= 2) {
      try {
        const webRes = await searchOfficialMinistrySites(question, 2);
        suggestedWebSources = webRes.citations;
      } catch {
        suggestedWebSources = [];
      }
    }
    res.status(mapped.httpStatus).json({
      error: mapped.message,
      code: mapped.code,
      ...(suggestedDocuments.length > 0 ? { suggestedDocuments } : {}),
      ...(suggestedWebSources.length > 0 ? { suggestedWebSources } : {}),
    });
  }
});

// Admin documents list with strict ministerial isolation
app.get('/api/admin/documents', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessAdmin(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux agents et administrateurs habilités.' });
    return;
  }
  const requestedMinistry = String(req.query.ministryId || '');

  const visible = store.documents.filter((doc) => {
    if (!canReadDocument(ctx, doc)) return false;
    if (requestedMinistry && requestedMinistry !== 'all' && doc.ministryId !== requestedMinistry) {
      return false;
    }
    return true;
  });

  // Also report hidden count for RBAC transparency in demo without leaking content
  const blockedCount = store.documents.length - store.documents.filter((d) => canReadDocument(ctx, d)).length;

  res.json({
    documents: visible,
    blockedByRbacCount: blockedCount,
    activeContext: ctx,
  });
});

// Test inter-ministry isolation (demonstrates audited denial)
app.get('/api/admin/documents/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  if (!canReadDocument(ctx, doc)) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative lecture document non habilité',
      target: `${doc.uid} (${doc.ministryId})`,
      classification: doc.classification,
      outcome: 'refuse',
    });
    res.status(403).json({
      error: "Accès refusé par la politique d'isolation ministérielle et de classification.",
    });
    return;
  }
  res.json({ document: doc });
});

app.post('/api/admin/classify', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canCreateDocument(ctx.role)) {
      res.status(403).json({ error: 'Action réservée aux agents habilités.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const excerpt = String(req.body?.excerpt || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Le titre du document est requis.' });
      return;
    }
    const suggestion = await classifyDocumentWithAi({
      title,
      excerpt: excerpt || title,
      categories: store.categories.map((c) => ({ id: c.id, label: c.label })),
    });
    res.json(suggestion);
  } catch (err) {
    const mapped = mapGroqError(err);
    res.status(mapped.httpStatus).json({ error: mapped.message, code: mapped.code });
  }
});

app.post('/api/admin/documents/upload-pdf-raw', async (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canCreateDocument(ctx.role)) {
    req.resume();
    res.status(403).json({ error: 'Permissions insuffisantes pour importer un PDF officiel.' });
    return;
  }

  try {
    const rawHeaderName = String(req.headers['x-file-name'] || '').trim();
    let originalName = 'acte_officiel.pdf';
    if (rawHeaderName) {
      try {
        originalName = decodeURIComponent(rawHeaderName);
      } catch {
        originalName = rawHeaderName;
      }
    }

    const stored = await storeGovDocumentPdfStream({
      stream: req,
      originalName,
    });
    const suggestedTitle = stored.originalPdf.originalName
      .replace(/\.pdf$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: `Import PDF officiel intact (${stored.originalPdf.pageCount} page(s), ${
        stored.originalPdf.isScanned ? 'scanné' : 'texte extrait'
      })`,
      target: stored.originalPdf.originalName,
      outcome: 'autorise',
    });

    res.status(201).json({
      originalPdf: stored.originalPdf,
      extractedText: stored.extractedText,
      suggestedTitle,
    });
  } catch (err) {
    const statusCode =
      typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 400;
    const msg = err instanceof Error ? err.message : 'Erreur lors du traitement du PDF.';
    res.status(statusCode).json({ error: msg });
  }
});

app.post('/api/admin/documents/upload-pdf', async (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canCreateDocument(ctx.role)) {
    res.status(403).json({ error: 'Permissions insuffisantes pour importer un PDF officiel.' });
    return;
  }

  try {
    const originalName = String(req.body?.originalName || '').trim();
    const base64Data = String(req.body?.base64Data || '');
    if (!originalName || !base64Data) {
      res.status(400).json({ error: 'Nom de fichier et contenu PDF requis.' });
      return;
    }

    const stored = await storeGovDocumentPdf({ base64Data, originalName });
    const suggestedTitle = stored.originalPdf.originalName
      .replace(/\.pdf$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: `Import PDF officiel intact (${stored.originalPdf.pageCount} page(s), ${
        stored.originalPdf.isScanned ? 'scanné' : 'texte extrait'
      })`,
      target: stored.originalPdf.originalName,
      outcome: 'autorise',
    });

    res.status(201).json({
      originalPdf: stored.originalPdf,
      extractedText: stored.extractedText,
      suggestedTitle,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur lors du traitement du PDF.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/admin/documents/:id/file', async (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  if (!canReadDocument(ctx, doc)) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Accès fichier PDF refusé (RBAC)',
      target: doc.uid,
      classification: doc.classification,
      outcome: 'refuse',
    });
    res.status(403).json({
      error: 'Accès refusé : vous n’êtes pas habilité à consulter ce document.',
    });
    return;
  }

  const isDownload = req.query.download === '1' || req.query.download === 'true';

  try {
    if (doc.originalPdf?.storageKey) {
      const pdfMeta = getGovDocumentPdfPath(doc.originalPdf.storageKey);
      if (pdfMeta) {
        const fileName = buildAsciiDownloadFilename(doc.originalPdf.originalName);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', String(pdfMeta.sizeBytes));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-ADS-PDF-Mode', 'original-intact');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
        );
        fs.createReadStream(pdfMeta.filePath).pipe(res);
        return;
      }
    }

    const pdfBytes = Buffer.from(await generateGovActPdf(doc));
    const fileName = buildAsciiDownloadFilename(`${doc.docType}_${doc.uid}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(pdfBytes.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
    );
    res.end(pdfBytes);
  } catch (err) {
    console.error('Erreur lecture fichier document admin:', err);
    res.status(500).json({ error: 'Impossible d’afficher le fichier PDF de ce document.' });
  }
});

app.post('/api/admin/documents', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canCreateDocument(ctx.role)) {
    res.status(403).json({ error: 'Permissions insuffisantes pour déposer un document.' });
    return;
  }

  const body = req.body || {};
  const title = String(body.title || '').trim();
  const summary = String(body.summary || '').trim();
  const content = sanitizeDocTextContent(String(body.content || ''));
  const categoryId = String(body.categoryId || 'cat-etat-civil');
  const docType = (body.docType || 'Note') as GovDocument['docType'];
  const classification = (body.classification || 'interne') as ClassificationLevel;
  const ministryId =
    ctx.role === 'superadmin' && body.ministryId
      ? String(body.ministryId)
      : ctx.ministryId === 'all'
      ? 'min-int'
      : ctx.ministryId;

  if (!title || !summary) {
    res.status(400).json({ error: 'Titre et résumé sont obligatoires.' });
    return;
  }

  const verifiedOriginalPdf = verifyOriginalPdfRef(body.originalPdf);
  if (body.originalPdf && !verifiedOriginalPdf) {
    res.status(400).json({
      error: 'Le fichier PDF officiel référencé est introuvable ou invalide. Veuillez le réimporter.',
    });
    return;
  }

  const ministry = store.ministries.find((m) => m.id === ministryId);
  const now = new Date().toISOString().slice(0, 10);
  const uid = `DOC-${ministry?.acronym || 'GOV'}-${String(store.documents.length + 1).padStart(3, '0')}`;

  const doc: GovDocument = {
    id: `doc-${Date.now()}`,
    uid,
    title,
    ministryId,
    ministryName: ministry?.name || 'Administration centrale',
    categoryId,
    docType,
    sourceReference: String(body.sourceReference || 'Dépôt interne ministériel'),
    summary,
    content:
      content ||
      (verifiedOriginalPdf
        ? `${summary}\n\n(Document officiel PDF original conservé intact — ${verifiedOriginalPdf.pageCount} page(s), SHA-256 : ${verifiedOriginalPdf.sha256.slice(0, 16)}…)`
        : summary),
    classification,
    validationStatus: 'brouillon',
    reliabilityStatus: 'unverified_demo',
    dataOrigin: 'demo',
    version: '1.0',
    publishedAt: now,
    updatedAt: now,
    authorName: ctx.userName,
    ...(verifiedOriginalPdf ? { originalPdf: verifiedOriginalPdf } : {}),
  };

  store.documents.unshift(doc);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId,
    action: verifiedOriginalPdf
      ? 'Création documentaire avec PDF original intact (brouillon)'
      : 'Création documentaire (brouillon)',
    target: doc.uid,
    classification: doc.classification,
    outcome: 'autorise',
  });
  store.persist();

  res.status(201).json({ document: doc });
});

app.patch('/api/admin/documents/:id/workflow', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }

  const targetStatus = String(req.body?.status || '') as ValidationStatus;
  const rejectionReason = String(req.body?.reason || '').trim();

  if (!canReadDocument(ctx, doc)) {
    res.status(403).json({ error: 'Accès refusé à ce document ministériel.' });
    return;
  }

  if (targetStatus === 'en_revision' && canCreateDocument(ctx.role)) {
    // Allowed for authors submitting draft for review
  } else if (targetStatus === 'publie') {
    if (!canPublishPublicly(ctx.role)) {
      res.status(403).json({
        error: 'Validation humaine requise : seuls les validateurs et administrateurs habilités peuvent publier.',
      });
      return;
    }
  } else if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({ error: 'Seul un validateur ou administrateur peut modifier ce statut.' });
    return;
  }

  const updated = store.transitionDocument(doc.id, targetStatus, ctx, rejectionReason);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: doc.ministryId,
    action: `Transition workflow → ${targetStatus}`,
    target: doc.uid,
    classification: doc.classification,
    outcome: 'autorise',
  });
  if (targetStatus === 'publie' || targetStatus === 'rejete') {
    store.addNotification({
      title: targetStatus === 'publie' ? 'Document publié' : 'Document rejeté',
      message: `${doc.uid} — ${doc.title} (${doc.ministryName}).`,
      severity: targetStatus === 'publie' ? 'success' : 'warning',
      targetView: 'admin',
      ministryId: doc.ministryId,
      audienceRoles: ['redacteur', 'validateur', 'admin_ministeriel', 'superadmin'],
    });
  }

  res.json({ document: updated });
});

app.patch('/api/admin/documents/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  if (!canReadDocument(ctx, doc) || !canCreateDocument(ctx.role)) {
    res.status(403).json({ error: 'Permissions insuffisantes pour modifier ce document.' });
    return;
  }

  const body = req.body || {};
  if (typeof body.title === 'string' && body.title.trim()) doc.title = body.title.trim();
  if (typeof body.summary === 'string' && body.summary.trim()) doc.summary = body.summary.trim();
  if (typeof body.content === 'string') {
    const clean = sanitizeDocTextContent(body.content);
    doc.content = clean || doc.summary;
  }
  if (typeof body.sourceReference === 'string') doc.sourceReference = body.sourceReference.trim();
  if (typeof body.categoryId === 'string') doc.categoryId = body.categoryId;
  if (typeof body.docType === 'string') doc.docType = body.docType as GovDocument['docType'];
  if (typeof body.classification === 'string') {
    doc.classification = body.classification as ClassificationLevel;
  }
  if (body.originalPdf === null) {
    delete doc.originalPdf;
  } else if (body.originalPdf) {
    const verifiedPdf = verifyOriginalPdfRef(body.originalPdf);
    if (!verifiedPdf) {
      res.status(400).json({ error: 'Référence PDF officiel invalide ou introuvable.' });
      return;
    }
    doc.originalPdf = verifiedPdf;
  }
  const majorMinor = doc.version.split('.').map((n) => Number(n) || 0);
  doc.version = `${majorMinor[0] || 1}.${(majorMinor[1] || 0) + 1}`;
  doc.updatedAt = new Date().toISOString().slice(0, 10);

  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: doc.ministryId,
    action: `Mise à jour métadonnées (v${doc.version})`,
    target: doc.uid,
    classification: doc.classification,
    outcome: 'autorise',
  });

  store.persist();
  res.json({ document: doc });
});

app.get('/api/admin/users', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageUsers(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux administrateurs habilités.' });
    return;
  }
  const users =
    ctx.role === 'superadmin'
      ? store.users
      : store.users.filter((u) => u.ministryId === ctx.ministryId);
  res.json({ users: users.map((u) => store.toPublicUser(u)) });
});

app.post('/api/admin/users', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel') {
    res.status(403).json({ error: 'Seul un administrateur peut créer un compte.' });
    return;
  }
  const body = req.body || {};
  const fullName = sanitizeText(body.fullName || '', 100);
  const email = sanitizeText(body.email || '', 120).toLowerCase();
  const requestedRole = String(body.role || 'redacteur') as UserRole;
  const validRoles: UserRole[] = [
    'citoyen',
    'redacteur',
    'validateur',
    'admin_ministeriel',
    'decideur',
    'superadmin',
  ];
  if (!validRoles.includes(requestedRole)) {
    res.status(400).json({ error: 'Rôle utilisateur invalide.' });
    return;
  }

  const safeRole: UserRole =
    ctx.role !== 'superadmin' && (requestedRole === 'superadmin' || requestedRole === 'decideur')
      ? 'admin_ministeriel'
      : requestedRole;

  const ministryId =
    safeRole === 'superadmin' || safeRole === 'decideur'
      ? 'all'
      : ctx.role === 'superadmin'
      ? String(body.ministryId || 'min-int')
      : ctx.ministryId === 'all'
      ? 'min-int'
      : ctx.ministryId;

  if (!fullName || !email || !email.includes('@')) {
    res.status(400).json({ error: 'Nom complet et adresse e-mail valide requis.' });
    return;
  }
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'Un compte existe déjà avec cette adresse e-mail.' });
    return;
  }

  let temporaryPassword: string | undefined;
  let passwordHash: string | undefined;
  if (body.generateTempPassword) {
    temporaryPassword = generateTemporaryPassword();
    passwordHash = hashPassword(temporaryPassword);
  } else if (typeof body.password === 'string' && body.password.trim()) {
    const err = validatePasswordStrength(body.password.trim());
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    passwordHash = hashPassword(body.password.trim());
  }

  const user: PlatformUser = {
    id: `usr-${Date.now()}`,
    fullName,
    email,
    role: safeRole,
    ministryId,
    active: true,
    lastActiveAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    dataOrigin: 'demo',
  };
  if (passwordHash) {
    store.userCredentials[user.id] = passwordHash;
  }
  store.users.unshift(user);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: user.ministryId,
    action: `Création compte utilisateur (${user.role}${passwordHash ? ' · mot de passe activé' : ''})`,
    target: user.email,
    outcome: 'autorise',
  });
  store.persist();
  res.status(201).json({
    user: store.toPublicUser(user),
    ...(temporaryPassword ? { temporaryPassword } : {}),
  });
});

app.patch('/api/admin/users/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel') {
    res.status(403).json({ error: 'Action réservée aux administrateurs.' });
    return;
  }
  const user = store.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  if (
    ctx.role !== 'superadmin' &&
    (user.ministryId !== ctx.ministryId || user.role === 'superadmin' || user.role === 'decideur')
  ) {
    res.status(403).json({ error: 'Isolation ministérielle : utilisateur hors périmètre.' });
    return;
  }
  if (typeof req.body?.active === 'boolean') {
    if (ctx.authenticated && ctx.userId === user.id && !req.body.active) {
      res.status(400).json({ error: 'Vous ne pouvez pas suspendre votre propre compte actif.' });
      return;
    }
    user.active = req.body.active;
  }
  if (typeof req.body?.role === 'string') {
    const nextRole = req.body.role as UserRole;
    const validRoles: UserRole[] = [
      'citoyen',
      'redacteur',
      'validateur',
      'admin_ministeriel',
      'decideur',
      'superadmin',
    ];
    if (validRoles.includes(nextRole)) {
      if (ctx.role === 'superadmin' || (nextRole !== 'superadmin' && nextRole !== 'decideur')) {
        user.role = nextRole;
        if (nextRole === 'superadmin' || nextRole === 'decideur') {
          user.ministryId = 'all';
        } else if (user.ministryId === 'all') {
          user.ministryId = String(req.body?.ministryId || 'min-int');
        }
      }
    }
  }
  if (
    ctx.role === 'superadmin' &&
    typeof req.body?.ministryId === 'string' &&
    user.role !== 'superadmin' &&
    user.role !== 'decideur'
  ) {
    user.ministryId = req.body.ministryId;
  }
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: user.ministryId,
    action: `Mise à jour compte (${user.active ? 'actif' : 'suspendu'} · ${user.role})`,
    target: user.email,
    outcome: 'autorise',
  });
  store.persist();
  res.json({ user: store.toPublicUser(user) });
});

// Citizen & agent reports for outdated/erroneous info
app.get('/api/reports', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessAdmin(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux agents et administrateurs habilités.' });
    return;
  }
  res.json({ reports: store.reports });
});

app.post('/api/reports', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const body = req.body || {};
  const targetTitle = String(body.targetTitle || '').trim();
  const comment = String(body.comment || '').trim();
  if (!targetTitle || !comment) {
    res.status(400).json({ error: 'Veuillez décrire le problème constaté.' });
    return;
  }
  const report = {
    id: `rep-${Date.now()}`,
    targetType: body.targetType || 'procedure',
    targetId: String(body.targetId || 'unknown'),
    targetTitle,
    reason: body.reason || 'obsolete',
    comment,
    status: 'nouveau' as const,
    createdAt: new Date().toISOString().slice(0, 10),
    reporterLabel: ctx.userName,
  };
  store.reports.unshift(report);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: ctx.ministryId,
    action: 'Signalement d’information',
    target: targetTitle,
    outcome: 'autorise',
  });
  res.status(201).json({ report });
});

app.patch('/api/reports/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({ error: 'Permissions insuffisantes.' });
    return;
  }
  const rep = store.reports.find((r) => r.id === req.params.id);
  if (!rep) {
    res.status(404).json({ error: 'Signalement introuvable.' });
    return;
  }
  rep.status = req.body?.status || 'resolu';
  store.persist();
  res.json({ report: rep });
});

// Intelligence dashboard overview (strictly reserved to authorized decision-makers)
app.get('/api/intelligence/overview', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessIntelligence(ctx.role)) {
    res.status(403).json({
      error: "L'espace ADS GOV360 Intelligence est réservé aux profils décisionnels autorisés.",
    });
    return;
  }
  const rawPeriod = String(req.query.period || 'all');
  const period: PeriodFilter =
    rawPeriod === '30d' || rawPeriod === '90d' || rawPeriod === '365d'
      ? rawPeriod
      : 'all';
  res.json(store.getIntelligenceOverview(ctx, period));
});

// AI Executive Briefing grounded strictly on computed real KPIs
app.post('/api/intelligence/brief', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canAccessIntelligence(ctx.role)) {
      res.status(403).json({
        error: 'La synthèse exécutive IA est réservée aux profils décisionnels autorisés.',
      });
      return;
    }
    const rawPeriod = String(req.body?.period || 'all');
    const period: PeriodFilter =
      rawPeriod === '30d' || rawPeriod === '90d' || rawPeriod === '365d'
        ? rawPeriod
        : 'all';
    const overview = store.getIntelligenceOverview(ctx, period);
    const ministry = store.ministries.find((m) => m.id === ctx.ministryId);
    const scopeLabel =
      ctx.role === 'superadmin' || ctx.role === 'decideur'
        ? 'National (tous ministères)'
        : ministry?.name || ctx.ministryId;
    const brief = await generateExecutiveBriefWithAi({ overview, scopeLabel });
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Génération note de synthèse exécutive IA',
      target: `${scopeLabel} · période ${period}`,
      outcome: 'autorise',
    });
    res.json({ brief });
  } catch (err) {
    const mapped = mapGroqError(err);
    res.status(mapped.httpStatus).json({ error: mapped.message, code: mapped.code });
  }
});

// Ministry-scoped audit history for AdminView (never exposes global or other ministries' logs)
app.get('/api/admin/audit', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageUsers(ctx.role) && ctx.role !== 'validateur') {
    res.status(403).json({ error: 'Accès réservé aux administrateurs et validateurs habilités.' });
    return;
  }
  const logs =
    ctx.role === 'superadmin'
      ? store.auditLogs
      : store.auditLogs.filter((l) => l.ministryId === ctx.ministryId);
  res.json({ logs });
});

// Superadmin endpoints (exclusively reserved to Superadmin)
app.get('/api/superadmin/audit', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessSuperadmin(ctx.role)) {
    res.status(403).json({ error: 'Accès exclusivement réservé au superadministrateur.' });
    return;
  }
  res.json({ logs: store.auditLogs });
});

app.get('/api/superadmin/audit/verify', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessSuperadmin(ctx.role)) {
    res.status(403).json({ error: 'Accès exclusivement réservé au superadministrateur.' });
    return;
  }
  res.json(store.verifyAuditIntegrity());
});

app.patch('/api/superadmin/ai-settings', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Réservé au superadministrateur.' });
    return;
  }
  const body = req.body || {};
  store.aiSettings = {
    ...store.aiSettings,
    strictGrounding:
      typeof body.strictGrounding === 'boolean'
        ? body.strictGrounding
        : store.aiSettings.strictGrounding,
    requireHumanValidationForPublic:
      typeof body.requireHumanValidationForPublic === 'boolean'
        ? body.requireHumanValidationForPublic
        : store.aiSettings.requireHumanValidationForPublic,
    outdatedThresholdDays:
      typeof body.outdatedThresholdDays === 'number'
        ? Math.max(30, Math.min(1095, body.outdatedThresholdDays))
        : store.aiSettings.outdatedThresholdDays,
  };
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: 'all',
    action: 'Modification paramètres de gouvernance IA',
    target: 'aiSettings',
    outcome: 'autorise',
  });
  res.json({ aiSettings: store.aiSettings });
});

app.get('/api/superadmin/sources', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessSuperadmin(ctx.role)) {
    res.status(403).json({ error: 'Accès exclusivement réservé au superadministrateur.' });
    return;
  }
  res.json({ sources: store.getSourcesRegistry() });
});

app.post('/api/superadmin/ministries', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Réservé au superadministrateur.' });
    return;
  }
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const acronym = String(body.acronym || '').trim().toUpperCase().slice(0, 10);
  const sector = String(body.sector || '').trim();
  if (!name || !acronym) {
    res.status(400).json({ error: 'Nom et sigle du ministère sont obligatoires.' });
    return;
  }
  const id = `min-${acronym.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString().slice(-3)}`;
  const ministry: Ministry = {
    id,
    code: `MIN-${acronym}`,
    name,
    acronym,
    sector: sector || 'Administration publique',
    description: String(body.description || 'Espace ministériel de démonstration créé dans Superadmin.'),
    address: String(body.address || 'Adresse officielle à rattacher'),
    contact: 'À compléter après convention',
    website: '#reference-a-confirmer',
    dataOrigin: 'demo',
  };
  store.ministries.push(ministry);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: 'all',
    action: 'Création espace ministériel',
    target: `${ministry.acronym} — ${ministry.name}`,
    outcome: 'autorise',
  });
  store.persist();
  res.status(201).json({ ministry });
});

// =============================================================================
// MINISTRIES SIGNATORIES, DIGITAL SIGNATURES & MULTI-STEP ISSUANCE WORKFLOWS
// =============================================================================

app.get('/api/ministries/signatories', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const canSeeImages = isStaffRole(ctx.role) && ctx.authenticated;
  const list = store.ministries.map((m) => ({
    id: m.id,
    code: m.code,
    acronym: m.acronym,
    name: m.name,
    ministerName: m.ministerName || '',
    ministerTitle: m.ministerTitle || '',
    hasMinisterSignature: Boolean(m.ministerSignatureDataUrl),
    ministerSignatureUpdatedAt: m.ministerSignatureUpdatedAt,
    ministerSignatureDataUrl: canSeeImages ? m.ministerSignatureDataUrl : undefined,
    directorName: m.directorName || '',
    directorTitle: m.directorTitle || '',
    hasDirectorSignature: Boolean(m.directorSignatureDataUrl),
    directorSignatureUpdatedAt: m.directorSignatureUpdatedAt,
    directorSignatureDataUrl: canSeeImages ? m.directorSignatureDataUrl : undefined,
    prosecutorName: m.prosecutorName || '',
    prosecutorTitle: m.prosecutorTitle || '',
    hasProsecutorSignature: Boolean(m.prosecutorSignatureDataUrl),
    prosecutorSignatureUpdatedAt: m.prosecutorSignatureUpdatedAt,
    prosecutorSignatureDataUrl: canSeeImages ? m.prosecutorSignatureDataUrl : undefined,
  }));
  res.json({ signatories: list });
});

app.patch('/api/superadmin/ministries/:id/signatory', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative modification signature ministérielle non autorisée',
      target: String(req.params.id || ''),
      outcome: 'refuse',
    });
    res.status(403).json({
      error: 'Accès refusé : seul le Superadministrateur peut configurer les ministres et signatures officielles.',
    });
    return;
  }

  const ministry = store.ministries.find((m) => m.id === req.params.id);
  if (!ministry) {
    res.status(404).json({ error: 'Ministère introuvable.' });
    return;
  }

  const body = req.body || {};
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (typeof body.ministerName === 'string') {
    ministry.ministerName = sanitizeText(body.ministerName, 140);
  }
  if (typeof body.ministerTitle === 'string') {
    ministry.ministerTitle = sanitizeText(body.ministerTitle, 180);
  }
  if (body.ministerSignatureDataUrl === null || body.ministerSignatureDataUrl === '') {
    ministry.ministerSignatureDataUrl = undefined;
    ministry.ministerSignatureUpdatedAt = ts;
  } else if (body.ministerSignatureDataUrl !== undefined) {
    if (!isValidSignatureDataUrl(body.ministerSignatureDataUrl)) {
      res.status(400).json({
        error: 'Signature invalide : fournissez une image PNG, JPEG ou WebP encodée en base64 (max 450 Ko). Les fichiers SVG ne sont pas autorisés.',
      });
      return;
    }
    ministry.ministerSignatureDataUrl = body.ministerSignatureDataUrl;
    ministry.ministerSignatureUpdatedAt = ts;
  }

  if (typeof body.directorName === 'string') {
    ministry.directorName = sanitizeText(body.directorName, 140);
  }
  if (typeof body.directorTitle === 'string') {
    ministry.directorTitle = sanitizeText(body.directorTitle, 180);
  }
  if (body.directorSignatureDataUrl === null || body.directorSignatureDataUrl === '') {
    ministry.directorSignatureDataUrl = undefined;
    ministry.directorSignatureUpdatedAt = ts;
  } else if (body.directorSignatureDataUrl !== undefined) {
    if (!isValidSignatureDataUrl(body.directorSignatureDataUrl)) {
      res.status(400).json({
        error: 'Signature du directeur invalide (PNG, JPEG ou WebP, max 450 Ko).',
      });
      return;
    }
    ministry.directorSignatureDataUrl = body.directorSignatureDataUrl;
    ministry.directorSignatureUpdatedAt = ts;
  }

  if (typeof body.prosecutorName === 'string') {
    ministry.prosecutorName = sanitizeText(body.prosecutorName, 140);
  }
  if (typeof body.prosecutorTitle === 'string') {
    ministry.prosecutorTitle = sanitizeText(body.prosecutorTitle, 180);
  }
  if (body.prosecutorSignatureDataUrl === null || body.prosecutorSignatureDataUrl === '') {
    ministry.prosecutorSignatureDataUrl = undefined;
    ministry.prosecutorSignatureUpdatedAt = ts;
  } else if (body.prosecutorSignatureDataUrl !== undefined) {
    if (!isValidSignatureDataUrl(body.prosecutorSignatureDataUrl)) {
      res.status(400).json({
        error: 'Signature du Procureur invalide (PNG, JPEG ou WebP, max 450 Ko).',
      });
      return;
    }
    ministry.prosecutorSignatureDataUrl = body.prosecutorSignatureDataUrl;
    ministry.prosecutorSignatureUpdatedAt = ts;
  }

  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: ministry.id,
    action: 'Mise à jour signataire & signature numérique ministérielle',
    target: `${ministry.acronym} — ${ministry.ministerName || 'Sans nom'}`,
    outcome: 'autorise',
  });
  store.persist();
  res.json({ ministry });
});

app.get('/api/superadmin/workflows', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel' && ctx.role !== 'decideur') {
    res.status(403).json({ error: 'Accès réservé aux administrateurs habilités.' });
    return;
  }
  const workflows = store.applicationTypes.map((t) => ({
    typeId: t.id,
    code: t.code,
    title: t.title,
    shortTitle: t.shortTitle,
    ministryId: t.ministryId,
    ministryName: t.ministryName,
    steps: t.workflowSteps || [],
  }));
  res.json({ workflows });
});

app.put('/api/superadmin/workflows/:typeId', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({
      error: 'Accès refusé : seul le Superadministrateur peut modifier les circuits de délivrance.',
    });
    return;
  }
  const appType = store.applicationTypes.find((t) => t.id === req.params.typeId);
  if (!appType) {
    res.status(404).json({ error: 'Type de démarche introuvable.' });
    return;
  }
  const rawSteps = req.body?.steps;
  if (!Array.isArray(rawSteps) || rawSteps.length === 0 || rawSteps.length > 10) {
    res.status(400).json({ error: 'Le circuit doit comporter entre 1 et 10 étapes.' });
    return;
  }
  const sanitizedSteps: IssuanceWorkflowStepTemplate[] = rawSteps.map((st: Record<string, unknown>, idx: number) => {
    const minId = sanitizeText(st.ministryId, 48) || appType.ministryId;
    const minObj = store.ministries.find((m) => m.id === minId);
    return {
      order: idx + 1,
      id: sanitizeText(st.id, 64) || `step-${appType.code.toLowerCase()}-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
      label: sanitizeText(st.label, 80) || `Étape ${idx + 1}`,
      ministryId: minId,
      ministryAcronym: sanitizeText(st.ministryAcronym, 24) || minObj?.acronym || 'MIN',
      serviceName: sanitizeText(st.serviceName, 140) || minObj?.name || appType.ministryName,
      roleDescription: sanitizeText(st.roleDescription, 280) || '',
      requiresMinisterSignature: Boolean(st.requiresMinisterSignature),
    };
  });

  appType.workflowSteps = sanitizedSteps;
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: appType.ministryId,
    action: `Modification circuit multi-étapes (${sanitizedSteps.length} étapes)`,
    target: `${appType.code} — ${appType.shortTitle}`,
    outcome: 'autorise',
  });
  store.persist();
  res.json({ typeId: appType.id, steps: sanitizedSteps });
});

// =============================================================================
// CITIZEN APPLICATIONS, ELIGIBILITY CRITERIA & DEMO PAYMENTS
// =============================================================================

const VALID_PAYMENT_METHODS: PaymentMethod[] = [
  'mynita',
  'amanata',
  'carte_bancaire',
];

const VALID_APPLICATION_STATUSES: ApplicationStatus[] = [
  'paiement_en_attente',
  'payee_demo',
  'en_instruction',
  'complement_requis',
  'approuvee',
  'prete_au_retrait',
  'rejetee',
];

function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

// Canonical catalog of online administrative requests (with server-side fees)
app.get('/api/application-types', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const includeInactive = req.query.includeInactive === '1' && ctx.role === 'superadmin';
  const types = includeInactive
    ? store.applicationTypes
    : store.applicationTypes.filter((t) => t.active !== false);
  res.json({ types, domains: NATIONAL_CATALOG_DOMAINS, regions: NIGER_REGIONS });
});

app.get('/api/catalog/national', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const includeInactive = req.query.includeInactive === '1' && ctx.role === 'superadmin';
  const procedures = includeInactive
    ? store.applicationTypes
    : store.applicationTypes.filter((t) => t.active !== false);
  res.json({
    domains: NATIONAL_CATALOG_DOMAINS,
    regions: NIGER_REGIONS,
    procedures,
    stats: {
      total: procedures.length,
      popular: procedures.filter((p) => p.popular).length,
      recentlyAdded: procedures.filter((p) => p.recentlyAdded).length,
      ministriesCovered: new Set(procedures.map((p) => p.ministryId)).size,
    },
  });
});

// List citizen applications (strict ministerial isolation for agents; scoped for demo citizen view)
app.get('/api/applications', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const statusFilter = String(req.query.status || 'all');
  const typeFilter = String(req.query.typeId || 'all');
  const q = sanitizeText(req.query.q, 80).toLowerCase();

  let list = store.applications.map((a) => store.hydrateApplication(a));

  if (ctx.role === 'superadmin' || ctx.role === 'decideur') {
    // Full transverse visibility for authenticated national decision-makers
  } else if (ctx.role === 'citoyen') {
    // Citizens see only: their authenticated email's applications, their current browser session refs, or the 3 public demo showcase dossiers
    const refsParam = String(req.query.refs || '').trim();
    const allowedRefs = refsParam
      ? refsParam.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      : [];
    const demoIds = new Set(['app-demo-1', 'app-demo-2', 'app-demo-3']);
    const authEmail = ctx.authenticated && ctx.userEmail ? ctx.userEmail.trim().toLowerCase() : '';
    list = list.filter(
      (a) =>
        (authEmail && a.applicant.email.toLowerCase() === authEmail) ||
        allowedRefs.includes(a.referenceCode) ||
        demoIds.has(a.id)
    );
  } else {
    // Strict ministerial isolation with interministerial co-management
    list = list.filter((a) => canAccessApplication(ctx, a));
  }

  if (statusFilter !== 'all' && VALID_APPLICATION_STATUSES.includes(statusFilter as ApplicationStatus)) {
    list = list.filter((a) => a.status === statusFilter);
  }
  if (typeFilter !== 'all') {
    list = list.filter((a) => a.typeId === typeFilter);
  }
  if (q) {
    list = list.filter((a) => {
      const hay = `${a.referenceCode} ${a.typeTitle} ${a.applicant.fullName} ${a.applicant.email}`.toLowerCase();
      return hay.includes(q);
    });
  }

  res.json({
    applications: list,
    total: list.length,
    activeContext: ctx,
  });
});

// Public tracking lookup by reference code (minimizes PII unless matching email verified)
app.get('/api/applications/track/:referenceCode', (req, res) => {
  const ref = sanitizeText(req.params.referenceCode, 40).toUpperCase();
  const verifyEmail = sanitizeText(req.query.email, 120).toLowerCase();
  const appRecord = store.applications.find((a) => a.referenceCode === ref);
  if (!appRecord) {
    res.status(404).json({ error: 'Aucune demande trouvée pour cette référence.' });
    return;
  }
  const hydrated = store.hydrateApplication(appRecord);
  const verifiedOwner =
    verifyEmail.length > 0 && hydrated.applicant.email.toLowerCase() === verifyEmail;

  if (verifiedOwner) {
    res.json({ application: hydrated, verifiedOwner: true });
    return;
  }

  // Minimal public summary without exposing sensitive personal fields
  res.json({
    verifiedOwner: false,
    application: {
      id: hydrated.id,
      typeId: hydrated.typeId,
      referenceCode: hydrated.referenceCode,
      typeTitle: hydrated.typeTitle,
      ministryName: hydrated.ministryName,
      competentService: hydrated.competentService,
      coManagingMinistryNames: hydrated.coManagingMinistryNames,
      status: hydrated.status,
      feeAmountXof: hydrated.feeAmountXof,
      currency: hydrated.currency,
      payment: hydrated.payment
        ? {
            receiptNumber: hydrated.payment.receiptNumber,
            amountXof: hydrated.payment.amountXof,
            status: hydrated.payment.status,
            paidAt: hydrated.payment.paidAt,
            method: hydrated.payment.method,
          }
        : undefined,
      complementRequestNote: hydrated.complementRequestNote,
      decisionNote: hydrated.decisionNote,
      workflowSteps: (hydrated.workflowSteps || []).map((s) => ({
        id: s.id,
        order: s.order,
        label: s.label,
        ministryId: s.ministryId,
        ministryAcronym: s.ministryAcronym,
        serviceName: s.serviceName,
        roleDescription: s.roleDescription,
        requiresMinisterSignature: s.requiresMinisterSignature,
        status: s.status,
        completedAt: s.completedAt,
      })),
      issuedDocument: hydrated.issuedDocument
        ? {
            documentNumber: hydrated.issuedDocument.documentNumber,
            title: hydrated.issuedDocument.title,
            verificationCode: hydrated.issuedDocument.verificationCode,
            issuedAt: hydrated.issuedDocument.issuedAt,
            emailStatus: hydrated.issuedDocument.emailStatus,
            ministerName: hydrated.issuedDocument.ministerName,
            ministerTitle: hydrated.issuedDocument.ministerTitle,
          }
        : undefined,
      createdAt: hydrated.createdAt,
      updatedAt: hydrated.updatedAt,
      timeline: hydrated.timeline.map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        status: t.status,
        note: t.note,
        actorRole: t.actorRole,
        actorName: t.actorRole === 'citoyen' ? 'Demandeur' : 'Service instructeur',
      })),
    },
  });
});

// Get single application (strict RBAC ministerial isolation & citizen dossier confidentiality)
app.get('/api/applications/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const appRecord = store.applications.find((a) => a.id === req.params.id);
  if (!appRecord) {
    res.status(404).json({ error: 'Demande introuvable.' });
    return;
  }
  const verifyEmail = sanitizeText(req.query.email, 140);
  const demoIds = new Set(['app-demo-1', 'app-demo-2', 'app-demo-3']);
  const allowed = isStaffRole(ctx.role)
    ? canAccessApplication(ctx, appRecord)
    : isApplicationOwner(ctx, appRecord, verifyEmail) || demoIds.has(appRecord.id);

  if (!allowed) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative lecture dossier non autorisé',
      target: appRecord.referenceCode,
      outcome: 'refuse',
    });
    res.status(403).json({
      error: 'Accès refusé : vous ne disposez pas des droits requis pour consulter ce dossier.',
    });
    return;
  }
  res.json({ application: store.hydrateApplication(appRecord) });
});

// Create a new citizen application (strict server-side validation & canonical fee)
app.post('/api/applications', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const body = req.body || {};
  const typeId = sanitizeText(body.typeId, 60);
  const appType = store.applicationTypes.find((t) => t.id === typeId);
  if (!appType || appType.active === false) {
    res.status(400).json({ error: 'Type de démarche inconnu ou temporairement indisponible.' });
    return;
  }

  const isDraft = Boolean(body.isDraft);
  const region = sanitizeText(body.region || 'Niamey', 60) || 'Niamey';
  const dataConsentAccepted = Boolean(body.dataConsentAccepted);
  const honorDeclarationAccepted = Boolean(body.honorDeclarationAccepted);

  if (!isDraft && !dataConsentAccepted) {
    res.status(400).json({
      error: 'Veuillez accepter le consentement au traitement des données personnelles avant de soumettre.',
    });
    return;
  }
  if (!isDraft && appType.requiresHonorDeclaration && !honorDeclarationAccepted) {
    res.status(400).json({
      error: 'Veuillez valider la déclaration sur l’honneur avant de soumettre votre dossier.',
    });
    return;
  }

  const rawApplicant = body.applicant || {};
  const applicant = {
    fullName: sanitizeText(rawApplicant.fullName, 100),
    birthDate: sanitizeText(rawApplicant.birthDate, 20),
    birthPlace: sanitizeText(rawApplicant.birthPlace, 80),
    nationality: sanitizeText(rawApplicant.nationality || 'Nigérienne', 60),
    email: sanitizeText(rawApplicant.email, 120).toLowerCase(),
    phone: sanitizeText(rawApplicant.phone, 30),
    address: sanitizeText(rawApplicant.address, 160),
    idNumber: sanitizeText(rawApplicant.idNumber, 50),
  };

  if (
    !applicant.fullName ||
    (!isDraft && (!applicant.birthDate || !applicant.birthPlace || !applicant.phone || !applicant.address || !applicant.idNumber))
  ) {
    res.status(400).json({
      error: 'Veuillez renseigner tous les champs obligatoires d’état civil et de contact.',
    });
    return;
  }
  if (!isValidEmail(applicant.email)) {
    res.status(400).json({ error: 'Adresse e-mail invalide.' });
    return;
  }

  // Validate dynamic eligibility criteria strictly against canonical schema
  const rawCriteria = (body.criteriaAnswers && typeof body.criteriaAnswers === 'object')
    ? body.criteriaAnswers
    : {};
  const criteriaAnswers: Record<string, string | boolean> = {};
  for (const field of appType.criteriaFields) {
    const rawVal = rawCriteria[field.key];
    if (field.type === 'checkbox') {
      const checked = rawVal === true;
      if (!isDraft && field.required && !checked) {
        res.status(400).json({ error: `Critère obligatoire non confirmé : « ${field.label} ».` });
        return;
      }
      criteriaAnswers[field.key] = checked;
    } else {
      const strVal = sanitizeText(rawVal, field.maxLength || 250);
      if (!isDraft && field.required && !strVal) {
        res.status(400).json({ error: `Critère obligatoire manquant : « ${field.label} ».` });
        return;
      }
      if (field.type === 'select' && strVal && field.options) {
        const validOpt = field.options.some((o) => o.value === strVal);
        if (!validOpt) {
          res.status(400).json({ error: `Valeur non autorisée pour « ${field.label} ».` });
          return;
        }
      }
      criteriaAnswers[field.key] = strVal;
    }
  }

  // Validate document declarations & link securely staged file IDs
  const rawDocs = Array.isArray(body.documentDeclarations) ? body.documentDeclarations : [];
  const documentDeclarations = appType.requiredDocs.map((reqDoc) => {
    const found = rawDocs.find((d: { docId?: string }) => d?.docId === reqDoc.id);
    const requestedFileId = sanitizeText(found?.fileId, 80);
    const verifiedUpload = requestedFileId
      ? store.uploads.find((u) => u.id === requestedFileId && u.docId === reqDoc.id)
      : undefined;
    return {
      docId: reqDoc.id,
      label: reqDoc.label,
      provided: Boolean(found?.provided || verifiedUpload),
      referenceNumber: sanitizeText(found?.referenceNumber, 80),
      fileId: verifiedUpload?.id,
    };
  });

  if (!isDraft) {
    const missingReqDoc = appType.requiredDocs.find((reqDoc) => {
      const decl = documentDeclarations.find((d) => d.docId === reqDoc.id);
      return reqDoc.required && !decl?.provided;
    });
    if (missingReqDoc) {
      res.status(400).json({
        error: `Veuillez téléverser la pièce obligatoire : « ${missingReqDoc.label} ».`,
      });
      return;
    }
  }

  const created = store.createApplication({
    type: appType,
    applicant,
    criteriaAnswers,
    documentDeclarations,
    ctx,
    isDraft,
    region,
    dataConsentAccepted,
    honorDeclarationAccepted,
  });

  res.status(201).json({ application: created });
});

// Upload a citizen document & run automatic multimodal AI pre-analysis
app.post('/api/uploads/analyze', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const body = req.body || {};
    const typeId = sanitizeText(body.typeId, 60);
    const docId = sanitizeText(body.docId, 60);
    const originalName = sanitizeText(body.originalName, 140);
    const mimeType = sanitizeText(body.mimeType, 60);
    const base64Data = String(body.base64Data || '');

    const appType = store.applicationTypes.find((t) => t.id === typeId);
    const reqDoc = appType?.requiredDocs.find((d) => d.id === docId);
    if (!appType || !reqDoc) {
      res.status(400).json({ error: 'Pièce ou démarche non reconnue.' });
      return;
    }

    const stored = storeUploadedDocument({
      base64Data,
      declaredMime: mimeType,
      originalName,
    });

    const uploadRecord = {
      id: stored.fileId,
      storageKey: stored.storageKey,
      docId: reqDoc.id,
      docLabel: reqDoc.label,
      originalName: stored.originalName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
      uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      analysisStatus: 'en_cours' as const,
      humanValidationStatus: 'en_attente' as const,
    };
    store.registerUpload(uploadRecord);

    const applicant = body.applicant && typeof body.applicant === 'object' ? {
      fullName: sanitizeText(body.applicant.fullName, 100),
      birthDate: sanitizeText(body.applicant.birthDate, 20),
      birthPlace: sanitizeText(body.applicant.birthPlace, 80),
      idNumber: sanitizeText(body.applicant.idNumber, 50),
    } : undefined;

    try {
      const analysis = await analyzeUploadedDocumentWithAi({
        buffer: stored.buffer,
        mimeType: stored.mimeType,
        expectedDocLabel: reqDoc.label,
        procedureTitle: appType.title,
        applicant,
      });
      store.updateUploadAnalysis(stored.fileId, { ok: true, analysis });
    } catch (aiErr) {
      const mapped = mapGroqError(aiErr);
      store.updateUploadAnalysis(stored.fileId, { ok: false, error: mapped.message });
    }

    const finalRec = store.uploads.find((u) => u.id === stored.fileId)!;
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: appType.ministryId,
      action: `Téléversement & pré-analyse pièce (${reqDoc.id})`,
      target: `${stored.originalName} · ${finalRec.analysis?.recommendedVerdict || finalRec.analysisStatus}`,
      outcome: 'autorise',
    });

    const publicFile = {
      ...store.toPublicUpload(finalRec),
      previewToken: signUploadPreviewToken(finalRec.id),
    };
    res.status(201).json({ file: publicFile });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Échec du téléversement sécurisé.',
    });
  }
});

// Upload or replace a document on an existing application (e.g., complement_requis)
app.post('/api/applications/:id/documents/:docId/upload', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const body = req.body || {};
    const ownerEmail = sanitizeText(body.ownerEmail || req.query.email, 140);
    const allowed = isStaffRole(ctx.role)
      ? canAccessApplication(ctx, appRecord)
      : isApplicationOwner(ctx, appRecord, ownerEmail);
    if (!allowed) {
      res.status(403).json({
        error: 'Accès refusé : seule la personne titulaire du dossier ou un agent habilité peut déposer cette pièce.',
      });
      return;
    }
    const decl = appRecord.documentDeclarations.find((d) => d.docId === req.params.docId);
    if (!decl) {
      res.status(404).json({ error: 'Type de pièce introuvable sur cette demande.' });
      return;
    }
    const stored = storeUploadedDocument({
      base64Data: String(body.base64Data || ''),
      declaredMime: sanitizeText(body.mimeType, 60),
      originalName: sanitizeText(body.originalName, 140),
    });

    const uploadRecord = {
      id: stored.fileId,
      storageKey: stored.storageKey,
      applicationId: appRecord.id,
      ministryId: appRecord.ministryId,
      docId: decl.docId,
      docLabel: decl.label,
      originalName: stored.originalName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
      uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      analysisStatus: 'en_cours' as const,
      humanValidationStatus: 'en_attente' as const,
    };
    store.registerUpload(uploadRecord);

    try {
      const analysis = await analyzeUploadedDocumentWithAi({
        buffer: stored.buffer,
        mimeType: stored.mimeType,
        expectedDocLabel: decl.label,
        procedureTitle: appRecord.typeTitle,
        applicant: appRecord.applicant,
      });
      store.updateUploadAnalysis(stored.fileId, { ok: true, analysis });
    } catch (aiErr) {
      const mapped = mapGroqError(aiErr);
      store.updateUploadAnalysis(stored.fileId, {
        ok: false,
        error: mapped.message,
      });
    }

    decl.provided = true;
    decl.fileId = stored.fileId;
    appRecord.updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    appRecord.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: appRecord.updatedAt,
      status: appRecord.status,
      actorName: ctx.userName,
      actorRole: ctx.role,
      note: `Nouveau fichier déposé pour « ${decl.label} » (${stored.originalName}) — validation humaine requise.`,
    });
    store.persist();

    res.status(201).json({ application: store.hydrateApplication(appRecord) });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors du remplacement de pièce.',
    });
  }
});

// Re-run automatic AI analysis on an existing uploaded file
app.post('/api/applications/:id/documents/:docId/reanalyze', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const ownerEmail = sanitizeText(req.body?.ownerEmail || req.query.email, 140);
    const allowed = isStaffRole(ctx.role)
      ? canAccessApplication(ctx, appRecord)
      : isApplicationOwner(ctx, appRecord, ownerEmail);
    if (!allowed) {
      res.status(403).json({ error: 'Accès refusé : permissions insuffisantes sur ce dossier.' });
      return;
    }
    const decl = appRecord.documentDeclarations.find((d) => d.docId === req.params.docId);
    const upload = decl?.fileId ? store.uploads.find((u) => u.id === decl.fileId) : undefined;
    if (!decl || !upload) {
      res.status(404).json({ error: 'Aucun fichier associé à cette pièce.' });
      return;
    }
    const buffer = readStoredFile(upload.storageKey);
    if (!buffer) {
      res.status(404).json({ error: 'Fichier physique introuvable sur le serveur.' });
      return;
    }
    const analysis = await analyzeUploadedDocumentWithAi({
      buffer,
      mimeType: upload.mimeType,
      expectedDocLabel: decl.label,
      procedureTitle: appRecord.typeTitle,
      applicant: appRecord.applicant,
    });
    store.updateUploadAnalysis(upload.id, { ok: true, analysis });
    res.json({ application: store.hydrateApplication(appRecord) });
  } catch (err) {
    const mapped = mapGroqError(err);
    res.status(mapped.httpStatus).json({ error: mapped.message, code: mapped.code });
  }
});

// Protected file preview/download (strict token RBAC, owner email match, or signed pre-submission token)
app.get('/api/uploads/:fileId', (req, res) => {
  const upload = store.uploads.find((u) => u.id === req.params.fileId);
  if (!upload) {
    res.status(404).json({ error: 'Fichier introuvable.' });
    return;
  }
  const ctx = parseSessionContext(req.headers);
  const linkedApp = upload.applicationId
    ? store.applications.find((a) => a.id === upload.applicationId)
    : undefined;
  const verifyEmail = sanitizeText(req.query.email, 140);
  const previewToken = typeof req.query.pt === 'string' ? req.query.pt : undefined;

  const isAuthorizedStaff = isStaffRole(ctx.role) && (
    ctx.role === 'superadmin' ||
    ctx.role === 'decideur' ||
    (linkedApp ? canAccessApplication(ctx, linkedApp) : upload.ministryId === ctx.ministryId)
  );
  const isOwner = linkedApp ? isApplicationOwner(ctx, linkedApp, verifyEmail) : false;
  const hasValidPreviewToken = verifyUploadPreviewToken(upload.id, previewToken);

  if (!isAuthorizedStaff && !isOwner && !hasValidPreviewToken) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative accès justificatif non autorisé',
      target: upload.id,
      outcome: 'refuse',
    });
    res.status(403).json({ error: 'Accès refusé à ce justificatif confidentiel.' });
    return;
  }

  const buffer = readStoredFile(upload.storageKey);
  if (!buffer) {
    res.status(404).json({ error: 'Fichier introuvable sur le stockage sécurisé.' });
    return;
  }
  res.setHeader('Content-Type', upload.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${upload.originalName.replace(/"/g, '')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buffer);
});

// Mandatory human validation per document (agents / validators / admins only)
app.patch('/api/admin/applications/:id/documents/:docId/validate', (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canManageWorkflow(ctx.role)) {
      res.status(403).json({
        error: 'Validation humaine réservée aux validateurs et administrateurs habilités.',
      });
      return;
    }
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    if (!canAccessApplication(ctx, appRecord)) {
      store.logAudit({
        actorName: ctx.userName,
        actorRole: ctx.role,
        ministryId: ctx.ministryId,
        action: 'Tentative validation pièce hors ministère',
        target: appRecord.referenceCode,
        outcome: 'refuse',
      });
      res.status(403).json({ error: 'Isolation ministérielle : action refusée.' });
      return;
    }
    const decision = sanitizeText(req.body?.decision, 30) as DocumentHumanStatus;
    if (decision !== 'valide_humain' && decision !== 'refuse_humain' && decision !== 'en_attente') {
      res.status(400).json({ error: 'Décision humaine invalide.' });
      return;
    }
    const note = sanitizeText(req.body?.note, 400);
    const updated = store.validateApplicationDocumentHuman({
      applicationId: appRecord.id,
      docId: req.params.docId,
      decision,
      note,
      ctx,
    });
    res.json({ application: updated });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la validation humaine.',
    });
  }
});

// Execute simulated payment with idempotency and server-derived canonical amount
app.post('/api/applications/:id/pay', (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const body = req.body || {};
    const method = sanitizeText(body.method, 40) as PaymentMethod;
    const payerIdentifier = sanitizeText(body.payerIdentifier, 40);
    const idempotencyKey = sanitizeText(
      body.idempotencyKey || req.headers['idempotency-key'] || '',
      80
    );

    if (!VALID_PAYMENT_METHODS.includes(method)) {
      res.status(400).json({ error: 'Mode de paiement simulé non reconnu.' });
      return;
    }
    if (!payerIdentifier || payerIdentifier.length < 4) {
      res.status(400).json({
        error: 'Veuillez saisir un identifiant de paiement fictif valide (min. 4 caractères).',
      });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ error: 'Clé d’idempotence manquante pour sécuriser la transaction.' });
      return;
    }

    const result = store.recordDemoPayment({
      applicationId: req.params.id,
      method,
      payerIdentifier,
      idempotencyKey,
      ctx,
    });

    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur lors du traitement du règlement.';
    res.status(400).json({ error: message });
  }
});

// =============================================================================
// ELECTRONIC PAYMENTS : PROVIDERS, RECEIPT VERIFICATION, WEBHOOKS & RECONCILIATION
// =============================================================================

app.get('/api/payments/providers', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ providers: getPaymentProvidersStatus() });
});

// Public cryptographic verification of a payment receipt (no PII leak)
app.get('/api/payments/verify/:receiptNumber', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const receiptNumber = sanitizeText(req.params.receiptNumber, 60);
  const code = sanitizeText(req.query.code, 40);
  if (!receiptNumber) {
    res.status(400).json({ error: 'Numéro de quittance requis.' });
    return;
  }
  const result = store.verifyPaymentReceipt(receiptNumber, code || undefined);
  res.status(result.authentic ? 200 : 404).json(result);
});

// Signed webhook receiver ready for authorized Niger payment gateways
app.post('/api/payments/webhook/:provider', (req, res) => {
  const provider = sanitizeText(req.params.provider, 40) as PaymentMethod;
  if (!VALID_PAYMENT_METHODS.includes(provider)) {
    res.status(404).json({ error: 'Prestataire non reconnu.' });
    return;
  }
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || '';
  const sigHeader = String(req.headers['x-signature-256'] || '');
  const sigCheck = verifyWebhookSignature(rawBody, sigHeader || undefined);
  if (!sigCheck.configured) {
    res.status(503).json({
      error: 'Secret webhook non configuré côté serveur (PAYMENT_WEBHOOK_SECRET).',
    });
    return;
  }
  if (!sigCheck.valid) {
    store.logAudit({
      actorName: `Webhook ${provider}`,
      actorRole: 'citoyen',
      ministryId: 'all',
      action: 'Signature webhook invalide rejetée',
      target: provider,
      outcome: 'refuse',
    });
    res.status(401).json({ error: 'Signature cryptographique webhook invalide.' });
    return;
  }
  const gatewayRef = sanitizeText(req.body?.gatewayRef, 80);
  const receiptNumber = sanitizeText(req.body?.receiptNumber, 60);
  const payment = store.payments.find((p) => p.receiptNumber === receiptNumber);
  if (!payment) {
    res.status(404).json({ error: 'Transaction introuvable.' });
    return;
  }
  payment.gatewayRef = gatewayRef || payment.gatewayRef;
  payment.reconciled = true;
  payment.reconciledAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  payment.reconciledBy = `Webhook (${provider})`;
  store.logAudit({
    actorName: `Webhook ${provider}`,
    actorRole: 'superadmin',
    ministryId: 'all',
    action: 'Confirmation webhook passerelle agréée',
    target: payment.receiptNumber,
    outcome: 'autorise',
  });
  store.persist();
  res.json({ ok: true, receiptNumber: payment.receiptNumber });
});

app.get('/api/admin/payments/ledger', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel' && ctx.role !== 'decideur') {
    res.status(403).json({ error: 'Accès réservé à la supervision financière.' });
    return;
  }
  const list = store.payments
    .map((p) => {
      const app = store.applications.find((a) => a.id === p.applicationId);
      return {
        ...p,
        ministryId: app?.ministryId || 'unknown',
        ministryName: app?.ministryName || '—',
        typeTitle: app?.typeTitle || '—',
      };
    })
    .filter((item) => {
      if (ctx.role === 'superadmin' || ctx.role === 'decideur') return true;
      const app = store.applications.find((a) => a.id === item.applicationId);
      return app ? canAccessApplication(ctx, app) : item.ministryId === ctx.ministryId;
    });
  res.json({ ledger: list });
});

app.get('/api/admin/payments/reconcile', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel' && ctx.role !== 'decideur') {
    res.status(403).json({ error: 'Accès réservé à la supervision financière.' });
    return;
  }
  res.json(store.reconcilePayments(ctx, false));
});

app.post('/api/admin/payments/reconcile', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel') {
    res.status(403).json({ error: 'Rapprochement réservé aux administrateurs habilités.' });
    return;
  }
  res.json(store.reconcilePayments(ctx, true));
});

app.get('/api/admin/payments/export.csv', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel' && ctx.role !== 'decideur') {
    res.status(403).json({ error: 'Export comptable réservé à la supervision financière.' });
    return;
  }
  const headers = [
    'Quittance',
    'Code_Verification',
    'Reference_Dossier',
    'Ministere',
    'Demarche',
    'Montant_FCFA',
    'Devise',
    'Canal',
    'Date_Paiement',
    'Rapproche',
    'Reference_Passerelle',
  ];
  const rows = store.payments
    .filter((p) => {
      if (ctx.role === 'superadmin' || ctx.role === 'decideur') return true;
      const app = store.applications.find((a) => a.id === p.applicationId);
      return app ? canAccessApplication(ctx, app) : false;
    })
    .map((p) => {
      const app = store.applications.find((a) => a.id === p.applicationId);
      return [
        p.receiptNumber,
        p.verificationCode || '',
        p.referenceCode,
        app?.ministryName || '',
        app?.typeTitle || '',
        p.amountXof,
        p.currency,
        p.method,
        p.paidAt,
        p.reconciled ? 'OUI' : 'NON',
        p.gatewayRef || '',
      ]
        .map(escapeCsvCell)
        .join(';');
    });
  const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'attachment; filename="ads-gov360-journal-paiements.csv"');
  res.send(csv);
});

// Citizen submits requested complement (verified owner or authorized staff)
app.patch('/api/applications/:id/complement', (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const ownerEmail = sanitizeText(req.body?.ownerEmail || req.query.email, 140);
    const allowed = isStaffRole(ctx.role)
      ? canAccessApplication(ctx, appRecord)
      : isApplicationOwner(ctx, appRecord, ownerEmail);
    if (!allowed) {
      res.status(403).json({
        error: 'Accès refusé : seule la personne titulaire du dossier peut transmettre ce complément.',
      });
      return;
    }
    const responseNote = sanitizeText(req.body?.responseNote, 800);
    if (!responseNote || responseNote.length < 5) {
      res.status(400).json({ error: 'Veuillez détailler les éléments complémentaires transmis.' });
      return;
    }
    const updated = store.submitCitizenComplement({
      applicationId: req.params.id,
      responseNote,
      ctx,
    });
    if (!updated) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    res.json({ application: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur complément.' });
  }
});

// Admin instruction workflow (RBAC + ministerial isolation + allowed state transitions)
app.patch('/api/admin/applications/:id/status', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canManageWorkflow(ctx.role)) {
      res.status(403).json({
        error: 'Seuls les validateurs et administrateurs habilités peuvent instruire les demandes.',
      });
      return;
    }
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    if (!canAccessApplication(ctx, appRecord)) {
      store.logAudit({
        actorName: ctx.userName,
        actorRole: ctx.role,
        ministryId: ctx.ministryId,
        action: 'Tentative instruction demande hors ministère',
        target: appRecord.referenceCode,
        outcome: 'refuse',
      });
      res.status(403).json({
        error: 'Isolation ministérielle : vous ne pouvez pas traiter cette demande.',
      });
      return;
    }
    const targetStatus = sanitizeText(req.body?.status, 40) as ApplicationStatus;
    const note = sanitizeText(req.body?.note, 600);
    if (!VALID_APPLICATION_STATUSES.includes(targetStatus)) {
      res.status(400).json({ error: 'Statut cible invalide.' });
      return;
    }

    if (targetStatus === 'approuvee' || targetStatus === 'prete_au_retrait') {
      const hydrated = store.hydrateApplication(appRecord);
      const refusedDocs = hydrated.documentDeclarations.filter(
        (d) => d.uploadedFile?.humanValidationStatus === 'refuse_humain'
      );
      if (refusedDocs.length > 0) {
        res.status(400).json({
          error: `Impossible d'approuver : ${refusedDocs.length} pièce(s) justificative(s) refusée(s) par validation humaine.`,
        });
        return;
      }
    }

    let updated = store.transitionApplicationStatus({
      applicationId: appRecord.id,
      targetStatus,
      note,
      ctx,
    });

    // Automatically generate official PDF and attempt SMTP email dispatch on approval / ready
    if (
      (targetStatus === 'approuvee' || targetStatus === 'prete_au_retrait') &&
      resolveTemplateForApplicationType(appRecord.typeId) &&
      (!appRecord.issuedDocument || Boolean(req.body?.regenerateDocument))
    ) {
      try {
        const minSignatory = resolveSignatoryForApplication(appRecord);
        const issued = await generateAndIssueOfficialDocument({
          application: appRecord,
          ctx,
          sendEmail: req.body?.sendEmail !== false,
          signatory: minSignatory,
        });
        appRecord.issuedDocument = issued;
        appRecord.updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
        appRecord.timeline.push({
          id: `tl-${Date.now()}-doc`,
          timestamp: appRecord.updatedAt,
          status: appRecord.status,
          actorName: ctx.userName,
          actorRole: ctx.role,
          note:
            issued.emailStatus === 'envoye'
              ? `Document officiel PDF généré (${issued.verificationCode}) et envoyé par e-mail à ${issued.emailSentTo}.`
              : `Document officiel PDF généré (${issued.verificationCode}). Envoi e-mail : ${issued.emailStatus === 'en_attente_smtp' ? 'en attente de configuration SMTP' : 'échec technique'}.`,
        });
        store.logAudit({
          actorName: ctx.userName,
          actorRole: ctx.role,
          ministryId: appRecord.ministryId,
          action: `Génération acte officiel PDF (${issued.template}) · email=${issued.emailStatus}`,
          target: `${appRecord.referenceCode} · ${issued.verificationCode}`,
          outcome: 'autorise',
        });
        store.persist();
        updated = store.hydrateApplication(appRecord);
      } catch (docErr) {
        console.error('Official PDF auto-generation warning:', docErr);
      }
    }

    res.json({ application: updated, issuedDocument: updated.issuedDocument });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur transition.' });
  }
});

// =============================================================================
// OFFICIAL GENERATED PDF DOCUMENTS & SMTP EMAIL DISPATCH
// =============================================================================

// Admin: list active agents for the caller's ministry (strictly isolated)
app.get('/api/admin/ministry-agents', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!['redacteur', 'validateur', 'admin_ministeriel', 'superadmin'].includes(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux agents et administrateurs habilités.' });
    return;
  }
  const agents = store.users
    .filter((u) => u.active && u.role !== 'citoyen')
    .filter((u) => {
      if (ctx.role === 'superadmin' || ctx.ministryId === 'all') return true;
      return u.ministryId === ctx.ministryId || u.ministryId === 'all';
    })
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      ministryId: u.ministryId,
    }));
  res.json({ agents });
});

// Admin: assign application to an agent of the same ministry
app.post('/api/admin/applications/:id/assign', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({
      error: 'Seuls les validateurs, administrateurs ministériels et Superadmin peuvent affecter un dossier.',
    });
    return;
  }
  const appRecord = store.applications.find((a) => a.id === req.params.id);
  if (!appRecord) {
    res.status(404).json({ error: 'Demande introuvable.' });
    return;
  }
  if (!canAccessApplication(ctx, appRecord)) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative affectation hors ministère',
      target: appRecord.referenceCode,
      outcome: 'refuse',
    });
    res.status(403).json({ error: 'Isolation ministérielle : accès refusé à ce dossier.' });
    return;
  }
  const assigneeUserId = sanitizeText(req.body?.assigneeUserId, 80);
  if (!assigneeUserId) {
    res.status(400).json({ error: 'Agent destinataire manquant.' });
    return;
  }
  try {
    const updated = store.assignApplication({
      applicationId: appRecord.id,
      assigneeUserId,
      ctx,
    });
    res.json({ application: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Affectation impossible.' });
  }
});

app.post('/api/admin/applications/:id/issued-document/generate', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canManageWorkflow(ctx.role)) {
      res.status(403).json({
        error: 'Seuls les validateurs et administrateurs habilités peuvent générer un acte officiel.',
      });
      return;
    }
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    if (!canAccessApplication(ctx, appRecord)) {
      store.logAudit({
        actorName: ctx.userName,
        actorRole: ctx.role,
        ministryId: ctx.ministryId,
        action: 'Tentative génération PDF hors ministère',
        target: appRecord.referenceCode,
        outcome: 'refuse',
      });
      res.status(403).json({ error: 'Isolation ministérielle : accès refusé.' });
      return;
    }
    if (!resolveTemplateForApplicationType(appRecord.typeId)) {
      res.status(400).json({
        error:
          "Aucun gabarit officiel automatisé n’est associé à ce type de démarche (disponible pour : Acte de naissance, Casier judiciaire B3, Certificat de nationalité, Attestation Bac OBN, Avis de disponibilité passeport, Pack création d'entreprise RCCM/NIF).",
      });
      return;
    }
    const overrideRecipient = sanitizeText(req.body?.email, 140) || undefined;
    const sendEmail = req.body?.sendEmail !== false;
    const issued = await generateAndIssueOfficialDocument({
      application: appRecord,
      ctx,
      sendEmail,
      overrideRecipient,
      signatory: resolveSignatoryForApplication(appRecord),
    });
    appRecord.issuedDocument = issued;
    appRecord.updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    appRecord.timeline.push({
      id: `tl-${Date.now()}-gen`,
      timestamp: appRecord.updatedAt,
      status: appRecord.status,
      actorName: ctx.userName,
      actorRole: ctx.role,
      note:
        issued.emailStatus === 'envoye'
          ? `Acte officiel PDF émis (${issued.verificationCode}) et envoyé à ${issued.emailSentTo}.`
          : `Acte officiel PDF émis (${issued.verificationCode}). Envoi e-mail : ${issued.emailStatus === 'en_attente_smtp' ? 'SMTP non configuré' : 'échec'}.`,
    });
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: appRecord.ministryId,
      action: `Émission manuelle PDF (${issued.template}) · email=${issued.emailStatus}`,
      target: `${appRecord.referenceCode} · ${issued.verificationCode}`,
      outcome: 'autorise',
    });
    store.persist();
    res.status(201).json({
      application: store.hydrateApplication(appRecord),
      issuedDocument: issued,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la génération du PDF officiel.',
    });
  }
});

// Multi-step inter-ministerial workflow advancement & ministerial digital signature
function resolveSignatoryForApplication(appRecord: {
  typeId?: string;
  ministryId: string;
  workflowSteps?: {
    ministryId: string;
    requiresMinisterSignature?: boolean;
    signatorySlot?: 'minister' | 'director' | 'prosecutor';
  }[];
  ministerSignature?: {
    ministerName: string;
    ministerTitle: string;
    signatureDataUrl?: string;
    signedAt: string;
    signatorySlot?: 'minister' | 'director' | 'prosecutor';
    coSignatoryName?: string;
    coSignatoryTitle?: string;
    coSignatorySignatureDataUrl?: string;
  };
}) {
  const sigStep = appRecord.workflowSteps?.find((s) => s.requiresMinisterSignature);
  const sigMinId = sigStep?.ministryId || appRecord.ministryId;
  const ministry =
    store.ministries.find((m) => m.id === sigMinId) ||
    store.ministries.find((m) => m.id === appRecord.ministryId);
  const isCasier =
    appRecord.typeId === 'app-casier-judiciaire' || sigStep?.signatorySlot === 'director';

  if (isCasier) {
    return {
      directorName:
        (appRecord.ministerSignature?.signatorySlot === 'director'
          ? appRecord.ministerSignature.ministerName
          : undefined) ||
        ministry?.directorName ||
        'Greffe en Chef — TGI Hors Classe de Niamey',
      directorTitle:
        (appRecord.ministerSignature?.signatorySlot === 'director'
          ? appRecord.ministerSignature.ministerTitle
          : undefined) ||
        ministry?.directorTitle ||
        'Le Greffier en Chef',
      directorSignatureDataUrl:
        (appRecord.ministerSignature?.signatorySlot === 'director'
          ? appRecord.ministerSignature.signatureDataUrl
          : undefined) || ministry?.directorSignatureDataUrl,
      prosecutorName:
        appRecord.ministerSignature?.coSignatoryName ||
        ministry?.prosecutorName ||
        'Parquet du TGI Hors Classe de Niamey',
      prosecutorTitle:
        appRecord.ministerSignature?.coSignatoryTitle ||
        ministry?.prosecutorTitle ||
        'Le Procureur de la République',
      prosecutorSignatureDataUrl:
        appRecord.ministerSignature?.coSignatorySignatureDataUrl ||
        ministry?.prosecutorSignatureDataUrl,
      ministerSignedAt: appRecord.ministerSignature?.signedAt,
      signatorySlot: 'director' as const,
    };
  }

  return {
    ministerName: appRecord.ministerSignature?.ministerName || ministry?.ministerName,
    ministerTitle: appRecord.ministerSignature?.ministerTitle || ministry?.ministerTitle,
    ministerSignatureDataUrl:
      appRecord.ministerSignature?.signatureDataUrl || ministry?.ministerSignatureDataUrl,
    ministerSignedAt: appRecord.ministerSignature?.signedAt,
    directorName: ministry?.directorName,
    directorTitle: ministry?.directorTitle,
    directorSignatureDataUrl: ministry?.directorSignatureDataUrl,
    signatorySlot: 'minister' as const,
  };
}

function ensureAppWorkflowSteps(appRecord: typeof store.applications[number]) {
  if (!appRecord.workflowSteps || appRecord.workflowSteps.length === 0) {
    const appType = store.applicationTypes.find((t) => t.id === appRecord.typeId);
    const tpl = appType?.workflowSteps || DEFAULT_WORKFLOW_TEMPLATES[appRecord.typeId];
    if (tpl && tpl.length > 0) {
      appRecord.workflowSteps = instantiateWorkflowSteps(tpl);
    }
  }
  return appRecord.workflowSteps || [];
}

app.post('/api/admin/applications/:id/workflow/advance', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({
      error: 'Action réservée aux validateurs et administrateurs ministériels habilités.',
    });
    return;
  }
  const appRecord = store.applications.find((a) => a.id === req.params.id);
  if (!appRecord) {
    res.status(404).json({ error: 'Demande introuvable.' });
    return;
  }
  const steps = ensureAppWorkflowSteps(appRecord);
  const stepId = sanitizeText(req.body?.stepId, 64);
  const action = sanitizeText(req.body?.action, 20) || 'valide';
  const note = sanitizeText(req.body?.note, 500);

  const idx = steps.findIndex((s) => (stepId ? s.id === stepId : s.status === 'en_cours'));
  if (idx === -1) {
    res.status(400).json({ error: 'Aucune étape active trouvée pour ce dossier.' });
    return;
  }
  const currentStep = steps[idx];
  const canActOnStep =
    ctx.role === 'superadmin' ||
    ctx.ministryId === 'all' ||
    ctx.ministryId === currentStep.ministryId ||
    canAccessApplication(ctx, appRecord);
  if (!canActOnStep) {
    res.status(403).json({
      error: `Cette étape relève de ${currentStep.ministryAcronym} (${currentStep.serviceName}).`,
    });
    return;
  }
  if (currentStep.requiresMinisterSignature && action === 'valide') {
    const isGreffier = currentStep.signatorySlot === 'director';
    res.status(400).json({
      error: isGreffier
        ? 'Cette étape finale applique automatiquement les signatures du Greffier en Chef et du Procureur de la République configurées par le Superadmin. Utilisez le bouton « Valider & générer le PDF officiel ».'
        : 'Cette étape finale applique automatiquement la signature officielle configurée par le Superadmin. Utilisez le bouton « Valider & générer le PDF officiel ».',
    });
    return;
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (action === 'rejete') {
    currentStep.status = 'rejete';
    currentStep.actorName = ctx.userName;
    currentStep.actorRole = ctx.role;
    currentStep.completedAt = ts;
    currentStep.note = note || 'Étape refusée lors de la vérification.';
    appRecord.status = 'rejetee';
  } else if (action === 'renvoye') {
    currentStep.status = 'renvoye';
    currentStep.actorName = ctx.userName;
    currentStep.actorRole = ctx.role;
    currentStep.completedAt = ts;
    currentStep.note = note || 'Complément requis avant poursuite du circuit.';
    appRecord.status = 'complement_requis';
    appRecord.complementRequestNote = currentStep.note;
  } else {
    currentStep.status = 'valide';
    currentStep.actorName = ctx.userName;
    currentStep.actorRole = ctx.role;
    currentStep.completedAt = ts;
    currentStep.note = note || `Étape validée par ${currentStep.ministryAcronym}.`;
    if (idx + 1 < steps.length) {
      steps[idx + 1].status = 'en_cours';
    }
    if (appRecord.status === 'paiement_en_attente' || appRecord.status === 'payee_demo' || appRecord.status === 'complement_requis') {
      appRecord.status = 'en_instruction';
    }
  }

  appRecord.updatedAt = ts;
  appRecord.timeline.push({
    id: `tl-${Date.now()}-wf`,
    timestamp: ts,
    status: appRecord.status,
    actorName: ctx.userName,
    actorRole: ctx.role,
    note: `Circuit [${currentStep.order}/${steps.length} · ${currentStep.ministryAcronym}] ${currentStep.label} — ${
      action === 'rejete' ? 'rejeté' : action === 'renvoye' ? 'complément demandé' : 'validé'
    }${note ? ` : ${note}` : ''}`,
  });

  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: currentStep.ministryId,
    action: `Validation étape circuit ${currentStep.ministryAcronym} (${action})`,
    target: `${appRecord.referenceCode} — ${currentStep.label}`,
    outcome: 'autorise',
  });
  store.persist();
  res.json({ application: store.hydrateApplication(appRecord) });
});

app.post('/api/admin/applications/:id/workflow/sign', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (ctx.role !== 'admin_ministeriel' && ctx.role !== 'superadmin' && ctx.role !== 'validateur') {
      res.status(403).json({
        error: 'Seul le Cabinet ministériel habilité ou le Superadministrateur peut apposer la signature numérique.',
      });
      return;
    }
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const steps = ensureAppWorkflowSteps(appRecord);
    const sigIdx = steps.findIndex((s) => s.requiresMinisterSignature);
    const sigStep = sigIdx >= 0 ? steps[sigIdx] : undefined;
    const signingMinistryId = sigStep?.ministryId || appRecord.ministryId;
    const ministry =
      store.ministries.find((m) => m.id === signingMinistryId) ||
      store.ministries.find((m) => m.id === appRecord.ministryId);

    if (
      ctx.role !== 'superadmin' &&
      ctx.ministryId !== 'all' &&
      ctx.ministryId !== signingMinistryId &&
      !canAccessApplication(ctx, appRecord)
    ) {
      res.status(403).json({
        error: `Signature réservée au ministère signataire (${ministry?.acronym || signingMinistryId}).`,
      });
      return;
    }

    const isJudicialDirectorSign =
      appRecord.typeId === 'app-casier-judiciaire' || sigStep?.signatorySlot === 'director';

    // Ensure prior non-signature steps are validated before final signature
    const unvalidatedPrior = steps.filter(
      (s, i) => (sigIdx >= 0 ? i < sigIdx : false) && s.status !== 'valide' && s.status !== 'signe'
    );
    if (unvalidatedPrior.length > 0 && !Boolean(req.body?.forceSkipPrior)) {
      res.status(400).json({
        error: `Veuillez d'abord valider les étapes préalables (${unvalidatedPrior.map((u) => u.ministryAcronym).join(', ')}) avant la signature finale.`,
      });
      return;
    }

    // Signatures & signatory identities are managed exclusively by Superadmin.
    // Never accept client-side signature or name overrides during document issuance.
    const signatureDataUrl: string | undefined = isJudicialDirectorSign
      ? ministry?.directorSignatureDataUrl
      : ministry?.ministerSignatureDataUrl;
    const coSignatorySignatureDataUrl: string | undefined = isJudicialDirectorSign
      ? ministry?.prosecutorSignatureDataUrl
      : undefined;

    const ministerName = isJudicialDirectorSign
      ? ministry?.directorName || 'Greffe en Chef — TGI Hors Classe de Niamey'
      : ministry?.ministerName || ministry?.name || 'Ministre compétent';
    const ministerTitle = isJudicialDirectorSign
      ? ministry?.directorTitle || 'Le Greffier en Chef'
      : ministry?.ministerTitle || 'Le Ministre';
    const coSignatoryName = isJudicialDirectorSign
      ? ministry?.prosecutorName || 'Parquet du TGI Hors Classe de Niamey'
      : undefined;
    const coSignatoryTitle = isJudicialDirectorSign
      ? ministry?.prosecutorTitle || 'Le Procureur de la République'
      : undefined;

    const note = sanitizeText(req.body?.note, 400);
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const sigHash = crypto
      .createHash('sha256')
      .update(`${appRecord.referenceCode}|${signingMinistryId}|${ministerName}|${coSignatoryName || ''}|${ts}`)
      .digest('hex');
    const verCode = `DOC-${sigHash.slice(0, 4).toUpperCase()}-${sigHash.slice(4, 8).toUpperCase()}`;

    appRecord.ministerSignature = {
      ministryId: signingMinistryId,
      ministryName: ministry?.name || appRecord.ministryName,
      ministerName,
      ministerTitle,
      signatureDataUrl,
      signedAt: ts,
      signedByUser: ctx.userName,
      signatureHash: sigHash,
      verificationCode: verCode,
      signatorySlot: isJudicialDirectorSign ? 'director' : 'minister',
      coSignatoryName,
      coSignatoryTitle,
      coSignatorySignatureDataUrl,
    };

    if (sigStep) {
      sigStep.status = 'signe';
      sigStep.actorName = ctx.userName;
      sigStep.actorRole = ctx.role;
      sigStep.completedAt = ts;
      sigStep.note = note || `Signé numériquement par ${ministerName} (${ministerTitle}).`;
      sigStep.signatureHash = sigHash;
      sigStep.signedByMinisterName = ministerName;
      sigStep.signedByMinisterTitle = ministerTitle;
      sigStep.signatureDataUrlSnapshot = signatureDataUrl;
    }

    appRecord.status = 'approuvee';
    appRecord.decisionNote = note || `Dossier approuvé et signé numériquement par ${ministerName}.`;
    appRecord.updatedAt = ts;
    appRecord.timeline.push({
      id: `tl-${Date.now()}-msign`,
      timestamp: ts,
      status: 'approuvee',
      actorName: ministerName,
      actorRole: ctx.role,
      note: isJudicialDirectorSign
        ? `Signature numérique du Greffier en Chef apposée (visé au Parquet — ${coSignatoryTitle}) · empreinte ${sigHash.slice(0, 12).toUpperCase()}.`
        : `Signature numérique ministérielle apposée (${ministry?.acronym || ''}) · empreinte ${sigHash.slice(0, 12).toUpperCase()}.`,
    });

    // Immediately regenerate official signed PDF embedding the authentic authority names, titles & digital signatures!
    if (resolveTemplateForApplicationType(appRecord.typeId)) {
      const issued = await generateAndIssueOfficialDocument({
        application: appRecord,
        ctx,
        sendEmail: req.body?.sendEmail !== false,
        signatory: isJudicialDirectorSign
          ? {
              directorName: ministerName,
              directorTitle: ministerTitle,
              directorSignatureDataUrl: signatureDataUrl,
              prosecutorName: coSignatoryName,
              prosecutorTitle: coSignatoryTitle,
              prosecutorSignatureDataUrl: coSignatorySignatureDataUrl,
              ministerSignedAt: ts,
              signatorySlot: 'director',
            }
          : {
              ministerName,
              ministerTitle,
              ministerSignatureDataUrl: signatureDataUrl,
              ministerSignedAt: ts,
              directorName: ministry?.directorName,
              directorTitle: ministry?.directorTitle,
              directorSignatureDataUrl: ministry?.directorSignatureDataUrl,
              signatorySlot: 'minister',
            },
      });
      appRecord.issuedDocument = issued;
      appRecord.timeline.push({
        id: `tl-${Date.now()}-pdf`,
        timestamp: ts,
        status: appRecord.status,
        actorName: ctx.userName,
        actorRole: ctx.role,
        note: `Acte officiel PDF signé généré (${issued.verificationCode}) — prêt au téléchargement.`,
      });
    }

    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: signingMinistryId,
      action: isJudicialDirectorSign
        ? `Signature numérique du Greffier en Chef (${ministerName}) — Casier B3 & délivrance`
        : `Signature numérique du Ministre (${ministerName}) & délivrance`,
      target: `${appRecord.referenceCode} · ${sigHash.slice(0, 12).toUpperCase()}`,
      outcome: 'autorise',
    });
    store.persist();
    res.json({
      application: store.hydrateApplication(appRecord),
      issuedDocument: appRecord.issuedDocument,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la signature numérique ministérielle.',
    });
  }
});

app.post('/api/admin/applications/:id/issued-document/send-email', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    if (!canManageWorkflow(ctx.role)) {
      res.status(403).json({
        error: 'Action réservée aux validateurs et administrateurs habilités.',
      });
      return;
    }
    const appRecord = store.applications.find((a) => a.id === req.params.id);
    if (!appRecord) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    if (!canAccessApplication(ctx, appRecord)) {
      res.status(403).json({ error: 'Isolation ministérielle : accès refusé.' });
      return;
    }
    const overrideRecipient = sanitizeText(req.body?.email, 140) || undefined;
    const issued = await dispatchIssuedDocumentEmail({
      application: appRecord,
      overrideRecipient,
    });
    appRecord.updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    appRecord.timeline.push({
      id: `tl-${Date.now()}-mail`,
      timestamp: appRecord.updatedAt,
      status: appRecord.status,
      actorName: ctx.userName,
      actorRole: ctx.role,
      note:
        issued.emailStatus === 'envoye'
          ? `Document officiel (${issued.verificationCode}) transmis par e-mail à ${issued.emailSentTo}.`
          : `Tentative d'envoi e-mail (${issued.verificationCode}) : ${issued.emailError || issued.emailStatus}.`,
    });
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: appRecord.ministryId,
      action: `Envoi e-mail acte officiel · status=${issued.emailStatus}`,
      target: `${appRecord.referenceCode} · ${issued.emailSentTo || ''}`,
      outcome: 'autorise',
    });
    store.persist();
    res.json({
      application: store.hydrateApplication(appRecord),
      issuedDocument: issued,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors de l’envoi de l’e-mail.',
    });
  }
});

// Download / preview generated official PDF (strict token RBAC for staff, verified owner email for citizens)
app.get('/api/applications/:id/issued-document/download', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  const appRecord = store.applications.find((a) => a.id === req.params.id);
  if (!appRecord || !appRecord.issuedDocument) {
    res.status(404).json({ error: 'Aucun document officiel généré pour ce dossier.' });
    return;
  }
  const verifyEmail = sanitizeText(req.query.email, 140);
  const isOwnerMatch = isApplicationOwner(ctx, appRecord, verifyEmail);
  const isAuthorizedStaff = isStaffRole(ctx.role) && canAccessApplication(ctx, appRecord);

  if (!isAuthorizedStaff && !isOwnerMatch) {
    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: 'Tentative téléchargement document officiel non autorisé',
      target: appRecord.referenceCode,
      outcome: 'refuse',
    });
    res.status(403).json({
      error: 'Accès refusé : ce document officiel est strictement réservé à son titulaire ou au service habilité.',
    });
    return;
  }
  const pdfBuffer = readIssuedPdf(appRecord.issuedDocument.storageKey);
  if (!pdfBuffer) {
    res.status(404).json({ error: 'Fichier PDF introuvable sur le serveur.' });
    return;
  }
  const downloadFlag = String(req.query.download || '') === '1';
  const disposition = downloadFlag ? 'attachment' : 'inline';
  const safeName = appRecord.issuedDocument.fileName.replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdfBuffer);
});

// Public authenticity check for generated official documents (zero PII leak)
app.get('/api/issued-documents/verify/:verificationCode', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const code = sanitizeText(req.params.verificationCode, 40);
  if (!code) {
    res.status(400).json({ error: 'Code de vérification requis.' });
    return;
  }
  const result = verifyIssuedDocumentRecord(store.applications, code);
  res.status(result.authentic ? 200 : 404).json(result);
});

// =============================================================================
// SUPERADMIN — DATABASE STATUS, SQL BOOTSTRAP EXPORT & DEMO RESET
// =============================================================================

const ALLOWED_DB_SCRIPTS = new Set([
  'mysql_install.sql',
  'setup_mysql.sh',
  'setup_mysql.bat',
  'schema.sql',
  'seed.sql',
  'setup.sh',
]);
const DB_SCRIPTS_DIR = path.resolve(__dirname, 'database');

app.get('/api/superadmin/database/status', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canAccessSuperadmin(ctx.role)) {
    res.status(403).json({ error: 'Accès exclusivement réservé au superadministrateur.' });
    return;
  }
  res.json(store.getDatabaseStatus());
});

app.get('/api/superadmin/database/export/:file', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Export réservé au superadministrateur.' });
    return;
  }
  const file = String(req.params.file || '');
  if (!ALLOWED_DB_SCRIPTS.has(file)) {
    res.status(400).json({ error: 'Fichier SQL non autorisé.' });
    return;
  }
  const resolved = path.resolve(DB_SCRIPTS_DIR, file);
  if (!resolved.startsWith(DB_SCRIPTS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Script de base de données introuvable.' });
    return;
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  const mime = file.endsWith('.sh')
    ? 'text/x-shellscript; charset=utf-8'
    : file.endsWith('.bat')
    ? 'application/x-bat; charset=utf-8'
    : 'application/sql; charset=utf-8';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="ads-gov360-${file}"`);
  res.send(content);
});

app.post('/api/superadmin/database/reset-demo', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Réinitialisation réservée au superadministrateur.' });
    return;
  }
  store.resetDemoDatabase(ctx);
  res.json({ ok: true, status: store.getDatabaseStatus() });
});

// =============================================================================
// TRANSVERSAL CITIZEN SERVICES: APPOINTMENTS, COMPLAINTS, QUEUE, OBSERVATORY
// =============================================================================

app.get('/api/observatory/overview', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(store.getObservatoryOverview());
});

app.get('/api/appointments', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const email = sanitizeText(req.query.email, 120).toLowerCase();
  const ref = sanitizeText(req.query.ref, 40).toUpperCase();
  const isStaff = ['redacteur', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin'].includes(ctx.role);
  if (isStaff) {
    const list = store.appointments.filter((a) =>
      ctx.role === 'superadmin' || ctx.ministryId === 'all' ? true : a.ministryId === ctx.ministryId
    );
    res.json({ appointments: list });
    return;
  }
  if (!email && !ref) {
    res.json({ appointments: [] });
    return;
  }
  const list = store.appointments.filter((a) => {
    if (ref && email) return a.referenceCode === ref && a.citizenEmail === email;
    if (email) return a.citizenEmail === email;
    return false;
  });
  res.json({ appointments: list });
});

app.post('/api/appointments', (req, res) => {
  const body = req.body || {};
  const ministryId = sanitizeText(body.ministryId, 40);
  const serviceName = sanitizeText(body.serviceName, 140);
  const region = sanitizeText(body.region || 'Niamey', 60);
  const citizenName = sanitizeText(body.citizenName, 100);
  const citizenEmail = sanitizeText(body.citizenEmail, 120).toLowerCase();
  const citizenPhone = sanitizeText(body.citizenPhone, 30);
  const purpose = sanitizeText(body.purpose, 200);
  const date = sanitizeText(body.date, 20);
  const slot = sanitizeText(body.slot, 30);

  if (!store.ministries.some((m) => m.id === ministryId)) {
    res.status(400).json({ error: 'Ministère inconnu.' });
    return;
  }
  if (!serviceName || !citizenName || !isValidEmail(citizenEmail) || !purpose || !date || !slot) {
    res.status(400).json({ error: 'Veuillez renseigner tous les champs obligatoires du rendez-vous.' });
    return;
  }
  const record = store.createAppointment({
    ministryId,
    serviceName,
    region,
    citizenName,
    citizenEmail,
    citizenPhone,
    purpose,
    date,
    slot,
  });
  res.status(201).json({ appointment: record });
});

app.patch('/api/admin/appointments/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux services habilités.' });
    return;
  }
  const target = store.appointments.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Rendez-vous introuvable.' });
    return;
  }
  if (ctx.role !== 'superadmin' && ctx.ministryId !== 'all' && target.ministryId !== ctx.ministryId) {
    res.status(403).json({ error: 'Isolation ministérielle : accès refusé.' });
    return;
  }
  const status = sanitizeText(req.body?.status, 30) as AppointmentStatus;
  if (!['en_attente', 'confirme', 'honore', 'annule'].includes(status)) {
    res.status(400).json({ error: 'Statut de rendez-vous invalide.' });
    return;
  }
  const note = req.body?.adminNote !== undefined ? sanitizeText(req.body.adminNote, 300) : undefined;
  const updated = store.updateAppointmentStatus(target.id, status, note, ctx);
  res.json({ appointment: updated });
});

app.get('/api/complaints', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const email = sanitizeText(req.query.email, 120).toLowerCase();
  const ref = sanitizeText(req.query.ref, 40).toUpperCase();
  const isStaff = ['redacteur', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin'].includes(ctx.role);
  if (isStaff) {
    const list = store.complaints.filter((c) =>
      ctx.role === 'superadmin' || ctx.ministryId === 'all' ? true : c.ministryId === ctx.ministryId
    );
    res.json({ complaints: list });
    return;
  }
  if (!email && !ref) {
    res.json({ complaints: [] });
    return;
  }
  const list = store.complaints.filter((c) => {
    if (ref && email) return c.referenceCode === ref && c.citizenEmail === email;
    if (email) return c.citizenEmail === email;
    return false;
  });
  res.json({ complaints: list });
});

app.post('/api/complaints', (req, res) => {
  const body = req.body || {};
  const ministryId = sanitizeText(body.ministryId, 40);
  const applicationRef = sanitizeText(body.applicationRef, 40).toUpperCase() || undefined;
  const category = sanitizeText(body.category, 30) as CitizenComplaint['category'];
  const subject = sanitizeText(body.subject, 160);
  const description = sanitizeText(body.description, 1200);
  const citizenName = sanitizeText(body.citizenName, 100);
  const citizenEmail = sanitizeText(body.citizenEmail, 120).toLowerCase();

  if (!store.ministries.some((m) => m.id === ministryId)) {
    res.status(400).json({ error: 'Ministère inconnu.' });
    return;
  }
  if (!['retard', 'erreur_dossier', 'accueil', 'document_manquant', 'autre'].includes(category)) {
    res.status(400).json({ error: 'Catégorie de réclamation invalide.' });
    return;
  }
  if (!subject || description.length < 10 || !citizenName || !isValidEmail(citizenEmail)) {
    res.status(400).json({ error: 'Veuillez compléter tous les champs de la réclamation (description min. 10 caractères).' });
    return;
  }
  const record = store.createComplaint({
    ministryId,
    applicationRef,
    category,
    subject,
    description,
    citizenName,
    citizenEmail,
  });
  res.status(201).json({ complaint: record });
});

app.patch('/api/admin/complaints/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux services habilités.' });
    return;
  }
  const target = store.complaints.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Réclamation introuvable.' });
    return;
  }
  if (ctx.role !== 'superadmin' && ctx.ministryId !== 'all' && target.ministryId !== ctx.ministryId) {
    res.status(403).json({ error: 'Isolation ministérielle : accès refusé.' });
    return;
  }
  const status = sanitizeText(req.body?.status, 30) as ComplaintStatus;
  if (!['nouvelle', 'en_analyse', 'repondue', 'cloturee'].includes(status)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  const adminResponse = sanitizeText(req.body?.adminResponse, 1000);
  const updated = store.respondComplaint(target.id, status, adminResponse, ctx);
  res.json({ complaint: updated });
});

app.get('/api/queue-tickets', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = parseSessionContext(req.headers);
  const email = sanitizeText(req.query.email, 120).toLowerCase();
  const isStaff = ['redacteur', 'validateur', 'admin_ministeriel', 'decideur', 'superadmin'].includes(ctx.role);
  if (isStaff) {
    const list = store.queueTickets.filter((t) =>
      ctx.role === 'superadmin' || ctx.ministryId === 'all' ? true : t.ministryId === ctx.ministryId
    );
    res.json({ tickets: list });
    return;
  }
  if (!email) {
    res.json({ tickets: [] });
    return;
  }
  res.json({ tickets: store.queueTickets.filter((t) => t.citizenEmail === email) });
});

app.post('/api/queue-tickets', (req, res) => {
  const body = req.body || {};
  const ministryId = sanitizeText(body.ministryId, 40);
  const serviceName = sanitizeText(body.serviceName, 140);
  const region = sanitizeText(body.region || 'Niamey', 60);
  const citizenName = sanitizeText(body.citizenName, 100);
  const citizenEmail = sanitizeText(body.citizenEmail, 120).toLowerCase();

  if (!store.ministries.some((m) => m.id === ministryId)) {
    res.status(400).json({ error: 'Ministère inconnu.' });
    return;
  }
  if (!serviceName || !citizenName || !isValidEmail(citizenEmail)) {
    res.status(400).json({ error: 'Veuillez renseigner le service, votre nom et votre adresse e-mail.' });
    return;
  }
  const ticket = store.createQueueTicket({
    ministryId,
    serviceName,
    region,
    citizenName,
    citizenEmail,
  });
  res.status(201).json({ ticket });
});

app.patch('/api/admin/queue-tickets/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!canManageWorkflow(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux services habilités.' });
    return;
  }
  const target = store.queueTickets.find((t) => t.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Ticket introuvable.' });
    return;
  }
  if (ctx.role !== 'superadmin' && ctx.ministryId !== 'all' && target.ministryId !== ctx.ministryId) {
    res.status(403).json({ error: 'Isolation ministérielle : accès refusé.' });
    return;
  }
  const status = sanitizeText(req.body?.status, 30) as QueueTicketStatus;
  if (!['en_attente', 'appele', 'servi', 'annule'].includes(status)) {
    res.status(400).json({ error: 'Statut de ticket invalide.' });
    return;
  }
  const updated = store.updateQueueTicketStatus(target.id, status, ctx);
  res.json({ ticket: updated });
});

// =============================================================================
// SUPERADMIN: DYNAMIC CATALOG MANAGEMENT & MINISTRY DEPARTMENTS
// =============================================================================

app.post('/api/superadmin/catalog/types', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Action exclusivement réservée au Superadministrateur.' });
    return;
  }
  const body = req.body || {};
  const title = sanitizeText(body.title, 180);
  const code = sanitizeText(body.code, 30).toUpperCase() || `DEM-${crypto.randomInt(1000, 9999)}`;
  const ministryId = sanitizeText(body.ministryId, 40);
  const ministry = store.ministries.find((m) => m.id === ministryId);
  if (!title || !ministry) {
    res.status(400).json({ error: 'Intitulé et ministère principal obligatoires.' });
    return;
  }
  const slugId = `app-custom-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const feeAmount = Number.isFinite(Number(body.demoFeeAmountXof))
    ? Math.max(0, Math.round(Number(body.demoFeeAmountXof)))
    : 0;
  const newItem: ApplicationType = {
    id: slugId,
    code,
    categoryId: sanitizeText(body.categoryId || 'cat-etat-civil', 50),
    domainKey: body.domainKey || 'identite_etat_civil',
    procedureKind: body.procedureKind || 'delivrance',
    ministryId: ministry.id,
    ministryName: ministry.name,
    competentService: sanitizeText(body.competentService, 160) || undefined,
    title,
    shortTitle: sanitizeText(body.shortTitle, 80) || title.slice(0, 48),
    description:
      sanitizeText(body.description, 800) ||
      'Démarche administrative ajoutée depuis la console Superadmin.',
    demoFeeAmountXof: feeAmount,
    feeConfirmed: Boolean(body.feeConfirmed),
    feeDisclaimer:
      body.feeConfirmed && feeAmount > 0
        ? 'Tarif confirmé par la gouvernance nationale.'
        : "Information à confirmer auprès de l'administration compétente.",
    indicativeDelayLabel:
      sanitizeText(body.indicativeDelayLabel, 120) ||
      "Information à confirmer auprès de l'administration compétente",
    delayConfirmed: Boolean(body.delayConfirmed),
    eligibilitySummary: Array.isArray(body.eligibilitySummary)
      ? body.eligibilitySummary.map((s: unknown) => sanitizeText(s, 200)).filter(Boolean)
      : ["Conditions d'éligibilité à confirmer auprès de l'administration compétente."],
    criteriaFields: Array.isArray(body.criteriaFields) ? body.criteriaFields : [],
    requiredDocs: Array.isArray(body.requiredDocs) ? body.requiredDocs : [],
    pickupLocation:
      sanitizeText(body.pickupLocation, 160) || 'Service compétent retenu (à confirmer)',
    popular: Boolean(body.popular),
    recentlyAdded: true,
    active: body.active !== undefined ? Boolean(body.active) : true,
    requiresHonorDeclaration:
      body.requiresHonorDeclaration !== undefined ? Boolean(body.requiresHonorDeclaration) : true,
    iconKey: sanitizeText(body.iconKey, 40) || 'FileText',
    createdAt: new Date().toISOString().slice(0, 10),
    dataOrigin: 'demo',
  };
  const saved = store.upsertApplicationType(newItem, ctx);
  res.status(201).json({ type: saved });
});

app.put('/api/superadmin/catalog/types/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Action exclusivement réservée au Superadministrateur.' });
    return;
  }
  const existing = store.applicationTypes.find((t) => t.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Démarche introuvable.' });
    return;
  }
  const body = req.body || {};
  const nextMinId = sanitizeText(body.ministryId || existing.ministryId, 40);
  const ministry = store.ministries.find((m) => m.id === nextMinId);
  const feeAmount =
    body.demoFeeAmountXof !== undefined && Number.isFinite(Number(body.demoFeeAmountXof))
      ? Math.max(0, Math.round(Number(body.demoFeeAmountXof)))
      : existing.demoFeeAmountXof;
  const updated: ApplicationType = {
    ...existing,
    code: sanitizeText(body.code || existing.code, 30).toUpperCase(),
    title: sanitizeText(body.title || existing.title, 180),
    shortTitle: sanitizeText(body.shortTitle || existing.shortTitle, 80),
    description: sanitizeText(body.description || existing.description, 800),
    domainKey: body.domainKey || existing.domainKey,
    procedureKind: body.procedureKind || existing.procedureKind,
    ministryId: ministry?.id || existing.ministryId,
    ministryName: ministry?.name || existing.ministryName,
    competentService:
      body.competentService !== undefined
        ? sanitizeText(body.competentService, 160)
        : existing.competentService,
    demoFeeAmountXof: feeAmount,
    feeConfirmed: body.feeConfirmed !== undefined ? Boolean(body.feeConfirmed) : existing.feeConfirmed,
    feeDisclaimer:
      body.feeDisclaimer !== undefined
        ? sanitizeText(body.feeDisclaimer, 240)
        : existing.feeDisclaimer,
    indicativeDelayLabel:
      body.indicativeDelayLabel !== undefined
        ? sanitizeText(body.indicativeDelayLabel, 120)
        : existing.indicativeDelayLabel,
    delayConfirmed:
      body.delayConfirmed !== undefined ? Boolean(body.delayConfirmed) : existing.delayConfirmed,
    pickupLocation:
      body.pickupLocation !== undefined
        ? sanitizeText(body.pickupLocation, 160)
        : existing.pickupLocation,
    active: body.active !== undefined ? Boolean(body.active) : existing.active,
    popular: body.popular !== undefined ? Boolean(body.popular) : existing.popular,
    criteriaFields: Array.isArray(body.criteriaFields) ? body.criteriaFields : existing.criteriaFields,
    requiredDocs: Array.isArray(body.requiredDocs) ? body.requiredDocs : existing.requiredDocs,
    eligibilitySummary: Array.isArray(body.eligibilitySummary)
      ? body.eligibilitySummary.map((s: unknown) => sanitizeText(s, 200)).filter(Boolean)
      : existing.eligibilitySummary,
  };
  const saved = store.upsertApplicationType(updated, ctx);
  res.json({ type: saved });
});

app.patch('/api/superadmin/catalog/types/:id/toggle', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Action exclusivement réservée au Superadministrateur.' });
    return;
  }
  const existing = store.applicationTypes.find((t) => t.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Démarche introuvable.' });
    return;
  }
  const saved = store.upsertApplicationType(
    { ...existing, active: existing.active === false ? true : false },
    ctx
  );
  res.json({ type: saved });
});

app.get('/api/superadmin/departments', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (!['admin_ministeriel', 'decideur', 'superadmin'].includes(ctx.role)) {
    res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
    return;
  }
  const list = store.departments.filter((d) =>
    ctx.role === 'superadmin' || ctx.ministryId === 'all' ? true : d.ministryId === ctx.ministryId
  );
  res.json({ departments: list });
});

app.post('/api/superadmin/departments', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Action exclusivement réservée au Superadministrateur.' });
    return;
  }
  const body = req.body || {};
  const ministryId = sanitizeText(body.ministryId, 40);
  const name = sanitizeText(body.name, 160);
  const acronym = sanitizeText(body.acronym, 24).toUpperCase();
  if (!store.ministries.some((m) => m.id === ministryId) || !name || !acronym) {
    res.status(400).json({ error: 'Ministère, nom et sigle de la direction obligatoires.' });
    return;
  }
  const saved = store.upsertDepartment(
    {
      id: body.id ? sanitizeText(body.id, 60) : undefined,
      ministryId,
      name,
      acronym,
      region: sanitizeText(body.region || 'Niamey', 60),
      headName: sanitizeText(body.headName, 100) || undefined,
      active: body.active !== undefined ? Boolean(body.active) : true,
    },
    ctx
  );
  res.status(201).json({ department: saved });
});

app.delete('/api/superadmin/departments/:id', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin') {
    res.status(403).json({ error: 'Action exclusivement réservée au Superadministrateur.' });
    return;
  }
  const ok = store.deleteDepartment(req.params.id, ctx);
  if (!ok) {
    res.status(404).json({ error: 'Direction introuvable.' });
    return;
  }
  res.json({ deleted: true });
});

// Mount Vite in dev or serve dist in production
async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  await initMysqlBridge(() => store.getPersistableSnapshot());

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ADS GOV360 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ADS GOV360 server:', err);
  process.exit(1);
});
