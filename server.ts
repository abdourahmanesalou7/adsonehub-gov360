import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  ClassificationLevel,
  GovDocument,
  LanguageCode,
  Ministry,
  PeriodFilter,
  PlatformUser,
  UserRole,
  ValidationStatus,
} from './src/types/domain.ts';
import { classifyDocumentWithAi, runGovAssistantRag } from './server/ai/rag.ts';
import {
  canCreateDocument,
  canManageWorkflow,
  canPublishPublicly,
  canReadDocument,
  parseSessionContext,
} from './server/auth/rbac.ts';
import { store } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    platform: 'ADS GOV360',
    editor: 'ADS ONEHUB',
    environment: 'demonstration',
  });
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

// Assistant IA RAG endpoint (strictly server-side @google/genai + ACL pre-filtering)
app.post('/api/assistant/ask', async (req, res) => {
  try {
    const ctx = parseSessionContext(req.headers);
    const question = String(req.body?.question || '').trim();
    const mode = (req.body?.mode || 'standard') as 'standard' | 'simplified' | 'compare';
    const language = (req.body?.language || 'fr') as LanguageCode;
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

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
    });

    if (result.reliabilityStatus === 'unavailable') {
      store.recordUnansweredQuery({
        question,
        role: ctx.role,
        language,
      });
    }

    store.logAudit({
      actorName: ctx.userName,
      actorRole: ctx.role,
      ministryId: ctx.ministryId,
      action: `Requête Assistant IA (${mode}, ${language})`,
      target: `${result.citations.length} source(s) autorisée(s) · ${result.reliabilityStatus}`,
      outcome: 'autorise',
    });

    res.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erreur lors de l'appel à l'assistant IA.";
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// Admin documents list with strict ministerial isolation
app.get('/api/admin/documents', (req, res) => {
  const ctx = parseSessionContext(req.headers);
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
    const message =
      err instanceof Error ? err.message : 'Erreur lors de la classification IA.';
    res.status(500).json({ error: message });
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
  const content = String(body.content || '').trim();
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

  const ministry = store.ministries.find((m) => m.id === ministryId);
  const now = new Date().toISOString().slice(0, 10);
  const uid = `DOC-DEMO-${ministry?.acronym || 'GOV'}-${String(store.documents.length + 1).padStart(2, '0')}`;

  const doc: GovDocument = {
    id: `doc-${Date.now()}`,
    uid,
    title,
    ministryId,
    ministryName: ministry?.name || 'Administration (Démo)',
    categoryId,
    docType,
    sourceReference: String(body.sourceReference || 'Dépôt interne — Démonstration'),
    summary,
    content: content || summary,
    classification,
    validationStatus: 'brouillon',
    reliabilityStatus: 'unverified_demo',
    dataOrigin: 'demo',
    version: '1.0',
    publishedAt: now,
    updatedAt: now,
    authorName: ctx.userName,
  };

  store.documents.unshift(doc);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId,
    action: 'Création documentaire (brouillon)',
    target: doc.uid,
    classification: doc.classification,
    outcome: 'autorise',
  });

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
  if (typeof body.content === 'string') doc.content = body.content.trim() || doc.summary;
  if (typeof body.sourceReference === 'string') doc.sourceReference = body.sourceReference.trim();
  if (typeof body.categoryId === 'string') doc.categoryId = body.categoryId;
  if (typeof body.docType === 'string') doc.docType = body.docType as GovDocument['docType'];
  if (typeof body.classification === 'string') {
    doc.classification = body.classification as ClassificationLevel;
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

  res.json({ document: doc });
});

app.get('/api/admin/users', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role === 'citoyen') {
    res.status(403).json({ error: 'Accès réservé aux agents et administrateurs.' });
    return;
  }
  const users =
    ctx.role === 'superadmin' || ctx.role === 'decideur'
      ? store.users
      : store.users.filter((u) => u.ministryId === ctx.ministryId);
  res.json({ users });
});

app.post('/api/admin/users', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel') {
    res.status(403).json({ error: 'Seul un administrateur peut créer un compte.' });
    return;
  }
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || 'redacteur') as UserRole;
  const ministryId =
    ctx.role === 'superadmin'
      ? String(body.ministryId || 'min-int')
      : ctx.ministryId === 'all'
      ? 'min-int'
      : ctx.ministryId;

  if (!fullName || !email || !email.includes('@')) {
    res.status(400).json({ error: 'Nom complet et adresse e-mail valide requis.' });
    return;
  }

  const user: PlatformUser = {
    id: `usr-${Date.now()}`,
    fullName,
    email,
    role: ctx.role !== 'superadmin' && role === 'superadmin' ? 'admin_ministeriel' : role,
    ministryId: role === 'superadmin' || role === 'decideur' ? 'all' : ministryId,
    active: true,
    lastActiveAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    dataOrigin: 'demo',
  };
  store.users.unshift(user);
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: user.ministryId,
    action: `Création compte utilisateur (${user.role})`,
    target: user.email,
    outcome: 'autorise',
  });
  res.status(201).json({ user });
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
  if (ctx.role !== 'superadmin' && user.ministryId !== ctx.ministryId) {
    res.status(403).json({ error: 'Isolation ministérielle : utilisateur hors périmètre.' });
    return;
  }
  if (typeof req.body?.active === 'boolean') user.active = req.body.active;
  if (typeof req.body?.role === 'string') {
    const nextRole = req.body.role as UserRole;
    if (ctx.role === 'superadmin' || nextRole !== 'superadmin') {
      user.role = nextRole;
    }
  }
  store.logAudit({
    actorName: ctx.userName,
    actorRole: ctx.role,
    ministryId: user.ministryId,
    action: `Mise à jour compte (${user.active ? 'actif' : 'suspendu'} · ${user.role})`,
    target: user.email,
    outcome: 'autorise',
  });
  res.json({ user });
});

// Citizen & agent reports for outdated/erroneous info
app.get('/api/reports', (_req, res) => {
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
  res.json({ report: rep });
});

// Intelligence dashboard overview
app.get('/api/intelligence/overview', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role === 'citoyen' || ctx.role === 'redacteur') {
    res.status(403).json({
      error: "L'espace ADS GOV360 Intelligence est réservé aux responsables et validateurs habilités.",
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

// Superadmin endpoints
app.get('/api/superadmin/audit', (req, res) => {
  const ctx = parseSessionContext(req.headers);
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel') {
    res.status(403).json({ error: 'Accès réservé à la supervision.' });
    return;
  }
  const logs =
    ctx.role === 'superadmin'
      ? store.auditLogs
      : store.auditLogs.filter((l) => l.ministryId === ctx.ministryId || l.ministryId === 'all');
  res.json({ logs });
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
  if (ctx.role !== 'superadmin' && ctx.role !== 'admin_ministeriel' && ctx.role !== 'decideur') {
    res.status(403).json({ error: 'Accès réservé à la supervision documentaire.' });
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
  res.status(201).json({ ministry });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ADS GOV360 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ADS GOV360 server:', err);
  process.exit(1);
});
