import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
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
  GovDocumentOriginalPdf,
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
  fetchAdminAuditLogs,
  fetchAdminDocumentBlobUrl,
  fetchAdminDocuments,
  fetchAdminUsers,
  fetchReports,
  resolveReport,
  updateAdminDocument,
  updateAdminUser,
  updateDocumentWorkflow,
  uploadGovDocumentPdf,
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
  const [uploadedPdf, setUploadedPdf] = useState<GovDocumentOriginalPdf | null>(null);
  const [uploadedPdfPreviewUrl, setUploadedPdfPreviewUrl] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Secure inline PDF preview modal for Documents table
  const [previewDocModal, setPreviewDocModal] = useState<{
    doc: GovDocument;
    blobUrl: string;
    filename: string;
  } | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

  // Edit metadata modal
  const [editingDoc, setEditingDoc] = useState<GovDocument | null>(null);
  const [editingPdfUploading, setEditingPdfUploading] = useState(false);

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
        fetchReports(ctx),
      ]);
      setDocs(dRes.documents);
      setBlockedCount(dRes.blockedByRbacCount);
      setReports(rRes.reports);

      if (canManageUsers) {
        const uRes = await fetchAdminUsers(ctx).catch(() => ({ users: [] }));
        setUsers(uRes.users);
      } else {
        setUsers([]);
      }

      if (canManageUsers || ctx.role === 'validateur') {
        const aRes = await fetchAdminAuditLogs(ctx).catch(() => ({ logs: [] }));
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

  useEffect(() => {
    return () => {
      if (uploadedPdfPreviewUrl) {
        URL.revokeObjectURL(uploadedPdfPreviewUrl);
      }
    };
  }, [uploadedPdfPreviewUrl]);

  useEffect(() => {
    return () => {
      if (previewDocModal?.blobUrl) {
        URL.revokeObjectURL(previewDocModal.blobUrl);
      }
    };
  }, [previewDocModal]);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  };

  const clearUploadedPdf = () => {
    if (uploadedPdfPreviewUrl) {
      URL.revokeObjectURL(uploadedPdfPreviewUrl);
    }
    setUploadedPdf(null);
    setUploadedPdfPreviewUrl(null);
  };

  const openDocumentPreview = async (doc: GovDocument) => {
    setPreviewLoadingId(doc.id);
    setFeedback(null);
    try {
      const res = await fetchAdminDocumentBlobUrl(ctx, doc.id, false);
      setPreviewDocModal((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { doc, blobUrl: res.blobUrl, filename: res.filename };
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’afficher l’aperçu PDF.',
      });
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Lecture du fichier impossible.'));
      };
      reader.onerror = () => reject(new Error('Erreur de lecture du fichier local.'));
      reader.readAsDataURL(file);
    });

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);

    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isPlainText =
      lowerName.endsWith('.txt') || lowerName.endsWith('.md') || lowerName.endsWith('.csv');

    if (isPdf) {
      if (file.size > 25 * 1024 * 1024) {
        setFeedback({
          type: 'err',
          text: 'Le fichier PDF dépasse la limite autorisée de 25 Mo.',
        });
        return;
      }

      setUploadingPdf(true);
      try {
        const base64Data = await readFileAsDataUrl(file);
        const res = await uploadGovDocumentPdf(ctx, {
          originalName: file.name,
          base64Data,
        });

        if (uploadedPdfPreviewUrl) {
          URL.revokeObjectURL(uploadedPdfPreviewUrl);
        }
        setUploadedPdf(res.originalPdf);
        setUploadedPdfPreviewUrl(URL.createObjectURL(file));

        if (!title.trim() && res.suggestedTitle) {
          setTitle(res.suggestedTitle);
        }

        const hay = `${res.suggestedTitle} ${res.extractedText.slice(0, 400)}`.toLowerCase();
        if (docType === 'Note') {
          if (hay.includes('arrete') || hay.includes('arrêté')) setDocType('Arrêté');
          else if (hay.includes('decret') || hay.includes('décret')) setDocType('Décret');
          else if (hay.includes('circulaire')) setDocType('Circulaire');
        }

        if (res.extractedText) {
          setContent(res.extractedText);
          setFeedback({
            type: 'ok',
            text: `PDF officiel « ${res.originalPdf.originalName} » conservé intact (${res.originalPdf.pageCount} page(s) · ${formatFileSize(res.originalPdf.sizeBytes)}). Texte indexé extrait automatiquement sans modifier le fichier original.`,
          });
        } else {
          // Never dump binary PDF stream into the textarea
          setContent('');
          setFeedback({
            type: 'ok',
            text: `PDF scanné « ${res.originalPdf.originalName} » conservé 100 % intact (${res.originalPdf.pageCount} page(s) · ${formatFileSize(res.originalPdf.sizeBytes)}). Il sera affiché et téléchargeable tel quel avec ses cachets et signatures d'origine.`,
          });
        }
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erreur lors de l’import du PDF.',
        });
      } finally {
        setUploadingPdf(false);
      }
      return;
    }

    if (!isPlainText) {
      setFeedback({
        type: 'err',
        text: 'Format non pris en charge directement. Importez un fichier PDF officiel (.pdf) pour le conserver intact, ou un fichier texte (.txt, .md, .csv).',
      });
      return;
    }

    clearUploadedPdf();
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setContent(text.slice(0, 12000));
      setFeedback({
        type: 'ok',
        text: `Fichier texte « ${file.name} » chargé dans l'éditeur. Vérifiez le contenu puis soumettez en brouillon.`,
      });
    };
    reader.readAsText(file);
  };

  const handleReplaceEditPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingDoc) return;
    if (file.size > 25 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'Le fichier PDF dépasse la limite de 25 Mo.' });
      return;
    }
    setEditingPdfUploading(true);
    setFeedback(null);
    try {
      const base64Data = await readFileAsDataUrl(file);
      const res = await uploadGovDocumentPdf(ctx, {
        originalName: file.name,
        base64Data,
      });
      setEditingDoc({
        ...editingDoc,
        originalPdf: res.originalPdf,
        content: res.extractedText || (editingDoc.content.startsWith('%PDF-') ? '' : editingDoc.content),
      });
      setFeedback({
        type: 'ok',
        text: `PDF officiel « ${res.originalPdf.originalName} » attaché intact. Enregistrez la nouvelle version pour confirmer.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors du chargement du PDF.',
      });
    } finally {
      setEditingPdfUploading(false);
    }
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
        originalPdf: uploadedPdf || undefined,
      });
      setTitle('');
      setSummary('');
      setContent('');
      setSourceRef('');
      clearUploadedPdf();
      setFeedback({
        type: 'ok',
        text: uploadedPdf
          ? 'Document et PDF officiel original intact enregistrés au statut Brouillon.'
          : 'Document enregistré au statut Brouillon. Approbation du service requise avant publication.',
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
        ...(editingDoc.originalPdf ? { originalPdf: editingDoc.originalPdf } : {}),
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
      setFeedback({ type: 'ok', text: 'Compte agent créé et journalisé.' });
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
    ...(canCreate
      ? [{ id: 'importer' as AdminSection, label: 'Importer / Déposer', icon: FilePlus2 }]
      : []),
    { id: 'signalements', label: 'Signalements', icon: ClipboardList, count: openReportsCount },
    ...(canManageUsers
      ? [{ id: 'utilisateurs' as AdminSection, label: 'Utilisateurs', icon: Users, count: users.length }]
      : []),
    ...(canManageUsers || ctx.role === 'validateur'
      ? [{ id: 'historique' as AdminSection, label: 'Historique', icon: History }]
      : []),
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-gov-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* SIDEBAR MINISTÉRIELLE */}
        <aside className="lg:col-span-3 space-y-5">
          <div className="bg-[#052014] text-[#FFFFFF] border border-[#052014] rounded-sm overflow-hidden shadow-[var(--shadow-card)]">
            <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
            <div className="p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E5D7BC]">
                Espace ministériel
              </p>
              <p className="font-serif-display text-2xl font-semibold leading-snug mt-1.5 tracking-[-0.01em]">
                {ctx.ministryId === 'all'
                  ? 'Supervision transverse'
                  : activeMinistry?.acronym || ctx.ministryId}
              </p>
              <p className="text-xs text-[#C5D1C9] mt-1 line-clamp-2 leading-relaxed">
                {ctx.ministryId === 'all'
                  ? 'Visibilité consolidée selon vos habilitations.'
                  : activeMinistry?.name}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#8FA398] mt-4 pt-3 border-t border-white/10">
                {blockedCount} doc(s) isolé(s) par RBAC
              </p>
            </div>
          </div>

          <nav aria-label="Navigation Admin" className="bg-white border border-[#DCE2DE] rounded-sm p-2 flex lg:flex-col gap-1 overflow-x-auto shadow-[var(--shadow-subtle)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs rounded-sm whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#052014] text-[#FFFFFF] font-semibold shadow-[var(--shadow-subtle)]'
                      : 'text-[#3F5349] hover:bg-[#F5F7F5] hover:text-[#052014] font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        active ? 'text-[#E5D7BC]' : 'text-[#7D8F85]'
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
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 border border-[#DCE2DE] hover:border-[#052014] text-xs font-semibold text-[#052014] bg-white hover:bg-[#F5F7F5] rounded-sm transition-colors cursor-pointer shadow-[var(--shadow-subtle)]"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#B84600]" />
            Tester isolation inter-ministère
          </button>
        </aside>

        {/* CONTENU PRINCIPAL */}
        <section className="lg:col-span-9 space-y-6">
          <div className="pb-5 border-b border-[#DCE2DE] space-y-2">
            <div className="gov-masthead-accent mb-2.5" aria-hidden="true" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
              Module C · ADS GOV360 Admin
            </p>
            <h1 className="font-serif-display text-3xl sm:text-[40px] font-semibold text-[#052014] leading-[1.08] tracking-[-0.015em]">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          {feedback && (
            <div
              className={`flex items-start justify-between gap-3 px-4 py-3 text-xs border rounded-sm ${
                feedback.type === 'ok'
                  ? 'bg-[#E6F4EC] border-[#0E8A4E]/25 text-[#0E8A4E]'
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
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF]">
                <div className="bg-white p-5">
                  <p className="text-xs text-[#5C6F65]">Documents visibles</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#0B3D26] mt-2">
                    {docs.length}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#5C6F65]">Publiés</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#0E8A4E] mt-2">
                    {publishedCount}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#5C6F65]">À valider / réviser</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#92400E] mt-2">
                    {pendingCount}
                  </p>
                </div>
                <div className="bg-white p-5">
                  <p className="text-xs text-[#5C6F65]">Signalements ouverts</p>
                  <p className="font-mono tabular-nums text-2xl font-medium text-[#0B3D26] mt-2">
                    {openReportsCount}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#DCE4DF] p-6">
                <div className="flex items-center justify-between pb-3 border-b border-[#EEF3F0]">
                  <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                    Documents récents en attente
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('documents')}
                    className="text-xs font-semibold text-[#0B3D26] hover:text-[#C24A00] cursor-pointer"
                  >
                    Tout gérer →
                  </button>
                </div>
                <div className="divide-y divide-[#EEF3F0]">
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
                          <p className="font-semibold text-[#0B3D26]">{doc.title}</p>
                          <p className="text-[#5C6F65] font-mono tabular-nums mt-0.5">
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
                    <p className="py-6 text-xs text-[#5C6F65]">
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
                  <Search className="w-4 h-4 text-[#5C6F65] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Rechercher référence, titre, auteur…"
                    className="w-full bg-white border border-[#C5D1C9] pl-9 pr-3 py-2 text-xs rounded-sm min-h-[38px]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    aria-label="Filtrer par classification"
                    value={classFilter}
                    onChange={(e) =>
                      setClassFilter(e.target.value as 'all' | ClassificationLevel)
                    }
                    className="w-full bg-white border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm min-h-[38px]"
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
                    className="w-full bg-white border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm min-h-[38px]"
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

              <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                      <th className="py-3 px-4">Référence & Titre</th>
                      <th className="py-3 px-4">Classification</th>
                      <th className="py-3 px-4">Workflow</th>
                      <th className="py-3 px-4">Maj</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F0] text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5C6F65]">
                          Chargement du référentiel documentaire…
                        </td>
                      </tr>
                    ) : filteredDocs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5C6F65]">
                          Aucun document ne correspond à ces filtres.
                        </td>
                      </tr>
                    ) : (
                      filteredDocs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#FFFFFF]">
                          <td className="py-3.5 px-4 max-w-sm">
                            <p className="font-mono tabular-nums text-[11px] text-[#C24A00]">
                              {doc.uid} · {doc.docType} · v{doc.version}
                            </p>
                            <p className="font-semibold text-[#0B3D26] mt-0.5">{doc.title}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              {doc.originalPdf && (
                                doc.originalPdf.sizeBytes > 0 ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25 rounded-sm text-[10px] font-semibold">
                                    <FileCheck2 className="w-3 h-3 text-[#0E8A4E]" />
                                    PDF original · {doc.originalPdf.pageCount} p.
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 rounded-sm text-[10px] font-semibold">
                                    <AlertCircle className="w-3 h-3 text-[#D97706]" />
                                    PDF à réimporter
                                  </span>
                                )
                              )}
                              <p className="text-[#5C6F65] line-clamp-1">{doc.summary}</p>
                            </div>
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
                          <td className="py-3.5 px-4 font-mono tabular-nums text-[#5C6F65]">
                            {doc.updatedAt}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2.5">
                              <button
                                type="button"
                                disabled={previewLoadingId === doc.id}
                                onClick={() => void openDocumentPreview(doc)}
                                title={doc.originalPdf ? 'Aperçu du PDF original intact' : 'Aperçu PDF'}
                                className="inline-flex items-center gap-1 text-[#0B3D26] hover:text-[#E05A00] font-medium cursor-pointer disabled:opacity-50"
                              >
                                {previewLoadingId === doc.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                                <span className="hidden xl:inline">Aperçu</span>
                              </button>
                              {canCreate && (
                                <button
                                  type="button"
                                  onClick={() => setEditingDoc({ ...doc })}
                                  title="Modifier les métadonnées"
                                  className="text-[#41544A] hover:text-[#0B3D26] cursor-pointer"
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
                                  className="text-[#0B3D26] hover:underline font-medium cursor-pointer"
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
                                    className="text-[#0E8A4E] hover:underline font-semibold cursor-pointer"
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
                                  className="text-[#0E8A4E] hover:underline font-semibold cursor-pointer"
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
                                  className="text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                                >
                                  Archiver
                                </button>
                              )}
                              {!canCreate && (
                                <span className="text-[#7D8F85]">Lecture seule</span>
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
            <div className={uploadedPdfPreviewUrl ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start' : 'max-w-2xl'}>
              <div className={`bg-white border border-[#DCE4DF] p-6 sm:p-8 ${uploadedPdfPreviewUrl ? 'xl:col-span-6' : ''}`}>
                {!canCreate ? (
                  <p className="text-sm text-[#41544A]">
                    Le dépôt documentaire est réservé aux rôles Rédacteur, Validateur, Admin
                    ministériel et Superadministrateur.
                  </p>
                ) : (
                  <form onSubmit={handleCreate} className="space-y-5">
                    <div className="border border-dashed border-[#0E8A4E]/45 bg-[#F7FAF8] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-sm">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[#0B3D26] inline-flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-[#E05A00]" />
                          Importer un acte officiel PDF (.pdf) ou texte (.txt, .md, .csv)
                        </p>
                        <p className="text-[11px] text-[#41544A]">
                          Les PDF officiels (arrêtés, décrets, documents scannés jusqu&apos;à 25 Mo)
                          sont stockés et affichés <strong>100 % intacts</strong> sans aucune
                          modification de mise en page, cachets ou signatures.
                        </p>
                      </div>
                      <label className="px-3.5 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#E05A00] transition-colors cursor-pointer shrink-0 text-center inline-flex items-center justify-center gap-1.5">
                        {uploadingPdf ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Import…
                          </>
                        ) : (
                          'Choisir un fichier'
                        )}
                        <input
                          type="file"
                          accept=".pdf,application/pdf,.txt,.md,.csv"
                          disabled={uploadingPdf}
                          onChange={(e) => void handleFileUpload(e)}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {uploadedPdf && (
                      <div className="bg-[#E6F4EC] border border-[#0E8A4E]/30 rounded-sm p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileCheck2 className="w-4 h-4 text-[#0E8A4E] shrink-0 mt-0.5" />
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-semibold text-[#0B3D26] truncate">
                              {uploadedPdf.originalName}
                            </p>
                            <p className="text-[11px] text-[#28503D] font-mono tabular-nums">
                              {uploadedPdf.pageCount} page{uploadedPdf.pageCount > 1 ? 's' : ''} ·{' '}
                              {formatFileSize(uploadedPdf.sizeBytes)} ·{' '}
                              {uploadedPdf.isScanned ? 'PDF scanné conservé intact' : 'PDF original intact + texte indexé'}
                            </p>
                            <p className="text-[10px] text-[#41544A] font-mono truncate">
                              SHA-256 : {uploadedPdf.sha256.slice(0, 24)}…
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={clearUploadedPdf}
                          title="Retirer le PDF attaché"
                          className="p-1.5 text-[#41544A] hover:text-[#991B1B] hover:bg-white rounded-sm cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Titre du document
                      </label>
                      <input
                        required
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ex. Arrêté portant liste des candidats autorisés (329 agents)"
                        className="w-full border border-[#C5D1C9] px-3 py-2.5 text-sm rounded-sm"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-[#0B3D26]">
                          {uploadedPdf?.isScanned
                            ? 'Mots-clés ou transcription facultative (recherche)'
                            : 'Contenu ou extrait (indexable RAG)'}
                        </label>
                        <button
                          type="button"
                          disabled={classifying}
                          onClick={() => void handleAiClassify()}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C24A00] hover:text-[#0B3D26] cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {classifying ? 'Analyse…' : 'Proposer classement IA'}
                        </button>
                      </div>
                      <textarea
                        rows={uploadedPdf?.isScanned ? 3 : 5}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder={
                          uploadedPdf?.isScanned
                            ? 'Ce PDF est scanné : son rendu original intégral est déjà conservé intact ci-contre. Saisissez ici des mots-clés ou un extrait facultatif pour faciliter la recherche…'
                            : 'Collez le texte administratif ou importez un fichier PDF / texte ci-dessus…'
                        }
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                      />
                    </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                      Résumé synthétique
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Catégorie
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Type
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value as GovDocument['docType'])}
                        className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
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
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Confidentialité
                      </label>
                      <select
                        value={classification}
                        onChange={(e) =>
                          setClassification(e.target.value as ClassificationLevel)
                        }
                        className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                      >
                        <option value="public">Public</option>
                        <option value="interne">Interne</option>
                        <option value="confidentiel">Confidentiel</option>
                        <option value="acces_restreint">Accès restreint</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                      Référence source
                    </label>
                    <input
                      type="text"
                      value={sourceRef}
                      onChange={(e) => setSourceRef(e.target.value)}
                      placeholder="Ex. Journal officiel / circulaire interne (référence à vérifier)"
                      className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving || uploadingPdf}
                      className="px-6 py-2.5 bg-[#0B3D26] text-white hover:bg-[#115235] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Enregistrement…' : 'Enregistrer en brouillon'}
                    </button>
                  </div>
                </form>
                )}
              </div>

              {uploadedPdfPreviewUrl && uploadedPdf && (
                <div className="xl:col-span-6 bg-white border border-[#DCE4DF] rounded-sm overflow-hidden flex flex-col">
                  <div className="px-4 py-3 bg-[#0B3D26] text-white flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[#FFD9BA] font-semibold">
                        Aperçu fidèle · Original intact
                      </p>
                      <p className="text-xs font-medium truncate">{uploadedPdf.originalName}</p>
                    </div>
                    <a
                      href={uploadedPdfPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold rounded-sm shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Plein écran
                    </a>
                  </div>
                  <iframe
                    src={uploadedPdfPreviewUrl}
                    title={uploadedPdf.originalName}
                    className="w-full h-[640px] border-0 bg-[#EEF3F0]"
                  />
                </div>
              )}
            </div>
          )}

          {/* SIGNALEMENTS */}
          {section === 'signalements' && (
            <div className="bg-white border border-[#DCE4DF] divide-y divide-[#EEF3F0]">
              {reports.length === 0 ? (
                <p className="p-8 text-sm text-[#5C6F65]">Aucun signalement enregistré.</p>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-mono text-[#5C6F65] tabular-nums">
                        {rep.createdAt} · {rep.reason} · {rep.reporterLabel}
                      </p>
                      <p className="text-sm font-semibold text-[#0B3D26]">{rep.targetTitle}</p>
                      <p className="text-sm text-[#41544A]">{rep.comment}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-medium text-[#0B3D26]">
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
                          className="px-3 py-1.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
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
                    className="px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    {showAddUser ? 'Fermer le formulaire' : 'Ajouter un agent'}
                  </button>
                </div>
              )}

              {showAddUser && canManageUsers && (
                <form
                  onSubmit={handleCreateUser}
                  className="bg-white border border-[#DCE4DF] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs text-[#41544A] mb-1">Nom complet</label>
                    <input
                      required
                      type="text"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#41544A] mb-1">E-mail</label>
                    <input
                      required
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#41544A] mb-1">Rôle</label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                      className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                    >
                      <option value="redacteur">Rédacteur</option>
                      <option value="validateur">Validateur</option>
                      <option value="admin_ministeriel">Admin ministériel</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    Créer le compte
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px] text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                      <th className="py-3 px-4">Agent</th>
                      <th className="py-3 px-4">Rôle</th>
                      <th className="py-3 px-4">Dernière activité</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F0]">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5C6F65]">
                          Sélectionnez un rôle interne pour consulter les agents du ministère.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B3D26]">{u.fullName}</p>
                            <p className="text-[#5C6F65] font-mono text-[11px]">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 text-[#24362D]">{ROLE_LABELS[u.role]}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[#5C6F65]">
                            {u.lastActiveAt}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium ${
                              u.active ? 'text-[#0E8A4E]' : 'text-[#991B1B]'
                            }`}
                          >
                            {u.active ? 'Actif' : 'Suspendu'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canManageUsers ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleUser(u)}
                                className="text-[#0B3D26] hover:underline font-medium cursor-pointer"
                              >
                                {u.active ? 'Suspendre' : 'Réactiver'}
                              </button>
                            ) : (
                              <span className="text-[#7D8F85]">—</span>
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
            <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
              {!canManageUsers ? (
                <p className="p-8 text-sm text-[#41544A]">
                  Le journal d&apos;audit ministériel est réservé aux rôles Admin ministériel
                  et Superadministrateur.
                </p>
              ) : (
                <table className="w-full text-left border-collapse min-w-[680px] text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                      <th className="py-3 px-4">Horodatage</th>
                      <th className="py-3 px-4">Acteur</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Cible</th>
                      <th className="py-3 px-4 text-right">Résultat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F0]">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#5C6F65]">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0B3D26]">{log.actorName}</td>
                        <td className="py-3 px-4 text-[#24362D]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[#41544A]">{log.target}</td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            log.outcome === 'autorise' ? 'text-[#0E8A4E]' : 'text-[#991B1B]'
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
          className="fixed inset-0 z-50 bg-[#062819]/60 backdrop-blur-[2px] flex items-center justify-center p-4 animate-gov-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#DCE4DF] w-full max-w-xl rounded-sm p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF3F0]">
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                Modifier métadonnées · {editingDoc.uid}
              </h2>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">Titre</label>
                <input
                  required
                  type="text"
                  value={editingDoc.title}
                  onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })}
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">Résumé</label>
                <textarea
                  required
                  rows={2}
                  value={editingDoc.summary}
                  onChange={(e) => setEditingDoc({ ...editingDoc, summary: e.target.value })}
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0B3D26] mb-1">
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
                    className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                  >
                    <option value="public">Public</option>
                    <option value="interne">Interne</option>
                    <option value="confidentiel">Confidentiel</option>
                    <option value="acces_restreint">Accès restreint</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0B3D26] mb-1">Type</label>
                  <select
                    value={editingDoc.docType}
                    onChange={(e) =>
                      setEditingDoc({
                        ...editingDoc,
                        docType: e.target.value as GovDocument['docType'],
                      })
                    }
                    className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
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
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Référence source
                </label>
                <input
                  type="text"
                  value={editingDoc.sourceReference}
                  onChange={(e) =>
                    setEditingDoc({ ...editingDoc, sourceReference: e.target.value })
                  }
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm"
                />
              </div>
              <div className="bg-[#F7FAF8] border border-[#DCE4DF] p-3.5 rounded-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#0B3D26] inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#0E8A4E]" />
                    {editingDoc.originalPdf
                      ? `PDF original intact : ${editingDoc.originalPdf.originalName}`
                      : 'Aucun PDF original attaché'}
                  </p>
                  <p className="text-[10px] text-[#5C6F65] font-mono">
                    {editingDoc.originalPdf
                      ? `${editingDoc.originalPdf.pageCount} p. · ${formatFileSize(editingDoc.originalPdf.sizeBytes)}`
                      : 'Attachez le fichier PDF scanné/signé pour un affichage intact.'}
                  </p>
                </div>
                <label className="px-3 py-1.5 bg-white border border-[#C5D1C9] hover:border-[#E05A00] text-[11px] font-semibold text-[#0B3D26] rounded-sm cursor-pointer shrink-0 text-center">
                  {editingPdfUploading
                    ? 'Import…'
                    : editingDoc.originalPdf
                    ? 'Remplacer le PDF'
                    : 'Joindre un PDF'}
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    disabled={editingPdfUploading}
                    onChange={(e) => void handleReplaceEditPdf(e)}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-[#EEF3F0]">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-4 py-2 text-xs font-medium text-[#41544A] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving || editingPdfUploading}
                  className="px-5 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Sauvegarde…' : 'Enregistrer nouvelle version'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE APERÇU PDF INTACT (ADMIN RBAC) */}
      {previewDocModal && (
        <div
          className="fixed inset-0 z-50 bg-[#062819]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu ${previewDocModal.doc.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDocModal(null);
          }}
        >
          <div className="bg-white w-full max-w-5xl h-[90vh] rounded-sm shadow-2xl border border-[#DCE4DF] flex flex-col overflow-hidden animate-gov-in">
            <div className="h-1.5 grid grid-cols-3 shrink-0">
              <div className="bg-[#E05A00]" />
              <div className="bg-white" />
              <div className="bg-[#0E8A4E]" />
            </div>
            <header className="px-5 py-4 bg-[#F7FAF8] border-b border-[#DCE4DF] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-[#C24A00]">
                    {previewDocModal.doc.uid}
                  </span>
                  {previewDocModal.doc.originalPdf && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25 rounded-sm font-semibold">
                      <FileCheck2 className="w-3 h-3 text-[#0E8A4E]" />
                      PDF original intact · {previewDocModal.doc.originalPdf.pageCount} p.
                    </span>
                  )}
                </div>
                <h3 className="font-serif-display text-xl font-semibold text-[#0B3D26] truncate mt-0.5">
                  {previewDocModal.doc.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDocModal.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#C5D1C9] hover:border-[#0B3D26] text-xs font-semibold text-[#0B3D26] rounded-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Plein écran</span>
                </a>
                <a
                  href={previewDocModal.blobUrl}
                  download={previewDocModal.filename}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E05A00] hover:bg-[#C24A00] text-white text-xs font-semibold rounded-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Télécharger</span>
                </a>
                <button
                  type="button"
                  aria-label="Fermer l'aperçu"
                  onClick={() => setPreviewDocModal(null)}
                  className="p-1.5 text-[#41544A] hover:text-[#0B3D26] hover:bg-white rounded-sm cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>
            <iframe
              src={previewDocModal.blobUrl}
              title={previewDocModal.doc.title}
              className="flex-1 w-full border-0 bg-[#EEF3F0]"
            />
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
