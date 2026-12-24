import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  AuditEntry,
  ClassificationLevel,
  ContentReport,
  GovDocument,
  Ministry,
  PlatformUser,
  ServiceCategory,
  UserRole,
  ValidationStatus,
} from '../../types/domain';
import { CLASSIFICATION_META, WORKFLOW_META } from '../../i18n/locales';
import {
  attemptReadDocument,
  classifyDocumentAi,
  createAdminDocument,
  createAdminUser,
  fetchAdminDocuments,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchReports,
  resolveReport,
  updateAdminDocument,
  updateAdminUser,
  updateDocumentWorkflow,
} from '../../lib/api';
import { ConfirmActionModal, ROLE_LABELS } from '../ui/Shared';
import { AdminApplicationsPanel } from './AdminApplicationsPanel';

interface AdminViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  categories: ServiceCategory[];
}

type AdminSection =
  | 'dashboard'
  | 'demandes'
  | 'documents'
  | 'importer'
  | 'signalements'
  | 'utilisateurs'
  | 'historique';

export function AdminView({ ctx, ministries, categories }: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [docs, setDocs] = useState<GovDocument[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [docSearch, setDocSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassificationLevel>('all');
  const [workflowFilter, setWorkflowFilter] = useState<'all' | ValidationStatus>('all');

  // Create / Import form
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-etat-civil');
  const [docType, setDocType] = useState<GovDocument['docType']>('Note');
  const [classification, setClassification] = useState<ClassificationLevel>('interne');
  const [sourceRef, setSourceRef] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit metadata modal
  const [editingDoc, setEditingDoc] = useState<GovDocument | null>(null);

  // Confirm / Reject modal
  const [pendingAction, setPendingAction] = useState<{
    doc: GovDocument;
    target: ValidationStatus;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Create user form
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('redacteur');

  const canCreate =
    ctx.role === 'redacteur' ||
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';
  const canValidate =
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';
  const canManageUsers = ctx.role === 'admin_ministeriel' || ctx.role === 'superadmin';

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, rRes] = await Promise.all([
        fetchAdminDocuments(ctx),
        fetchReports(),
      ]);
      setDocs(dRes.documents);
      setBlockedCount(dRes.blockedByRbacCount);
      setReports(rRes.reports);

      if (ctx.role !== 'citoyen') {
        const uRes = await fetchAdminUsers(ctx).catch(() => ({ users: [] }));
        setUsers(uRes.users);
      } else {
        setUsers([]);
      }

      if (canManageUsers) {
        const aRes = await fetchAuditLogs(ctx).catch(() => ({ logs: [] }));
        setAuditLogs(aRes.logs);
      } else {
        setAuditLogs([]);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur de chargement.',
      });
    } finally {
      setLoading(false);
    }
  }, [ctx, canManageUsers]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return docs.filter((d) => {
      if (classFilter !== 'all' && d.classification !== classFilter) return false;
      if (workflowFilter !== 'all' && d.validationStatus !== workflowFilter) return false;
      if (q) {
        const hay = `${d.uid} ${d.title} ${d.summary} ${d.docType} ${d.authorName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [docs, docSearch, classFilter, workflowFilter]);

  const executeWorkflowTransition = async (
    doc: GovDocument,
    status: ValidationStatus,
    reason?: string
  ) => {
    setActionBusy(true);
    setFeedback(null);
    try {
      await updateDocumentWorkflow(ctx, doc.id, status, reason);
      setFeedback({
        type: 'ok',
        text: `${doc.uid} → ${WORKFLOW_META[status].label}.`,
      });
      setPendingAction(null);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action refusée.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleIsolationTest = async () => {
    setFeedback(null);
    const targetDocId = ctx.ministryId === 'min-int' ? 'doc-6' : 'doc-3';
    try {
      await attemptReadDocument(ctx, targetDocId);
      setFeedback({
        type: 'ok',
        text: 'Accès autorisé conformément à votre habilitation globale.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: `Test d'isolation réussi — ${
          err instanceof Error ? err.message : 'Accès refusé.'
        } (journalisé dans l'audit)`,
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setContent(text.slice(0, 4000));
      setFeedback({
        type: 'ok',
        text: `Fichier « ${file.name} » chargé dans l'éditeur. Vérifiez le contenu puis soumettez en brouillon.`,
      });
    };
    reader.readAsText(file);
  };

  const handleAiClassify = async () => {
    if (!title.trim()) {
      setFeedback({ type: 'err', text: 'Saisissez un titre avant de lancer le classement IA.' });
      return;
    }
    setClassifying(true);
    setFeedback(null);
    try {
      const res = await classifyDocumentAi(ctx, {
        title: title.trim(),
        excerpt: content.trim() || summary.trim() || title.trim(),
      });
      setCategoryId(res.suggestedCategoryId);
      setDocType(res.suggestedDocType);
      setClassification(res.suggestedClassification);
      if (!summary.trim()) setSummary(res.suggestedSummary);
      setFeedback({
        type: 'ok',
        text: `Suggestion IA : ${res.suggestedDocType} · ${CLASSIFICATION_META[res.suggestedClassification].label}. (${res.rationale})`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur de classification IA.',
      });
    } finally {
      setClassifying(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await createAdminDocument(ctx, {
        title,
        summary,
        content,
        categoryId,
        docType,
        classification,
        sourceReference: sourceRef,
      });
      setTitle('');
      setSummary('');
      setContent('');
      setSourceRef('');
      setFeedback({
        type: 'ok',
        text: 'Document enregistré au statut Brouillon. Validation humaine requise avant publication.',
      });
      setSection('documents');
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la création.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateAdminDocument(ctx, editingDoc.id, {
        title: editingDoc.title,
        summary: editingDoc.summary,
        content: editingDoc.content,
        sourceReference: editingDoc.sourceReference,
        categoryId: editingDoc.categoryId,
        docType: editingDoc.docType,
        classification: editingDoc.classification,
      });
      setEditingDoc(null);
      setFeedback({ type: 'ok', text: `Métadonnées mises à jour (version incrémentée).` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la mise à jour.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createAdminUser(ctx, {
        fullName: newUserName,
        email: newUserEmail,
        role: newUserRole,
      });
      setNewUserName('');
      setNewUserEmail('');
      setShowAddUser(false);
      setFeedback({ type: 'ok', text: 'Compte démonstration créé et journalisé.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur création utilisateur.',
      });
    }
  };

  const handleToggleUser = async (u: PlatformUser) => {
    try {
      await updateAdminUser(ctx, u.id, { active: !u.active });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action refusée.',
      });
    }
  };

  const activeMinistry = ministries.find((m) => m.id === ctx.ministryId);
  const openReportsCount = reports.filter((r) => r.status !== 'resolu').length;
  const pendingCount = docs.filter(
    (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
  ).length;
  const publishedCount = docs.filter((d) => d.validationStatus === 'publie').length;

  const navItems: { id: AdminSection; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'demandes', label: 'Demandes citoyennes', icon: ClipboardCheck },
    { id: 'documents', label: 'Documents', icon: FileText, count: docs.length },
    { id: 'importer', label: 'Importer / Déposer', icon: FilePlus2 },
    { id: 'signalements', label: 'Signalements', icon: ClipboardList, count: openReportsCount },
    { id: 'utilisateurs', label: 'Utilisateurs', icon: Users, count: users.length },
    { id: 'historique', label: 'Historique', icon: History },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-gov-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* SIDEBAR MINISTÉRIELLE */}
        <aside className="lg:col-span-3 space-y-5">
          <div className="bg-[#0B1F3A] text-[#FCFBF8] p-5 border border-[#16325C]">
            <p className="text-[11px] text-[#E7D9C1]">Espace ministériel</p>
            <p className="font-serif-display text-xl font-semibold leading-snug mt-1">
              {ctx.ministryId === 'all'
                ? 'Supervision transverse'
                : activeMinistry?.acronym || ctx.ministryId}
            </p>
            <p className="text-xs text-[#CBD5E1] mt-1 line-clamp-2">
              {ctx.ministryId === 'all'
                ? 'Visibilité consolidée selon vos habilitations.'
                : activeMinistry?.name}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#94A3B8] mt-3 pt-3 border-t border-[#16325C]">
              {blockedCount} doc(s) isolé(s) par RBAC
            </p>
          </div>

          <nav aria-label="Navigation Admin" className="bg-white border border-[#E2DCD0] p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B1F3A] text-[#FCFBF8] font-semibold'
                      : 'text-[#475569] hover:bg-[#F8F6F1] hover:text-[#0B1F3A] font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        active ? 'text-[#E7D9C1]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => void handleIsolationTest()}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] bg-white hover:bg-[#F8F6F1] rounded-sm cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#92400E]" />
            Tester isolation inter-ministère
          </button>
        </aside>

        {/* CONTENU PRINCIPAL */}
        <section className="lg:col-span-9 space-y-6">
          <div className="pb-5 border-b border-[#E2DCD0]">
            <p className="text-xs font-medium text-[#93713E] mb-1">
              Module C · ADS GOV360 Admin
            </p>
            <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          {feedback && (
            <div
              className={`flex items-start justify-between gap-3 px-4 py-3 text-xs border rounded-sm ${
                feedback.type === 'ok'
                  ? 'bg-[#EAF3EE] border-[#1F6E4A]/25 text-[#1F6E4A]'
                  : 'bg-[#FEE2E2] border-[#DC2626]/25 text-[#991B1B]'
              }`}
              role="status"
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Fermer le message"
                className="p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* DEMANDES CITOYENNES */}
          {section === 'demandes' && <AdminApplicationsPanel ctx={ctx} />}

          {/* TABLEAU DE BORD */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2DCD0] border border-[#E2DCD0]">
                <div className="bg-white p-5">
                  <p className="text-xs text-[#64748B]">Documents visibles</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#0B1F3A] mt-2">
                    {docs.length}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#64748B]">Publiés</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#1F6E4A] mt-2">
                    {publishedCount}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#64748B]">À valider / réviser</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#92400E] mt-2">
                    {pendingCount}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#64748B]">Signalements ouverts</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#0B1F3A] mt-2">
                    {openReportsCount}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#E2DCD0] p-6">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFEBE1]">
                  <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                    Documents récents en attente
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('documents')}
                    className="text-xs font-semibold text-[#0B1F3A] hover:text-[#93713E] cursor-pointer"
                  >
                    Tout gérer →
                  </button>
                </div>
                <div className="divide-y divide-[#EFEBE1]">
                  {docs
                    .filter(
                      (d) =>
                        d.validationStatus === 'brouillon' ||
                        d.validationStatus === 'en_revision'
                    )
                    .slice(0, 5)
                    .map((doc) => (
                      <div
                        key={doc.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#0B1F3A]">{doc.title}</p>
                          <p className="text-[#64748B] font-mono tabular-nums mt-0.5">
                            {doc.uid} · {CLASSIFICATION_META[doc.classification].label} · maj{' '}
                            {doc.updatedAt}
                          </p>
                        </div>
                        <span className={`font-medium ${WORKFLOW_META[doc.validationStatus].color}`}>
                          {WORKFLOW_META[doc.validationStatus].label}
                        </span>
                      </div>
                    ))}
                  {pendingCount === 0 && (
                    <p className="py-6 text-xs text-[#64748B]">
                      Aucun document en attente dans votre périmètre.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENTS */}
          {section === 'documents' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6 relative">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Rechercher référence, titre, auteur…"
                    className="w-full bg-white border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs rounded-sm min-h-[38px]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    aria-label="Filtrer par classification"
                    value={classFilter}
                    onChange={(e) =>
                      setClassFilter(e.target.value as 'all' | ClassificationLevel)
                    }
                    className="w-full bg-white border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm min-h-[38px]"
                  >
                    <option value="all">Toutes classifications</option>
                    <option value="public">Public</option>
                    <option value="interne">Interne</option>
                    <option value="confidentiel">Confidentiel</option>
                    <option value="acces_restreint">Accès restreint</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <select
                    aria-label="Filtrer par statut workflow"
                    value={workflowFilter}
                    onChange={(e) =>
                      setWorkflowFilter(e.target.value as 'all' | ValidationStatus)
                    }
                    className="w-full bg-white border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm min-h-[38px]"
                  >
                    <option value="all">Tous statuts</option>
                    <option value="brouillon">Brouillon</option>
                    <option value="en_revision">En révision</option>
                    <option value="valide">Validé</option>
                    <option value="publie">Publié</option>
                    <option value="rejete">Rejeté</option>
                    <option value="archive">Archivé</option>
                  </select>
                </div>
              </div>

              <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                      <th className="py-3 px-4">Référence & Titre</th>
                      <th className="py-3 px-4">Classification</th>
                      <th className="py-3 px-4">Workflow</th>
                      <th className="py-3 px-4">Maj</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEBE1] text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#64748B]">
                          Chargement du référentiel documentaire…
                        </td>
                      </tr>
                    ) : filteredDocs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#64748B]">
                          Aucun document ne correspond à ces filtres.
                        </td>
                      </tr>
                    ) : (
                      filteredDocs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#FCFBF8]">
                          <td className="py-3.5 px-4 max-w-sm">
                            <p className="font-mono tabular-nums text-[11px] text-[#93713E]">
                              {doc.uid} · {doc.docType} · v{doc.version}
                            </p>
                            <p className="font-semibold text-[#0B1F3A] mt-0.5">{doc.title}</p>
                            <p className="text-[#64748B] line-clamp-1 mt-0.5">{doc.summary}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                CLASSIFICATION_META[doc.classification].color
                              }`}
                            >
                              {doc.classification !== 'public' && (
                                <Lock className="w-3 h-3" aria-hidden="true" />
                              )}
                              {CLASSIFICATION_META[doc.classification].label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-medium ${WORKFLOW_META[doc.validationStatus].color}`}
                            >
                              {WORKFLOW_META[doc.validationStatus].label}
                            </span>
                            {doc.rejectionReason && (
                              <p className="text-[11px] text-[#991B1B] mt-0.5 line-clamp-1">
                                Motif : {doc.rejectionReason}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-[#64748B]">
                            {doc.updatedAt}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2.5">
                              {canCreate && (
                                <button
                                  type="button"
                                  onClick={() => setEditingDoc({ ...doc })}
                                  title="Modifier les métadonnées"
                                  className="text-[#475569] hover:text-[#0B1F3A] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {doc.validationStatus === 'brouillon' && canCreate && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void executeWorkflowTransition(doc, 'en_revision')
                                  }
                                  className="text-[#0B1F3A] hover:underline font-medium cursor-pointer"
                                >
                                  Soumettre
                                </button>
                              )}
                              {doc.validationStatus === 'en_revision' && canValidate && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({ doc, target: 'valide' })
                                    }
                                    className="text-[#1F6E4A] hover:underline font-semibold cursor-pointer"
                                  >
                                    Valider
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({ doc, target: 'rejete' })
                                    }
                                    className="text-[#991B1B] hover:underline cursor-pointer"
                                  >
                                    Rejeter
                                  </button>
                                </>
                              )}
                              {doc.validationStatus === 'valide' && canValidate && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({ doc, target: 'publie' })
                                  }
                                  className="text-[#1F6E4A] hover:underline font-semibold cursor-pointer"
                                >
                                  Publier
                                </button>
                              )}
                              {doc.validationStatus === 'publie' && canValidate && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({ doc, target: 'archive' })
                                  }
                                  className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
                                >
                                  Archiver
                                </button>
                              )}
                              {!canCreate && (
                                <span className="text-[#94A3B8]">Lecture seule</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* IMPORTER / DÉPOSER */}
          {section === 'importer' && (
            <div className="bg-white border border-[#E2DCD0] p-6 sm:p-8 max-w-2xl">
              {!canCreate ? (
                <p className="text-sm text-[#475569]">
                  Le dépôt documentaire est réservé aux rôles Rédacteur, Validateur, Admin
                  ministériel et Superadministrateur.
                </p>
              ) : (
                <form onSubmit={handleCreate} className="space-y-5">
                  <div className="border border-dashed border-[#CBD5E1] bg-[#FCFBF8] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-[#B08D57]" />
                        Importer un fichier texte (.txt, .md, .csv)
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        L’extraction OCR PDF/Word/Excel lourde sera exécutée par les workers
                        serveur dans l’architecture cible.
                      </p>
                    </div>
                    <label className="px-3.5 py-2 bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] rounded-sm hover:border-[#B08D57] cursor-pointer shrink-0 text-center">
                      Choisir un fichier
                      <input
                        type="file"
                        accept=".txt,.md,.csv"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                      Titre du document
                    </label>
                    <input
                      required
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex. Guide de renouvellement des autorisations commerciales"
                      className="w-full border border-[#CBD5E1] px-3 py-2.5 text-sm rounded-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-[#0B1F3A]">
                        Contenu ou extrait (indexable RAG)
                      </label>
                      <button
                        type="button"
                        disabled={classifying}
                        onClick={() => void handleAiClassify()}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#93713E] hover:text-[#0B1F3A] cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {classifying ? 'Analyse…' : 'Proposer classement IA'}
                      </button>
                    </div>
                    <textarea
                      rows={5}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Collez le texte administratif ou importez un fichier ci-dessus…"
                      className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                      Résumé synthétique
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                        Catégorie
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                        Type
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value as GovDocument['docType'])}
                        className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                      >
                        {(['Décret', 'Arrêté', 'Circulaire', 'Guide', 'Rapport', 'Formulaire', 'Note'] as const).map(
                          (t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                        Confidentialité
                      </label>
                      <select
                        value={classification}
                        onChange={(e) =>
                          setClassification(e.target.value as ClassificationLevel)
                        }
                        className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                      >
                        <option value="public">Public</option>
                        <option value="interne">Interne</option>
                        <option value="confidentiel">Confidentiel</option>
                        <option value="acces_restreint">Accès restreint</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                      Référence source
                    </label>
                    <input
                      type="text"
                      value={sourceRef}
                      onChange={(e) => setSourceRef(e.target.value)}
                      placeholder="Ex. Journal officiel / circulaire interne (référence à vérifier)"
                      className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2.5 bg-[#0B1F3A] text-[#F8F6F1] hover:bg-[#16325C] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Enregistrement…' : 'Enregistrer en brouillon'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* SIGNALEMENTS */}
          {section === 'signalements' && (
            <div className="bg-white border border-[#E2DCD0] divide-y divide-[#EFEBE1]">
              {reports.length === 0 ? (
                <p className="p-8 text-sm text-[#64748B]">Aucun signalement enregistré.</p>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-mono text-[#64748B] tabular-nums">
                        {rep.createdAt} · {rep.reason} · {rep.reporterLabel}
                      </p>
                      <p className="text-sm font-semibold text-[#0B1F3A]">{rep.targetTitle}</p>
                      <p className="text-sm text-[#475569]">{rep.comment}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-medium text-[#0B1F3A]">
                        {rep.status === 'nouveau'
                          ? 'Nouveau'
                          : rep.status === 'en_cours'
                          ? 'En cours'
                          : 'Résolu'}
                      </span>
                      {canValidate && rep.status !== 'resolu' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveReport(ctx, rep.id, 'resolu');
                            await loadAll();
                          }}
                          className="px-3 py-1.5 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer"
                        >
                          Marquer résolu
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* UTILISATEURS */}
          {section === 'utilisateurs' && (
            <div className="space-y-4">
              {canManageUsers && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAddUser((prev) => !prev)}
                    className="px-4 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    {showAddUser ? 'Fermer le formulaire' : 'Ajouter un agent (démo)'}
                  </button>
                </div>
              )}

              {showAddUser && canManageUsers && (
                <form
                  onSubmit={handleCreateUser}
                  className="bg-white border border-[#E2DCD0] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Nom complet</label>
                    <input
                      required
                      type="text"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">E-mail</label>
                    <input
                      required
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Rôle</label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                      className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                    >
                      <option value="redacteur">Rédacteur</option>
                      <option value="validateur">Validateur</option>
                      <option value="admin_ministeriel">Admin ministériel</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#1F6E4A] text-white text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    Créer le compte
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px] text-xs">
                  <thead>
                    <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                      <th className="py-3 px-4">Agent</th>
                      <th className="py-3 px-4">Rôle</th>
                      <th className="py-3 px-4">Dernière activité</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEBE1]">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#64748B]">
                          Sélectionnez un rôle interne pour consulter les agents du ministère.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B1F3A]">{u.fullName}</p>
                            <p className="text-[#64748B] font-mono text-[11px]">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 text-[#334155]">{ROLE_LABELS[u.role]}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[#64748B]">
                            {u.lastActiveAt}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium ${
                              u.active ? 'text-[#1F6E4A]' : 'text-[#991B1B]'
                            }`}
                          >
                            {u.active ? 'Actif' : 'Suspendu'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canManageUsers ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleUser(u)}
                                className="text-[#0B1F3A] hover:underline font-medium cursor-pointer"
                              >
                                {u.active ? 'Suspendre' : 'Réactiver'}
                              </button>
                            ) : (
                              <span className="text-[#94A3B8]">—</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* HISTORIQUE */}
          {section === 'historique' && (
            <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
              {!canManageUsers ? (
                <p className="p-8 text-sm text-[#475569]">
                  Le journal d&apos;audit ministériel est réservé aux rôles Admin ministériel
                  et Superadministrateur.
                </p>
              ) : (
                <table className="w-full text-left border-collapse min-w-[680px] text-xs">
                  <thead>
                    <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                      <th className="py-3 px-4">Horodatage</th>
                      <th className="py-3 px-4">Acteur</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Cible</th>
                      <th className="py-3 px-4 text-right">Résultat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEBE1]">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#64748B]">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0B1F3A]">{log.actorName}</td>
                        <td className="py-3 px-4 text-[#334155]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[#475569]">{log.target}</td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            log.outcome === 'autorise' ? 'text-[#1F6E4A]' : 'text-[#991B1B]'
                          }`}
                        >
                          {log.outcome === 'autorise' ? 'Autorisé' : 'Refusé'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      </div>

      {/* MODALE ÉDITION MÉTADONNÉES */}
      {editingDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#071527]/60 backdrop-blur-[2px] flex items-center justify-center p-4 animate-gov-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2DCD0] w-full max-w-xl rounded-sm p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEBE1]">
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                Modifier métadonnées · {editingDoc.uid}
              </h2>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0B1F3A] mb-1">Titre</label>
                <input
                  required
                  type="text"
                  value={editingDoc.title}
                  onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })}
                  className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B1F3A] mb-1">Résumé</label>
                <textarea
                  required
                  rows={2}
                  value={editingDoc.summary}
                  onChange={(e) => setEditingDoc({ ...editingDoc, summary: e.target.value })}
                  className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                    Classification
                  </label>
                  <select
                    value={editingDoc.classification}
                    onChange={(e) =>
                      setEditingDoc({
                        ...editingDoc,
                        classification: e.target.value as ClassificationLevel,
                      })
                    }
                    className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                  >
                    <option value="public">Public</option>
                    <option value="interne">Interne</option>
                    <option value="confidentiel">Confidentiel</option>
                    <option value="acces_restreint">Accès restreint</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0B1F3A] mb-1">Type</label>
                  <select
                    value={editingDoc.docType}
                    onChange={(e) =>
                      setEditingDoc({
                        ...editingDoc,
                        docType: e.target.value as GovDocument['docType'],
                      })
                    }
                    className="w-full border border-[#CBD5E1] px-2.5 py-2 text-xs rounded-sm bg-white"
                  >
                    {(['Décret', 'Arrêté', 'Circulaire', 'Guide', 'Rapport', 'Formulaire', 'Note'] as const).map(
                      (t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B1F3A] mb-1">
                  Référence source
                </label>
                <input
                  type="text"
                  value={editingDoc.sourceReference}
                  onChange={(e) =>
                    setEditingDoc({ ...editingDoc, sourceReference: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-[#EFEBE1]">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Sauvegarde…' : 'Enregistrer nouvelle version'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE CONFIRMATION / REJET WORKFLOW */}
      <ConfirmActionModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.target === 'rejete'
            ? 'Rejeter ce document'
            : pendingAction?.target === 'publie'
            ? 'Confirmer la publication publique'
            : pendingAction?.target === 'archive'
            ? 'Archiver ce document'
            : 'Valider ce document'
        }
        description={
          pendingAction?.target === 'publie'
            ? `La publication rendra « ${pendingAction.doc.title} » consultable selon sa classification (${CLASSIFICATION_META[pendingAction.doc.classification].label}). Cette action est journalisée.`
            : `Confirmez la transition de « ${pendingAction?.doc.title || ''} » vers le statut ${
                pendingAction ? WORKFLOW_META[pendingAction.target].label : ''
              }.`
        }
        confirmLabel={
          pendingAction?.target === 'rejete'
            ? 'Confirmer le rejet'
            : pendingAction?.target === 'publie'
            ? 'Publier'
            : pendingAction?.target === 'archive'
            ? 'Archiver'
            : 'Valider'
        }
        tone={
          pendingAction?.target === 'rejete' || pendingAction?.target === 'archive'
            ? 'danger'
            : 'approve'
        }
        requireReason={pendingAction?.target === 'rejete'}
        busy={actionBusy}
        onCancel={() => setPendingAction(null)}
        onConfirm={(reason) => {
          if (pendingAction) {
            void executeWorkflowTransition(pendingAction.doc, pendingAction.target, reason);
          }
        }}
      />
    </div>
  );
}
