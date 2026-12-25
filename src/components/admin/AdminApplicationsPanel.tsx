import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSearch,
  FileText,
  HelpCircle,
  Info,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationDocDeclaration,
  ApplicationStatus,
  CitizenApplication,
  DocumentAnomaly,
  DocumentHumanStatus,
} from '../../types/domain';
import {
  APPLICATION_STATUS_META,
  DOCUMENT_AI_VERDICT_META,
  DOCUMENT_HUMAN_STATUS_META,
  PAYMENT_METHOD_META,
} from '../../i18n/locales';
import {
  buildUploadPreviewUrl,
  fetchApplications,
  reanalyzeApplicationDocument,
  updateApplicationStatus,
  validateApplicationDocumentHuman,
} from '../../lib/api';

interface AdminApplicationsPanelProps {
  ctx: ActiveSessionContext;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function anomalyOrder(severity: DocumentAnomaly['severity']): number {
  if (severity === 'critique') return 0;
  if (severity === 'attention') return 1;
  return 2;
}

function getScoreBarClass(score: number): string {
  if (score >= 80) return 'bg-[#1F6E4A]';
  if (score >= 60) return 'bg-[#B08D57]';
  return 'bg-[#991B1B]';
}

function getDocCounts(app: CitizenApplication) {
  const uploaded = app.documentDeclarations.filter((d) => Boolean(d.uploadedFile));
  const validated = uploaded.filter(
    (d) => d.uploadedFile?.humanValidationStatus === 'valide_humain'
  );
  const refused = uploaded.filter(
    (d) => d.uploadedFile?.humanValidationStatus === 'refuse_humain'
  );
  const critical = uploaded.filter(
    (d) => d.uploadedFile?.analysis?.recommendedVerdict === 'rejet_suggere'
  );
  const pendingHuman = uploaded.filter(
    (d) => d.uploadedFile?.humanValidationStatus === 'en_attente'
  );
  return {
    totalDocs: app.documentDeclarations.length,
    uploadedCount: uploaded.length,
    validatedCount: validated.length,
    refusedCount: refused.length,
    criticalCount: critical.length,
    pendingHumanCount: pendingHuman.length,
  };
}

export function AdminApplicationsPanel({ ctx }: AdminApplicationsPanelProps) {
  const [items, setItems] = useState<CitizenApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [selected, setSelected] = useState<CitizenApplication | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [docNote, setDocNote] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [reanalyzingDocId, setReanalyzingDocId] = useState<string | null>(null);
  const [validatingDocId, setValidatingDocId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showDossierContext, setShowDossierContext] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canProcess =
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchApplications(ctx);
      setItems(res.applications);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur chargement des demandes.',
      });
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = useMemo(() => {
    let inInstruction = 0;
    let readyForReview = 0;
    let alertDetected = 0;
    let pendingPieces = 0;
    for (const app of items) {
      if (app.status === 'payee_demo' || app.status === 'en_instruction') {
        inInstruction += 1;
      }
      if (app.aiGlobalStatus === 'pret_pour_revue') readyForReview += 1;
      if (app.aiGlobalStatus === 'alerte_detectee') alertDetected += 1;
      pendingPieces += getDocCounts(app).pendingHumanCount;
    }
    return { inInstruction, readyForReview, alertDetected, pendingPieces };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        return `${a.referenceCode} ${a.typeTitle} ${a.applicant.fullName} ${a.applicant.email}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [items, query, statusFilter]);

  const openDossier = (app: CitizenApplication) => {
    setSelected(app);
    const firstWithFile = app.documentDeclarations.find((d) => Boolean(d.uploadedFile));
    const initialDoc = firstWithFile || app.documentDeclarations[0] || null;
    setActiveDocId(initialDoc?.docId || null);
    setDocNote(initialDoc?.uploadedFile?.humanValidationNote || '');
    setActionNote('');
    setZoomed(false);
    setShowDossierContext(false);
    setFeedback(null);
  };

  const selectDocTab = (decl: ApplicationDocDeclaration) => {
    setActiveDocId(decl.docId);
    setDocNote(decl.uploadedFile?.humanValidationNote || '');
    setZoomed(false);
  };

  const activeDecl = useMemo(() => {
    if (!selected) return null;
    return (
      selected.documentDeclarations.find((d) => d.docId === activeDocId) ||
      selected.documentDeclarations[0] ||
      null
    );
  }, [selected, activeDocId]);

  const selectedDocCounts = useMemo(
    () => (selected ? getDocCounts(selected) : null),
    [selected]
  );

  const syncUpdatedApplication = (updated: CitizenApplication) => {
    setSelected(updated);
    setItems((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleValidateDocument = async (decision: DocumentHumanStatus) => {
    if (!selected || !activeDecl || !activeDecl.uploadedFile) return;
    const trimmed = docNote.trim();
    if (decision === 'refuse_humain' && !trimmed) {
      setFeedback({
        type: 'err',
        text: 'Un motif explicite est obligatoire pour refuser une pièce justificative.',
      });
      return;
    }
    setValidatingDocId(activeDecl.docId);
    setFeedback(null);
    try {
      const res = await validateApplicationDocumentHuman(
        ctx,
        selected.id,
        activeDecl.docId,
        decision,
        trimmed
      );
      syncUpdatedApplication(res.application);
      setFeedback({
        type: 'ok',
        text: `Pièce « ${activeDecl.label} » marquée : ${DOCUMENT_HUMAN_STATUS_META[decision].label}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la validation humaine.',
      });
    } finally {
      setValidatingDocId(null);
    }
  };

  const handleReanalyzeDocument = async () => {
    if (!selected || !activeDecl || !activeDecl.uploadedFile) return;
    setReanalyzingDocId(activeDecl.docId);
    setFeedback(null);
    try {
      const res = await reanalyzeApplicationDocument(ctx, selected.id, activeDecl.docId);
      syncUpdatedApplication(res.application);
      setFeedback({
        type: 'ok',
        text: `Pré-analyse automatique relancée pour « ${activeDecl.label} ».`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de relancer la pré-analyse.',
      });
    } finally {
      setReanalyzingDocId(null);
    }
  };

  const runTransition = async (target: ApplicationStatus) => {
    if (!selected) return;
    if ((target === 'complement_requis' || target === 'rejetee') && !actionNote.trim()) {
      setFeedback({
        type: 'err',
        text: 'Veuillez saisir un motif explicite avant de demander un complément ou rejeter.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await updateApplicationStatus(ctx, selected.id, target, actionNote.trim());
      syncUpdatedApplication(res.application);
      setActionNote('');
      setFeedback({
        type: 'ok',
        text: `Demande ${res.application.referenceCode} mise à jour → ${APPLICATION_STATUS_META[target].short}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Transition refusée.',
      });
    } finally {
      setBusy(false);
    }
  };

  const activeFile = activeDecl?.uploadedFile;
  const activeAnalysis = activeFile?.analysis;
  const activeSortedAnomalies = useMemo(() => {
    if (!activeAnalysis?.anomalies) return [];
    return [...activeAnalysis.anomalies].sort(
      (a, b) => anomalyOrder(a.severity) - anomalyOrder(b.severity)
    );
  }, [activeAnalysis]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#EFEBE1]">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#B08D57]" />
            Instruction &amp; validation humaine des pièces
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Pré-analyse automatique indicative · Toute validation ou décision finale reste strictement
            humaine et isolée par ministère.
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#475569]">
          {filtered.length} dossier(s) visible(s)
        </span>
      </div>

      {/* Synthèse opérationnelle */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2DCD0] p-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">À instruire</p>
          <p className="font-serif-display text-2xl font-semibold text-[#0B1F3A] mt-0.5 tabular-nums">
            {kpis.inInstruction}
          </p>
        </div>
        <div className="bg-white border border-[#E2DCD0] p-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">Pièces en attente d&apos;agent</p>
          <p className="font-serif-display text-2xl font-semibold text-[#16325C] mt-0.5 tabular-nums">
            {kpis.pendingPieces}
          </p>
        </div>
        <div className="bg-white border border-[#E2DCD0] p-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">Dossiers pré-conformes</p>
          <p className="font-serif-display text-2xl font-semibold text-[#1F6E4A] mt-0.5 tabular-nums">
            {kpis.readyForReview}
          </p>
        </div>
        <div className="bg-white border border-[#E2DCD0] p-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">Alertes IA à contrôler</p>
          <p className="font-serif-display text-2xl font-semibold text-[#991B1B] mt-0.5 tabular-nums">
            {kpis.alertDetected}
          </p>
        </div>
      </div>

      {feedback && !selected && (
        <div
          className={`px-4 py-2.5 text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#EAF3EE] border-[#1F6E4A]/25 text-[#1F6E4A]'
              : 'bg-[#FEE2E2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher référence, nom, démarche…"
            className="w-full bg-white border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs rounded-sm"
          />
        </div>
        <select
          aria-label="Filtrer par statut"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
          className="bg-white border border-[#CBD5E1] px-3 py-2 text-xs rounded-sm"
        >
          <option value="all">Tous les statuts</option>
          {(Object.keys(APPLICATION_STATUS_META) as ApplicationStatus[]).map((st) => (
            <option key={st} value={st}>
              {APPLICATION_STATUS_META[st].short}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-xs text-[#64748B]">Chargement des demandes…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-xs text-[#64748B]">
            Aucune demande citoyenne dans votre périmètre ministériel actuel.
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[860px] text-xs">
            <thead>
              <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Démarche</th>
                <th className="py-3 px-4">Demandeur</th>
                <th className="py-3 px-4">Pièces &amp; Pré-analyse</th>
                <th className="py-3 px-4">Quittance</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4 text-right">Revue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE1]">
              {filtered.map((app) => {
                const st = APPLICATION_STATUS_META[app.status];
                const counts = getDocCounts(app);
                return (
                  <tr key={app.id} className="hover:bg-[#FCFBF8]">
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0B1F3A]">
                      {app.referenceCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0B1F3A]">{app.typeTitle}</p>
                      <p className="text-[11px] text-[#64748B]">{app.ministryName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#0B1F3A]">{app.applicant.fullName}</p>
                      <p className="text-[11px] text-[#64748B]">{app.applicant.phone}</p>
                    </td>
                    <td className="py-3 px-4">
                      {counts.uploadedCount === 0 ? (
                        <span className="text-[11px] text-[#94A3B8]">
                          Sans pièce téléversée
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {app.aiGlobalStatus === 'pret_pour_revue' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#EAF3EE] text-[#1F6E4A] rounded-sm">
                                <Sparkles className="w-2.5 h-2.5" />
                                Pré-conforme
                              </span>
                            ) : app.aiGlobalStatus === 'alerte_detectee' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#FEE2E2] text-[#991B1B] rounded-sm">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                Alerte
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#EFEBE1] text-[#475569] rounded-sm">
                                En cours
                              </span>
                            )}
                            {typeof app.aiGlobalScore === 'number' && (
                              <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0B1F3A]">
                                {app.aiGlobalScore}/100
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-[10px] text-[#64748B]">
                            {counts.validatedCount}/{counts.uploadedCount} validée(s) humain
                            {counts.refusedCount > 0 ? ` · ${counts.refusedCount} refusée(s)` : ''}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                      {app.payment ? (
                        <span className="text-[#1F6E4A]">{app.payment.receiptNumber}</span>
                      ) : (
                        <span className="text-[#92400E]">En attente</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-sm ${st.surfaceClass} ${st.textClass}`}
                      >
                        {st.short}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDossier(app)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0B1F3A] text-[#F8F6F1] text-[11px] font-semibold rounded-sm hover:bg-[#16325C] cursor-pointer"
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                        Examiner
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Console de revue split-pane avec validation humaine obligatoire */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/70 backdrop-blur-[2px] p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Examen du dossier ${selected.referenceCode}`}
        >
          <div className="bg-white border border-[#E2DCD0] w-full max-w-6xl rounded-sm shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
            {/* En-tête modal */}
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2DCD0] bg-[#FCFBF8] shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <span className="font-mono text-xs font-semibold text-[#93713E]">
                    {selected.referenceCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-sm ${APPLICATION_STATUS_META[selected.status].surfaceClass} ${APPLICATION_STATUS_META[selected.status].textClass}`}
                  >
                    {APPLICATION_STATUS_META[selected.status].short}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#0B1F3A] text-[#F8F6F1] rounded-sm">
                    <UserCheck className="w-3 h-3 text-[#B08D57]" />
                    Validation humaine obligatoire
                  </span>
                </div>
                <h3 className="font-serif-display text-xl sm:text-2xl font-semibold text-[#0B1F3A] truncate">
                  {selected.typeTitle}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {selected.applicant.fullName} · {selected.ministryName}
                  {selectedDocCounts && selectedDocCounts.uploadedCount > 0 && (
                    <span className="ml-2 font-mono tabular-nums text-[#0B1F3A]">
                      ({selectedDocCounts.validatedCount}/{selectedDocCounts.uploadedCount} pièce(s)
                      validée(s))
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0B1F3A] hover:bg-[#EFEBE1] rounded-sm cursor-pointer shrink-0"
                aria-label="Fermer la fenêtre d'examen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Notification locale dans la console */}
            {feedback && (
              <div
                className={`px-5 py-2 text-xs font-medium border-b flex items-center gap-2 shrink-0 ${
                  feedback.type === 'ok'
                    ? 'bg-[#EAF3EE] border-[#1F6E4A]/20 text-[#1F6E4A]'
                    : 'bg-[#FEE2E2] border-[#DC2626]/20 text-[#991B1B]'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Rail de sélection des pièces */}
            <div className="px-5 py-2.5 border-b border-[#EFEBE1] bg-[#F8F6F1] flex items-center gap-2 overflow-x-auto shrink-0">
              <span className="text-[11px] font-semibold text-[#64748B] whitespace-nowrap mr-1">
                Pièces du dossier :
              </span>
              {selected.documentDeclarations.map((decl) => {
                const isSelected = activeDecl?.docId === decl.docId;
                const uf = decl.uploadedFile;
                let dotColor = 'bg-[#CBD5E1]';
                if (uf?.humanValidationStatus === 'valide_humain') dotColor = 'bg-[#1F6E4A]';
                else if (uf?.humanValidationStatus === 'refuse_humain') dotColor = 'bg-[#991B1B]';
                else if (uf?.analysis?.recommendedVerdict === 'rejet_suggere')
                  dotColor = 'bg-[#DC2626]';
                else if (uf?.analysis?.recommendedVerdict === 'a_verifier')
                  dotColor = 'bg-[#B08D57]';
                else if (uf) dotColor = 'bg-[#16325C]';

                return (
                  <button
                    key={decl.docId}
                    type="button"
                    onClick={() => selectDocTab(decl)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-medium border rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B1F3A] text-[#F8F6F1] border-[#0B1F3A]'
                        : 'bg-white text-[#334155] border-[#E2DCD0] hover:border-[#B08D57]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                    <span className="max-w-[200px] truncate">{decl.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Corps split-pane */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
              {/* Volet gauche : Visionneuse sécurisée du fichier */}
              <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[#E2DCD0] bg-[#0B1F3A]/[0.03] flex flex-col min-h-[340px]">
                <div className="px-4 py-2.5 border-b border-[#E2DCD0] bg-white flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0B1F3A] truncate">
                      {activeDecl?.label || 'Sélectionnez une pièce'}
                    </p>
                    {activeFile && (
                      <p className="font-mono text-[10px] text-[#64748B] truncate">
                        {activeFile.originalName} · {formatBytes(activeFile.sizeBytes)} · SHA-256{' '}
                        {activeFile.sha256.slice(0, 12)}…
                      </p>
                    )}
                  </div>
                  {activeFile && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeFile.mimeType !== 'application/pdf' && (
                        <button
                          type="button"
                          onClick={() => setZoomed((z) => !z)}
                          className="p-1.5 border border-[#CBD5E1] bg-white text-[#0B1F3A] hover:bg-[#F8F6F1] rounded-sm cursor-pointer"
                          title={zoomed ? 'Réduire' : 'Agrandir l’image'}
                          aria-label={zoomed ? 'Réduire' : 'Agrandir l’image'}
                        >
                          {zoomed ? (
                            <Minimize2 className="w-3.5 h-3.5" />
                          ) : (
                            <Maximize2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <a
                        href={buildUploadPreviewUrl(ctx, activeFile.id)}
                        download={activeFile.originalName}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBD5E1] bg-white text-[11px] font-medium text-[#0B1F3A] hover:bg-[#F8F6F1] rounded-sm"
                      >
                        <Download className="w-3 h-3" />
                        Télécharger
                      </a>
                    </div>
                  )}
                </div>

                <div className="flex-1 p-4 flex items-center justify-center overflow-auto min-h-[300px]">
                  {activeFile ? (
                    activeFile.mimeType === 'application/pdf' ? (
                      <iframe
                        src={buildUploadPreviewUrl(ctx, activeFile.id)}
                        title={activeFile.originalName}
                        className="w-full h-[460px] bg-white border border-[#E2DCD0] rounded-sm"
                      />
                    ) : (
                      <img
                        src={buildUploadPreviewUrl(ctx, activeFile.id)}
                        alt={activeFile.originalName}
                        className={`object-contain border border-[#E2DCD0] bg-white shadow-sm rounded-sm transition-transform duration-200 ${
                          zoomed
                            ? 'max-w-none w-[160%] cursor-zoom-out'
                            : 'max-h-[460px] w-auto max-w-full cursor-zoom-in'
                        }`}
                        onClick={() => setZoomed((z) => !z)}
                      />
                    )
                  ) : (
                    <div className="max-w-sm text-center space-y-2 py-12">
                      <div className="w-12 h-12 mx-auto rounded-sm bg-[#EFEBE1] flex items-center justify-center text-[#64748B]">
                        <FileText className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-semibold text-[#0B1F3A]">
                        Aucun fichier téléversé sur cette pièce
                      </p>
                      <p className="text-[11px] text-[#64748B] leading-relaxed">
                        {activeDecl?.provided
                          ? `Dossier de démonstration déclaré (réf. : ${activeDecl.referenceNumber || 'non renseignée'}). Aucune numérisation physique n’est rattachée à cette pièce.`
                          : 'Le demandeur n’a pas encore fourni de justificatif numérisé pour ce document.'}
                      </p>
                    </div>
                  )}
                </div>

                {activeFile && (
                  <div className="px-4 py-2 border-t border-[#E2DCD0] bg-white flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#1F6E4A]" />
                      Format vérifié par signature binaire · {activeFile.mimeType}
                    </span>
                    <span className="font-mono tabular-nums">
                      Déposé le {activeFile.uploadedAt}
                    </span>
                  </div>
                )}
              </div>

              {/* Volet droit : Pré-analyse IA + Validation humaine + Contexte */}
              <div className="lg:col-span-6 p-5 space-y-4 overflow-y-auto bg-white">
                {/* Rapport de pré-analyse automatique */}
                {activeFile && (
                  <div className="border border-[#E2DCD0] bg-[#FCFBF8] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#B08D57]" />
                          Rapport de pré-analyse automatique
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          Aide à l&apos;instruction uniquement · Ne vaut jamais décision officielle.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {activeAnalysis && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm ${DOCUMENT_AI_VERDICT_META[activeAnalysis.recommendedVerdict].surfaceClass} ${DOCUMENT_AI_VERDICT_META[activeAnalysis.recommendedVerdict].textClass}`}
                          >
                            {DOCUMENT_AI_VERDICT_META[activeAnalysis.recommendedVerdict].short}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={reanalyzingDocId === activeDecl?.docId}
                          onClick={() => void handleReanalyzeDocument()}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#CBD5E1] bg-white text-[10px] font-semibold text-[#0B1F3A] hover:bg-[#F8F6F1] rounded-sm disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              reanalyzingDocId === activeDecl?.docId ? 'animate-spin' : ''
                            }`}
                          />
                          Relancer
                        </button>
                      </div>
                    </div>

                    {activeFile.analysisStatus === 'erreur' ? (
                      <div className="bg-[#FEE2E2]/60 border border-[#DC2626]/25 p-3 text-xs text-[#991B1B] flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {activeFile.analysisError ||
                            'L’analyse automatique n’a pas pu aboutir sur ce fichier. Vous pouvez le vérifier directement et statuer humainement.'}
                        </span>
                      </div>
                    ) : activeAnalysis ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3 text-[11px]">
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-[#64748B]">Lisibilité</span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                                {activeAnalysis.legibilityScore}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#E2DCD0] rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${getScoreBarClass(
                                  activeAnalysis.legibilityScore
                                )}`}
                                style={{ width: `${Math.min(100, Math.max(0, activeAnalysis.legibilityScore))}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-[#64748B]">Complétude</span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                                {activeAnalysis.completenessScore}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#E2DCD0] rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${getScoreBarClass(
                                  activeAnalysis.completenessScore
                                )}`}
                                style={{ width: `${Math.min(100, Math.max(0, activeAnalysis.completenessScore))}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] bg-white border border-[#EFEBE1] px-3 py-2 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Type détecté :</span>
                            <span className="font-medium text-[#0B1F3A] flex items-center gap-1">
                              {activeAnalysis.detectedDocumentType}
                              {activeAnalysis.matchesExpectedType ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#1F6E4A]" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-[#991B1B]" />
                              )}
                            </span>
                          </div>
                          <p className="text-[#334155] leading-relaxed">{activeAnalysis.summary}</p>
                        </div>

                        {activeAnalysis.extractedFields.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-[#0B1F3A]">
                              Champs extraits &amp; concordance demandeur
                            </p>
                            <div className="bg-white border border-[#EFEBE1] divide-y divide-[#EFEBE1]">
                              {activeAnalysis.extractedFields.map((f, idx) => (
                                <div
                                  key={`${f.label}-${idx}`}
                                  className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px]"
                                >
                                  <span className="text-[#64748B] shrink-0">{f.label}</span>
                                  <span className="flex items-center gap-1.5 font-medium text-[#0B1F3A] text-right min-w-0">
                                    <span className="truncate">{f.value || '—'}</span>
                                    {f.matchesApplicant === 'oui' && (
                                      <CheckCircle2
                                        className="w-3.5 h-3.5 text-[#1F6E4A] shrink-0"
                                        aria-label="Concordant"
                                      />
                                    )}
                                    {f.matchesApplicant === 'non' && (
                                      <XCircle
                                        className="w-3.5 h-3.5 text-[#991B1B] shrink-0"
                                        aria-label="Non concordant"
                                      />
                                    )}
                                    {f.matchesApplicant === 'non_verifiable' && (
                                      <HelpCircle
                                        className="w-3.5 h-3.5 text-[#94A3B8] shrink-0"
                                        aria-label="Non vérifiable"
                                      />
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {activeSortedAnomalies.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-[#0B1F3A]">
                              Points de vigilance détectés ({activeSortedAnomalies.length})
                            </p>
                            <ul className="space-y-1">
                              {activeSortedAnomalies.map((an, idx) => {
                                const cls =
                                  an.severity === 'critique'
                                    ? 'bg-[#FEE2E2]/70 border-[#DC2626]/25 text-[#991B1B]'
                                    : an.severity === 'attention'
                                    ? 'bg-[#FEF3C7]/70 border-[#B08D57]/30 text-[#92400E]'
                                    : 'bg-[#E8EEF6]/60 border-[#16325C]/15 text-[#16325C]';
                                return (
                                  <li
                                    key={idx}
                                    className={`px-2.5 py-1.5 border text-[11px] flex items-start gap-1.5 ${cls}`}
                                  >
                                    {an.severity === 'critique' ? (
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    ) : an.severity === 'attention' ? (
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    ) : (
                                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    )}
                                    <span>{an.message}</span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">Analyse en cours…</p>
                    )}
                  </div>
                )}

                {/* Validation humaine obligatoire de la pièce */}
                <div className="border-2 border-[#0B1F3A]/15 bg-[#F8F6F1] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#16325C]" />
                      Validation humaine de cette pièce
                    </p>
                    {activeFile && (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm ${DOCUMENT_HUMAN_STATUS_META[activeFile.humanValidationStatus].surfaceClass} ${DOCUMENT_HUMAN_STATUS_META[activeFile.humanValidationStatus].textClass}`}
                      >
                        {DOCUMENT_HUMAN_STATUS_META[activeFile.humanValidationStatus].label}
                      </span>
                    )}
                  </div>

                  {activeFile ? (
                    <>
                      {activeFile.humanValidatedBy && (
                        <p className="text-[11px] text-[#475569]">
                          Dernière décision par <strong>{activeFile.humanValidatedBy}</strong>
                          {activeFile.humanValidatedAt ? ` le ${activeFile.humanValidatedAt}` : ''}.
                        </p>
                      )}
                      {canProcess ? (
                        <div className="space-y-2.5">
                          <textarea
                            rows={2}
                            value={docNote}
                            onChange={(e) => setDocNote(e.target.value)}
                            placeholder="Observation d’agent (obligatoire en cas de refus de la pièce)…"
                            className="w-full border border-[#CBD5E1] bg-white px-3 py-2 text-xs rounded-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={validatingDocId === activeDecl?.docId}
                              onClick={() => void handleValidateDocument('valide_humain')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1F6E4A] text-white text-xs font-semibold rounded-sm hover:bg-[#18593B] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Valider cette pièce
                            </button>
                            <button
                              type="button"
                              disabled={validatingDocId === activeDecl?.docId}
                              onClick={() => void handleValidateDocument('refuse_humain')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#991B1B] text-white text-xs font-semibold rounded-sm hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Refuser la pièce
                            </button>
                            {activeFile.humanValidationStatus !== 'en_attente' && (
                              <button
                                type="button"
                                disabled={validatingDocId === activeDecl?.docId}
                                onClick={() => void handleValidateDocument('en_attente')}
                                className="px-3 py-2 border border-[#CBD5E1] bg-white text-[#475569] text-xs font-medium rounded-sm hover:text-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                              >
                                Remettre en attente
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#64748B]">
                          Basculez sur « Validateur », « Admin ministériel » ou « Superadministrateur »
                          pour valider ou refuser cette pièce.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-[#64748B]">
                      Aucun fichier numérisé à valider sur cette pièce de démonstration.
                    </p>
                  )}
                </div>

                {/* Contexte demandeur, paiement et critères */}
                <div className="border border-[#E2DCD0]">
                  <button
                    type="button"
                    onClick={() => setShowDossierContext((v) => !v)}
                    className="w-full px-4 py-2.5 bg-[#FCFBF8] text-left flex items-center justify-between text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8F6F1] cursor-pointer"
                  >
                    <span>Identité, quittance &amp; critères déclarés</span>
                    <span className="text-[11px] text-[#64748B] font-normal">
                      {showDossierContext ? 'Masquer' : 'Afficher'}
                    </span>
                  </button>
                  {showDossierContext && (
                    <div className="p-4 space-y-3 text-xs border-t border-[#EFEBE1]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                            Identité déclarée
                          </p>
                          <p className="font-semibold text-[#0B1F3A]">
                            {selected.applicant.fullName} ({selected.applicant.nationality})
                          </p>
                          <p className="text-[#475569]">
                            Né(e) le {selected.applicant.birthDate} à {selected.applicant.birthPlace}
                          </p>
                          <p className="font-mono text-[#475569]">{selected.applicant.idNumber}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#64748B]">
                            Quittance (démonstration)
                          </p>
                          {selected.payment ? (
                            <>
                              <p className="font-mono font-semibold text-[#1F6E4A]">
                                {selected.payment.receiptNumber}
                              </p>
                              <p className="text-[#475569]">
                                {selected.payment.amountXof.toLocaleString('fr-FR')} FCFA ·{' '}
                                {PAYMENT_METHOD_META[selected.payment.method].label}
                              </p>
                            </>
                          ) : (
                            <p className="text-[#92400E] font-medium">Paiement non enregistré</p>
                          )}
                        </div>
                      </div>
                      <div className="border border-[#EFEBE1] divide-y divide-[#EFEBE1]">
                        {Object.entries(selected.criteriaAnswers).map(([k, v]) => (
                          <div key={k} className="px-3 py-1.5 flex justify-between gap-4">
                            <span className="font-mono text-[#64748B]">{k}</span>
                            <span className="text-[#0B1F3A] text-right font-medium">
                              {typeof v === 'boolean' ? (v ? 'Confirmé' : 'Non') : String(v || '—')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Barre de décision finale du dossier */}
            <div className="border-t border-[#E2DCD0] bg-[#FCFBF8] px-5 py-3.5 shrink-0 space-y-2.5">
              {selectedDocCounts &&
                selectedDocCounts.uploadedCount > 0 &&
                (selectedDocCounts.refusedCount > 0 || selectedDocCounts.pendingHumanCount > 0) && (
                  <div className="flex items-center gap-2 text-[11px] text-[#92400E] bg-[#FEF3C7]/70 border border-[#B08D57]/30 px-3 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedDocCounts.refusedCount > 0
                        ? `${selectedDocCounts.refusedCount} pièce(s) refusée(s) : l’approbation finale est bloquée tant que le citoyen n’a pas remplacé la pièce.`
                        : `${selectedDocCounts.pendingHumanCount} pièce(s) téléversée(s) attendent encore votre validation humaine.`}
                    </span>
                  </div>
                )}

              {canProcess ? (
                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                  <input
                    type="text"
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    placeholder="Observation ou motif de décision finale (obligatoire pour complément ou rejet)…"
                    className="flex-1 bg-white border border-[#CBD5E1] px-3 py-2 text-xs rounded-sm"
                  />
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {(selected.status === 'payee_demo' || selected.status === 'complement_requis') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('en_instruction')}
                        className="px-3.5 py-2 bg-[#16325C] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Passer en instruction
                      </button>
                    )}
                    {(selected.status === 'payee_demo' || selected.status === 'en_instruction') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('complement_requis')}
                        className="px-3.5 py-2 bg-[#92400E] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Demander un complément
                      </button>
                    )}
                    {selected.status === 'en_instruction' && (
                      <button
                        type="button"
                        disabled={busy || Boolean(selectedDocCounts && selectedDocCounts.refusedCount > 0)}
                        onClick={() => void runTransition('approuvee')}
                        className="px-3.5 py-2 bg-[#1F6E4A] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Approuver le dossier
                      </button>
                    )}
                    {(selected.status === 'en_instruction' || selected.status === 'approuvee') && (
                      <button
                        type="button"
                        disabled={busy || Boolean(selectedDocCounts && selectedDocCounts.refusedCount > 0)}
                        onClick={() => void runTransition('prete_au_retrait')}
                        className="px-3.5 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Prête au retrait
                      </button>
                    )}
                    {selected.status !== 'prete_au_retrait' && selected.status !== 'rejetee' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('rejetee')}
                        className="px-3.5 py-2 bg-[#991B1B] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Rejeter
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">
                  Mode consultation seule. Basculez sur « Validateur », « Admin ministériel » ou
                  « Superadministrateur » pour statuer sur ce dossier.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
