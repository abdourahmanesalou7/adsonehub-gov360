import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSearch,
  FileSignature,
  FileText,
  HelpCircle,
  Info,
  Mail,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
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
  advanceApplicationWorkflow,
  assignApplicationToAgent,
  fetchApplications,
  fetchAppointments,
  fetchComplaints,
  fetchIssuedDocumentBlobUrl,
  fetchMinistryAgents,
  fetchMinistrySignatories,
  fetchQueueTickets,
  fetchUploadBlobUrl,
  generateIssuedDocument,
  reanalyzeApplicationDocument,
  resendIssuedDocumentEmail,
  respondComplaintApi,
  signApplicationAsMinister,
  updateApplicationStatus,
  updateAppointmentStatusApi,
  updateQueueTicketStatusApi,
  validateApplicationDocumentHuman,
  type MinistryAgentSummary,
  type MinistrySignatoryItem,
} from '../../lib/api';
import type {
  AppointmentStatus,
  CitizenAppointment,
  CitizenComplaint,
  ComplaintStatus,
  QueueTicket,
  QueueTicketStatus,
} from '../../types/domain';
import { IssuanceWorkflowStepper } from '../documents/IssuanceWorkflowStepper';
import { BacDiplomaPreview } from '../documents/BacDiplomaPreview';
import { SignaturePad } from '../ui/SignaturePad';

const PDF_SUPPORTED_TYPE_IDS = new Set([
  'app-acte-naissance',
  'app-casier-judiciaire',
  'app-certificat-nationalite',
  'app-attestation-bac',
  'app-passeport-nouveau',
  'app-passeport-renouvellement',
  'app-passeport-consulaire',
  'app-creation-entreprise',
]);

const PASSPORT_TYPE_IDS = new Set([
  'app-passeport-nouveau',
  'app-passeport-renouvellement',
  'app-passeport-consulaire',
]);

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
  if (score >= 80) return 'bg-[#0E8A4E]';
  if (score >= 60) return 'bg-[#E05A00]';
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
  const [docBusy, setDocBusy] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [signatories, setSignatories] = useState<MinistrySignatoryItem[]>([]);
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [workflowNote, setWorkflowNote] = useState('');
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [signMinisterName, setSignMinisterName] = useState('');
  const [signMinisterTitle, setSignMinisterTitle] = useState('');
  const [signDataUrl, setSignDataUrl] = useState<string | null>(null);
  const [signCoName, setSignCoName] = useState('');
  const [signCoTitle, setSignCoTitle] = useState('');
  const [signCoDataUrl, setSignCoDataUrl] = useState<string | null>(null);
  const [signNote, setSignNote] = useState('');
  const [signSendEmail, setSignSendEmail] = useState(true);
  const [signForceSkip, setSignForceSkip] = useState(false);
  const [signBusy, setSignBusy] = useState(false);
  const [showBacPreview, setShowBacPreview] = useState(false);
  const [adminSubTab, setAdminSubTab] = useState<'dossiers' | 'rdv' | 'reclamations' | 'file'>('dossiers');
  const [agents, setAgents] = useState<MinistryAgentSummary[]>([]);
  const [assignBusy, setAssignBusy] = useState(false);
  const [appointments, setAppointments] = useState<CitizenAppointment[]>([]);
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [tickets, setTickets] = useState<QueueTicket[]>([]);
  const [complaintReply, setComplaintReply] = useState<Record<string, string>>({});

  const canProcess =
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, sigRes, agRes, apRes, coRes, tkRes] = await Promise.all([
        fetchApplications(ctx),
        fetchMinistrySignatories(ctx).catch(() => ({ signatories: [] })),
        fetchMinistryAgents(ctx).catch(() => ({ agents: [] })),
        fetchAppointments(ctx).catch(() => ({ appointments: [] })),
        fetchComplaints(ctx).catch(() => ({ complaints: [] })),
        fetchQueueTickets(ctx).catch(() => ({ tickets: [] })),
      ]);
      setItems(res.applications);
      setSignatories(sigRes.signatories || []);
      setAgents(agRes.agents || []);
      setAppointments(apRes.appointments || []);
      setComplaints(coRes.complaints || []);
      setTickets(tkRes.tickets || []);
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
    setRecipientEmail(app.applicant.email || '');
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

  const activeWorkflowStep = useMemo(() => {
    if (!selected?.workflowSteps || selected.workflowSteps.length === 0) return null;
    return (
      selected.workflowSteps.find((s) => s.status === 'en_cours') ||
      selected.workflowSteps.find((s) => s.status === 'en_attente') ||
      null
    );
  }, [selected]);

  const hasPriorPendingSteps = useMemo(() => {
    if (!selected?.workflowSteps || selected.workflowSteps.length === 0) return false;
    const sigIdx = selected.workflowSteps.findIndex((s) => s.requiresMinisterSignature);
    if (sigIdx <= 0) return false;
    return selected.workflowSteps
      .slice(0, sigIdx)
      .some((s) => s.status !== 'valide' && s.status !== 'signe');
  }, [selected]);

  const selectedMinistrySignatory = useMemo(() => {
    if (!selected) return null;
    return signatories.find((s) => s.id === selected.ministryId) || null;
  }, [selected, signatories]);

  const handleAdvanceStep = async (action: 'valide' | 'rejete' | 'renvoye') => {
    if (!selected || !activeWorkflowStep) return;
    if ((action === 'rejete' || action === 'renvoye') && workflowNote.trim().length < 5) {
      setFeedback({
        type: 'err',
        text: 'Veuillez saisir un motif explicite (au moins 5 caractères) pour cette décision.',
      });
      return;
    }
    setWorkflowBusy(true);
    setFeedback(null);
    try {
      const res = await advanceApplicationWorkflow(ctx, selected.id, {
        stepId: activeWorkflowStep.id,
        action,
        note: workflowNote.trim() || undefined,
      });
      syncUpdatedApplication(res.application);
      setWorkflowNote('');
      setFeedback({
        type: 'ok',
        text:
          action === 'valide'
            ? `Étape « ${activeWorkflowStep.label} » (${activeWorkflowStep.ministryAcronym}) validée.`
            : action === 'renvoye'
            ? `Complément demandé à l'étape « ${activeWorkflowStep.label} ».`
            : `Dossier rejeté à l'étape « ${activeWorkflowStep.label} ».`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de mettre à jour cette étape.',
      });
    } finally {
      setWorkflowBusy(false);
    }
  };

  const openSignModal = () => {
    if (!selected) return;
    const sigStep = selected.workflowSteps?.find((s) => s.requiresMinisterSignature);
    const sigMin =
      (sigStep && signatories.find((s) => s.id === sigStep.ministryId)) ||
      selectedMinistrySignatory;
    const isJudicial =
      selected.typeId === 'app-casier-judiciaire' || sigStep?.signatorySlot === 'director';
    if (isJudicial) {
      setSignMinisterName(
        (selected.ministerSignature?.signatorySlot === 'director'
          ? selected.ministerSignature.ministerName
          : '') ||
          sigMin?.directorName ||
          'Greffe en Chef — TGI Hors Classe de Niamey'
      );
      setSignMinisterTitle(
        (selected.ministerSignature?.signatorySlot === 'director'
          ? selected.ministerSignature.ministerTitle
          : '') ||
          sigMin?.directorTitle ||
          'Le Greffier en Chef'
      );
      setSignDataUrl(
        (selected.ministerSignature?.signatorySlot === 'director'
          ? selected.ministerSignature.signatureDataUrl
          : undefined) ||
          sigMin?.directorSignatureDataUrl ||
          null
      );
      setSignCoName(
        selected.ministerSignature?.coSignatoryName ||
          sigMin?.prosecutorName ||
          'Parquet du TGI Hors Classe de Niamey'
      );
      setSignCoTitle(
        selected.ministerSignature?.coSignatoryTitle ||
          sigMin?.prosecutorTitle ||
          'Le Procureur de la République'
      );
      setSignCoDataUrl(
        selected.ministerSignature?.coSignatorySignatureDataUrl ||
          sigMin?.prosecutorSignatureDataUrl ||
          null
      );
    } else {
      setSignMinisterName(
        selected.ministerSignature?.ministerName || sigMin?.ministerName || ''
      );
      setSignMinisterTitle(
        selected.ministerSignature?.ministerTitle ||
          sigMin?.ministerTitle ||
          `Le Ministre — ${selected.ministryName}`
      );
      setSignDataUrl(
        selected.ministerSignature?.signatureDataUrl ||
          sigMin?.ministerSignatureDataUrl ||
          null
      );
      setSignCoName('');
      setSignCoTitle('');
      setSignCoDataUrl(null);
    }
    setSignNote('');
    setSignForceSkip(false);
    setSignSendEmail(true);
    setSignModalOpen(true);
  };

  const handleConfirmMinisterSign = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const isJudicial =
      selected.typeId === 'app-casier-judiciaire' ||
      Boolean(
        selected.workflowSteps?.some(
          (s) => s.requiresMinisterSignature && s.signatorySlot === 'director'
        )
      );
    if (!signMinisterName.trim()) {
      setFeedback({
        type: 'err',
        text: isJudicial
          ? 'Le nom du Greffier en Chef est obligatoire.'
          : 'Le nom du Ministre signataire est obligatoire.',
      });
      return;
    }
    setSignBusy(true);
    setFeedback(null);
    try {
      const res = await signApplicationAsMinister(ctx, selected.id, {
        ministerName: signMinisterName.trim(),
        ministerTitle: signMinisterTitle.trim() || undefined,
        signatureDataUrl: signDataUrl || undefined,
        ...(isJudicial
          ? {
              coSignatoryName: signCoName.trim() || undefined,
              coSignatoryTitle: signCoTitle.trim() || undefined,
              coSignatorySignatureDataUrl: signCoDataUrl || undefined,
            }
          : {}),
        note: signNote.trim() || undefined,
        sendEmail: signSendEmail,
        forceSkipPrior: signForceSkip,
      });
      syncUpdatedApplication(res.application);
      setSignModalOpen(false);
      setFeedback({
        type: 'ok',
        text: isJudicial
          ? `Bulletin N°3 signé numériquement par ${signMinisterName.trim()} (visé au Parquet) et PDF généré.`
          : `Signature numérique de ${signMinisterName.trim()} apposée et acte officiel PDF généré.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la signature numérique.',
      });
    } finally {
      setSignBusy(false);
    }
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
        text: err instanceof Error ? err.message : 'Erreur lors de la validation de la pièce.',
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

  const handleGenerateIssuedPdf = async (sendEmail: boolean) => {
    if (!selected) return;
    setDocBusy(true);
    setFeedback(null);
    try {
      const res = await generateIssuedDocument(ctx, selected.id, {
        sendEmail,
        email: recipientEmail.trim() || selected.applicant.email,
      });
      syncUpdatedApplication(res.application);
      const iss = res.issuedDocument;
      if (sendEmail && iss.emailStatus === 'envoye') {
        setFeedback({
          type: 'ok',
          text: `Acte officiel PDF généré (${iss.verificationCode}) et envoyé par e-mail à ${iss.emailSentTo}.`,
        });
      } else if (sendEmail && iss.emailStatus === 'en_attente_smtp') {
        setFeedback({
          type: 'ok',
          text: `Acte officiel PDF généré (${iss.verificationCode}). SMTP non configuré : le PDF est téléchargeable et prêt pour envoi dès activation SMTP.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Acte officiel PDF généré (${iss.verificationCode})${iss.emailError ? ` · ${iss.emailError}` : ''}`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la génération du PDF officiel.',
      });
    } finally {
      setDocBusy(false);
    }
  };

  const handleSendIssuedEmail = async () => {
    if (!selected || !selected.issuedDocument) return;
    setDocBusy(true);
    setFeedback(null);
    try {
      const res = await resendIssuedDocumentEmail(
        ctx,
        selected.id,
        recipientEmail.trim() || selected.applicant.email
      );
      syncUpdatedApplication(res.application);
      const iss = res.issuedDocument;
      setFeedback({
        type: iss.emailStatus === 'envoye' ? 'ok' : 'err',
        text:
          iss.emailStatus === 'envoye'
            ? `Document officiel (${iss.verificationCode}) envoyé par e-mail à ${iss.emailSentTo}.`
            : iss.emailError || 'Impossible d’envoyer l’e-mail pour le moment.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de l’envoi e-mail.',
      });
    } finally {
      setDocBusy(false);
    }
  };

  const activeFile = activeDecl?.uploadedFile;
  const [activeFileBlobUrl, setActiveFileBlobUrl] = useState<string | null>(null);
  const [activeFilePreviewErr, setActiveFilePreviewErr] = useState<string | null>(null);

  useEffect(() => {
    if (!activeFile?.id) {
      setActiveFileBlobUrl(null);
      setActiveFilePreviewErr(null);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setActiveFilePreviewErr(null);
    fetchUploadBlobUrl(ctx, activeFile.id)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        createdUrl = res.blobUrl;
        setActiveFileBlobUrl(res.blobUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setActiveFileBlobUrl(null);
          setActiveFilePreviewErr(err instanceof Error ? err.message : 'Aperçu indisponible.');
        }
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [activeFile?.id, ctx]);

  const handleOpenIssuedPdf = async (download: boolean) => {
    if (!selected) return;
    setDocBusy(true);
    try {
      const { blobUrl, filename } = await fetchIssuedDocumentBlobUrl(ctx, selected.id, download);
      const a = document.createElement('a');
      a.href = blobUrl;
      if (download) {
        a.download = filename;
      } else {
        a.target = '_blank';
        a.rel = 'noreferrer';
      }
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’ouvrir le document PDF.',
      });
    } finally {
      setDocBusy(false);
    }
  };

  const activeAnalysis = activeFile?.analysis;
  const activeSortedAnomalies = useMemo(() => {
    if (!activeAnalysis?.anomalies) return [];
    return [...activeAnalysis.anomalies].sort(
      (a, b) => anomalyOrder(a.severity) - anomalyOrder(b.severity)
    );
  }, [activeAnalysis]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#EEF3F0]">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#E05A00]" />
            Instruction &amp; validation des pièces justificatives
          </h2>
          <p className="text-xs text-[#5C6F65] mt-0.5">
            Dossiers routés automatiquement vers le ministère compétent et ses partenaires en
            co-gestion (isolation ministérielle stricte côté serveur).
          </p>
        </div>
        <div className="flex flex-wrap gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm shrink-0">
          {(
            [
              { id: 'dossiers', label: `Dossiers (${filtered.length})` },
              { id: 'rdv', label: `RDV (${appointments.length})` },
              { id: 'reclamations', label: `Réclamations (${complaints.length})` },
              { id: 'file', label: `File d'attente (${tickets.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminSubTab(t.id)}
              className={`px-3 py-1.5 text-[11px] font-semibold rounded-sm cursor-pointer transition-colors ${
                adminSubTab === t.id
                  ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                  : 'text-[#3F5349] hover:text-[#052014]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {adminSubTab === 'rdv' && (
        <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
          {appointments.length === 0 ? (
            <div className="p-8 text-xs text-[#5C6F65]">Aucun rendez-vous dans votre ministère.</div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[740px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE4DF] text-[11px] font-semibold text-[#5C6F65]">
                  <th className="py-3 px-4">Réf.</th>
                  <th className="py-3 px-4">Citoyen</th>
                  <th className="py-3 px-4">Service &amp; Région</th>
                  <th className="py-3 px-4">Créneau</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0]">
                {appointments.map((ap) => (
                  <tr key={ap.id}>
                    <td className="py-3 px-4 font-mono text-[#C24A00]">{ap.referenceCode}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0B3D26]">{ap.citizenName}</p>
                      <p className="text-[11px] text-[#5C6F65]">{ap.citizenPhone}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#0B3D26]">{ap.serviceName}</p>
                      <p className="text-[11px] text-[#5C6F65]">{ap.region} · {ap.purpose}</p>
                    </td>
                    <td className="py-3 px-4 font-mono">{ap.date} · {ap.slot}</td>
                    <td className="py-3 px-4 font-semibold text-[#052014]">{ap.status}</td>
                    <td className="py-3 px-4 text-right">
                      {canProcess && (
                        <select
                          aria-label={`Statut RDV ${ap.referenceCode}`}
                          value={ap.status}
                          onChange={async (e) => {
                            try {
                              const nextStatus = e.target.value as AppointmentStatus;
                              const res = await updateAppointmentStatusApi(ctx, ap.id, nextStatus);
                              setAppointments((prev) =>
                                prev.map((x) => (x.id === ap.id ? res.appointment : x))
                              );
                            } catch (err) {
                              setFeedback({
                                type: 'err',
                                text: err instanceof Error ? err.message : 'Action refusée.',
                              });
                            }
                          }}
                          className="border border-[#C5D1C9] px-2 py-1 text-[11px] rounded-sm bg-white"
                        >
                          <option value="en_attente">En attente</option>
                          <option value="confirme">Confirmé</option>
                          <option value="honore">Honoré</option>
                          <option value="annule">Annulé</option>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {adminSubTab === 'reclamations' && (
        <div className="space-y-3">
          {complaints.length === 0 ? (
            <div className="bg-white border border-[#DCE4DF] p-8 text-xs text-[#5C6F65]">
              Aucune réclamation ouverte dans votre ministère.
            </div>
          ) : (
            complaints.map((c) => (
              <div key={c.id} className="bg-white border border-[#DCE4DF] p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] text-[#C24A00]">
                      {c.referenceCode} {c.applicationRef ? `· Dossier ${c.applicationRef}` : ''}
                    </p>
                    <p className="font-semibold text-[#0B3D26] text-sm">{c.subject}</p>
                    <p className="text-[#41544A] mt-0.5">{c.description}</p>
                    <p className="text-[11px] text-[#5C6F65] mt-1">
                      Par {c.citizenName} ({c.citizenEmail}) · {c.createdAt}
                    </p>
                  </div>
                  <span className="font-semibold text-[#052014]">{c.status}</span>
                </div>
                {c.adminResponse && (
                  <p className="bg-[#E6F4EC]/60 border border-[#0E8A4E]/20 px-3 py-2 text-[#0B3D26]">
                    <strong>Réponse envoyée :</strong> {c.adminResponse}
                  </p>
                )}
                {canProcess && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#EEF3F0]">
                    <input
                      type="text"
                      value={complaintReply[c.id] || ''}
                      onChange={(e) =>
                        setComplaintReply((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Saisir la réponse officielle au citoyen…"
                      className="flex-1 border border-[#C5D1C9] px-3 py-1.5 rounded-sm bg-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const text = (complaintReply[c.id] || '').trim();
                        if (!text) return;
                        try {
                          const res = await respondComplaintApi(
                            ctx,
                            c.id,
                            'repondue' as ComplaintStatus,
                            text
                          );
                          setComplaints((prev) =>
                            prev.map((x) => (x.id === c.id ? res.complaint : x))
                          );
                          setComplaintReply((prev) => ({ ...prev, [c.id]: '' }));
                          setFeedback({ type: 'ok', text: `Réponse enregistrée pour ${c.referenceCode}.` });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Erreur réponse.',
                          });
                        }
                      }}
                      className="px-4 py-1.5 bg-[#0E6F40] text-white font-semibold rounded-sm cursor-pointer"
                    >
                      Marquer traitée
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {adminSubTab === 'file' && (
        <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
          {tickets.length === 0 ? (
            <div className="p-8 text-xs text-[#5C6F65]">Aucun ticket de file d&apos;attente actif.</div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[640px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE4DF] text-[11px] font-semibold text-[#5C6F65]">
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Usager</th>
                  <th className="py-3 px-4">Service &amp; Région</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Appel guichet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0]">
                {tickets.map((tk) => (
                  <tr key={tk.id}>
                    <td className="py-3 px-4 font-mono font-bold text-[#052014]">{tk.ticketCode}</td>
                    <td className="py-3 px-4">{tk.citizenName}</td>
                    <td className="py-3 px-4">
                      {tk.serviceName} · <span className="text-[#5C6F65]">{tk.region}</span>
                    </td>
                    <td className="py-3 px-4 font-semibold">{tk.status}</td>
                    <td className="py-3 px-4 text-right">
                      {canProcess && (
                        <select
                          aria-label={`Statut ticket ${tk.ticketCode}`}
                          value={tk.status}
                          onChange={async (e) => {
                            try {
                              const res = await updateQueueTicketStatusApi(
                                ctx,
                                tk.id,
                                e.target.value as QueueTicketStatus
                              );
                              setTickets((prev) =>
                                prev.map((x) => (x.id === tk.id ? res.ticket : x))
                              );
                            } catch (err) {
                              setFeedback({
                                type: 'err',
                                text: err instanceof Error ? err.message : 'Action refusée.',
                              });
                            }
                          }}
                          className="border border-[#C5D1C9] px-2 py-1 text-[11px] rounded-sm bg-white"
                        >
                          <option value="en_attente">En attente</option>
                          <option value="appele">Appelé</option>
                          <option value="servi">Servi</option>
                          <option value="annule">Annulé</option>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {adminSubTab === 'dossiers' && (
        <>

      {/* Synthèse opérationnelle */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DCE4DF] p-3.5">
          <p className="text-[11px] font-medium text-[#5C6F65]">À instruire</p>
          <p className="font-serif-display text-2xl font-semibold text-[#0B3D26] mt-0.5 tabular-nums">
            {kpis.inInstruction}
          </p>
        </div>
        <div className="bg-white border border-[#DCE4DF] p-3.5">
          <p className="text-[11px] font-medium text-[#5C6F65]">Pièces en attente d&apos;agent</p>
          <p className="font-serif-display text-2xl font-semibold text-[#115235] mt-0.5 tabular-nums">
            {kpis.pendingPieces}
          </p>
        </div>
        <div className="bg-white border border-[#DCE4DF] p-3.5">
          <p className="text-[11px] font-medium text-[#5C6F65]">Dossiers pré-conformes</p>
          <p className="font-serif-display text-2xl font-semibold text-[#0E8A4E] mt-0.5 tabular-nums">
            {kpis.readyForReview}
          </p>
        </div>
        <div className="bg-white border border-[#DCE4DF] p-3.5">
          <p className="text-[11px] font-medium text-[#5C6F65]">Alertes IA à contrôler</p>
          <p className="font-serif-display text-2xl font-semibold text-[#991B1B] mt-0.5 tabular-nums">
            {kpis.alertDetected}
          </p>
        </div>
      </div>

      {feedback && !selected && (
        <div
          className={`px-4 py-2.5 text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#E6F4EC] border-[#0E8A4E]/25 text-[#0E8A4E]'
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
          <Search className="w-3.5 h-3.5 text-[#5C6F65] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher référence, nom, démarche…"
            className="w-full bg-white border border-[#C5D1C9] pl-9 pr-3 py-2 text-xs rounded-sm"
          />
        </div>
        <select
          aria-label="Filtrer par statut"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
          className="bg-white border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
        >
          <option value="all">Tous les statuts</option>
          {(Object.keys(APPLICATION_STATUS_META) as ApplicationStatus[]).map((st) => (
            <option key={st} value={st}>
              {APPLICATION_STATUS_META[st].short}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-xs text-[#5C6F65]">Chargement des demandes…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-xs text-[#5C6F65]">
            Aucune demande citoyenne dans votre périmètre ministériel actuel.
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[860px] text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Démarche</th>
                <th className="py-3 px-4">Demandeur</th>
                <th className="py-3 px-4">Pièces &amp; Pré-analyse</th>
                <th className="py-3 px-4">Quittance</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4 text-right">Revue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {filtered.map((app) => {
                const st = APPLICATION_STATUS_META[app.status];
                const counts = getDocCounts(app);
                return (
                  <tr key={app.id} className="hover:bg-[#FFFFFF]">
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0B3D26]">
                      {app.referenceCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0B3D26]">{app.typeTitle}</p>
                      <p className="text-[11px] text-[#5C6F65]">{app.ministryName}</p>
                      {app.competentService && (
                        <p className="text-[10px] font-medium text-[#C24A00]">
                          {app.competentService}
                        </p>
                      )}
                      {app.coManagingMinistryNames && app.coManagingMinistryNames.length > 0 && (
                        <p className="text-[10px] text-[#0E8A4E]">
                          Co-gestion : {app.coManagingMinistryNames.join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#0B3D26]">{app.applicant.fullName}</p>
                      <p className="text-[11px] text-[#5C6F65]">{app.applicant.phone}</p>
                    </td>
                    <td className="py-3 px-4">
                      {counts.uploadedCount === 0 ? (
                        <span className="text-[11px] text-[#7D8F85]">
                          Sans pièce téléversée
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {app.aiGlobalStatus === 'pret_pour_revue' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#E6F4EC] text-[#0E8A4E] rounded-sm">
                                <Sparkles className="w-2.5 h-2.5" />
                                Pré-conforme
                              </span>
                            ) : app.aiGlobalStatus === 'alerte_detectee' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#FEE2E2] text-[#991B1B] rounded-sm">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                Alerte
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-[#EEF3F0] text-[#41544A] rounded-sm">
                                En cours
                              </span>
                            )}
                            {typeof app.aiGlobalScore === 'number' && (
                              <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0B3D26]">
                                {app.aiGlobalScore}/100
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-[10px] text-[#5C6F65]">
                            {counts.validatedCount}/{counts.uploadedCount} validée(s) par le service
                            {counts.refusedCount > 0 ? ` · ${counts.refusedCount} refusée(s)` : ''}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                      {app.payment ? (
                        <span className="text-[#0E8A4E]">{app.payment.receiptNumber}</span>
                      ) : (
                        <span className="text-[#92400E]">En attente</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-sm ${st.surfaceClass} ${st.textClass}`}
                        >
                          {st.short}
                        </span>
                        {app.issuedDocument && (
                          <div className="flex items-center gap-1 text-[10px] font-mono text-[#0E8A4E]">
                            <FileText className="w-3 h-3" />
                            <span>{app.issuedDocument.verificationCode}</span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDossier(app)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0B3D26] text-white text-[11px] font-semibold rounded-sm hover:bg-[#115235] cursor-pointer"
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
        </>
      )}

      {/* Console de revue split-pane avec validation humaine obligatoire */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/70 backdrop-blur-[2px] p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Examen du dossier ${selected.referenceCode}`}
        >
          <div className="bg-white border border-[#DCE4DF] w-full max-w-6xl rounded-sm shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
            {/* En-tête modal */}
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#DCE4DF] bg-[#FFFFFF] shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <span className="font-mono text-xs font-semibold text-[#C24A00]">
                    {selected.referenceCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-sm ${APPLICATION_STATUS_META[selected.status].surfaceClass} ${APPLICATION_STATUS_META[selected.status].textClass}`}
                  >
                    {APPLICATION_STATUS_META[selected.status].short}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#0B3D26] text-white rounded-sm">
                    <UserCheck className="w-3 h-3 text-[#E05A00]" />
                    Validation de service requise
                  </span>
                </div>
                <h3 className="font-serif-display text-xl sm:text-2xl font-semibold text-[#0B3D26] truncate">
                  {selected.typeTitle}
                </h3>
                <p className="text-xs text-[#5C6F65]">
                  {selected.applicant.fullName} · {selected.ministryName}
                  {selected.region ? ` · ${selected.region}` : ''}
                  {selectedDocCounts && selectedDocCounts.uploadedCount > 0 && (
                    <span className="ml-2 font-mono tabular-nums text-[#0B3D26]">
                      ({selectedDocCounts.validatedCount}/{selectedDocCounts.uploadedCount} pièce(s)
                      validée(s))
                    </span>
                  )}
                </p>
                {canProcess && agents.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-[#5C6F65] font-medium">Agent affecté :</span>
                    <select
                      aria-label="Affecter à un agent instructeur"
                      disabled={assignBusy}
                      value={selected.assignedToUserId || ''}
                      onChange={async (e) => {
                        const targetId = e.target.value;
                        if (!targetId) return;
                        setAssignBusy(true);
                        try {
                          const res = await assignApplicationToAgent(ctx, selected.id, targetId);
                          syncUpdatedApplication(res.application);
                          setFeedback({
                            type: 'ok',
                            text: `Dossier affecté à ${res.application.assignedToName || 'l’agent sélectionné'}.`,
                          });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Affectation refusée.',
                          });
                        } finally {
                          setAssignBusy(false);
                        }
                      }}
                      className="bg-white border border-[#C5D1C9] px-2.5 py-1 text-[11px] rounded-sm"
                    >
                      <option value="">
                        {selected.assignedToName ? selected.assignedToName : '— Non affecté —'}
                      </option>
                      {agents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.fullName} ({ag.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-[#5C6F65] hover:text-[#0B3D26] hover:bg-[#EEF3F0] rounded-sm cursor-pointer shrink-0"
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
                    ? 'bg-[#E6F4EC] border-[#0E8A4E]/20 text-[#0E8A4E]'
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
            <div className="px-5 py-2.5 border-b border-[#EEF3F0] bg-[#F7FAF8] flex items-center gap-2 overflow-x-auto shrink-0">
              <span className="text-[11px] font-semibold text-[#5C6F65] whitespace-nowrap mr-1">
                Pièces du dossier :
              </span>
              {selected.documentDeclarations.map((decl) => {
                const isSelected = activeDecl?.docId === decl.docId;
                const uf = decl.uploadedFile;
                let dotColor = 'bg-[#C5D1C9]';
                if (uf?.humanValidationStatus === 'valide_humain') dotColor = 'bg-[#0E8A4E]';
                else if (uf?.humanValidationStatus === 'refuse_humain') dotColor = 'bg-[#991B1B]';
                else if (uf?.analysis?.recommendedVerdict === 'rejet_suggere')
                  dotColor = 'bg-[#DC2626]';
                else if (uf?.analysis?.recommendedVerdict === 'a_verifier')
                  dotColor = 'bg-[#E05A00]';
                else if (uf) dotColor = 'bg-[#115235]';

                return (
                  <button
                    key={decl.docId}
                    type="button"
                    onClick={() => selectDocTab(decl)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-medium border rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B3D26] text-white border-[#0B3D26]'
                        : 'bg-white text-[#24362D] border-[#DCE4DF] hover:border-[#E05A00]'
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
              <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[#DCE4DF] bg-[#0B3D26]/[0.03] flex flex-col min-h-[340px]">
                <div className="px-4 py-2.5 border-b border-[#DCE4DF] bg-white flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0B3D26] truncate">
                      {activeDecl?.label || 'Sélectionnez une pièce'}
                    </p>
                    {activeFile && (
                      <p className="font-mono text-[10px] text-[#5C6F65] truncate">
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
                          className="p-1.5 border border-[#C5D1C9] bg-white text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm cursor-pointer"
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
                      {activeFileBlobUrl && (
                        <a
                          href={activeFileBlobUrl}
                          download={activeFile.originalName}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#C5D1C9] bg-white text-[11px] font-medium text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm"
                        >
                          <Download className="w-3 h-3" />
                          Télécharger
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex-1 p-4 flex items-center justify-center overflow-auto min-h-[300px]">
                  {activeFile ? (
                    activeFilePreviewErr ? (
                      <div className="max-w-sm text-center space-y-2 py-10 text-xs text-[#991B1B]">
                        <AlertCircle className="w-6 h-6 mx-auto" />
                        <p>{activeFilePreviewErr}</p>
                      </div>
                    ) : !activeFileBlobUrl ? (
                      <p className="text-xs text-[#5C6F65] py-10">Chargement sécurisé du justificatif…</p>
                    ) : activeFile.mimeType === 'application/pdf' ? (
                      <iframe
                        src={activeFileBlobUrl}
                        title={activeFile.originalName}
                        className="w-full h-[460px] bg-white border border-[#DCE4DF] rounded-sm"
                      />
                    ) : (
                      <img
                        src={activeFileBlobUrl}
                        alt={activeFile.originalName}
                        className={`object-contain border border-[#DCE4DF] bg-white shadow-sm rounded-sm transition-transform duration-200 ${
                          zoomed
                            ? 'max-w-none w-[160%] cursor-zoom-out'
                            : 'max-h-[460px] w-auto max-w-full cursor-zoom-in'
                        }`}
                        onClick={() => setZoomed((z) => !z)}
                      />
                    )
                  ) : (
                    <div className="max-w-sm text-center space-y-2 py-12">
                      <div className="w-12 h-12 mx-auto rounded-sm bg-[#EEF3F0] flex items-center justify-center text-[#5C6F65]">
                        <FileText className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-semibold text-[#0B3D26]">
                        Aucun fichier téléversé sur cette pièce
                      </p>
                      <p className="text-[11px] text-[#5C6F65] leading-relaxed">
                        {activeDecl?.provided
                          ? `Pièce déclarée sous référence (${activeDecl.referenceNumber || 'non renseignée'}). Aucune numérisation n’est jointe à cette entrée.`
                          : 'Le demandeur n’a pas encore fourni de justificatif numérisé pour ce document.'}
                      </p>
                    </div>
                  )}
                </div>

                {activeFile && (
                  <div className="px-4 py-2 border-t border-[#DCE4DF] bg-white flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5C6F65]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#0E8A4E]" />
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
                  <div className="border border-[#DCE4DF] bg-[#FFFFFF] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#E05A00]" />
                          Rapport de pré-analyse automatique
                        </p>
                        <p className="text-[10px] text-[#5C6F65]">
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
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#C5D1C9] bg-white text-[10px] font-semibold text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm disabled:opacity-50 cursor-pointer"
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
                            'L’analyse automatique n’a pas pu aboutir sur ce fichier. Vous pouvez l’examiner directement et enregistrer la décision du service.'}
                        </span>
                      </div>
                    ) : activeAnalysis ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3 text-[11px]">
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-[#5C6F65]">Lisibilité</span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B3D26]">
                                {activeAnalysis.legibilityScore}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#DCE4DF] rounded-full overflow-hidden">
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
                              <span className="text-[#5C6F65]">Complétude</span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B3D26]">
                                {activeAnalysis.completenessScore}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#DCE4DF] rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${getScoreBarClass(
                                  activeAnalysis.completenessScore
                                )}`}
                                style={{ width: `${Math.min(100, Math.max(0, activeAnalysis.completenessScore))}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] bg-white border border-[#EEF3F0] px-3 py-2 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#5C6F65]">Type détecté :</span>
                            <span className="font-medium text-[#0B3D26] flex items-center gap-1">
                              {activeAnalysis.detectedDocumentType}
                              {activeAnalysis.matchesExpectedType ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#0E8A4E]" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-[#991B1B]" />
                              )}
                            </span>
                          </div>
                          <p className="text-[#24362D] leading-relaxed">{activeAnalysis.summary}</p>
                        </div>

                        {activeAnalysis.extractedFields.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-[#0B3D26]">
                              Champs extraits &amp; concordance demandeur
                            </p>
                            <div className="bg-white border border-[#EEF3F0] divide-y divide-[#EEF3F0]">
                              {activeAnalysis.extractedFields.map((f, idx) => (
                                <div
                                  key={`${f.label}-${idx}`}
                                  className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px]"
                                >
                                  <span className="text-[#5C6F65] shrink-0">{f.label}</span>
                                  <span className="flex items-center gap-1.5 font-medium text-[#0B3D26] text-right min-w-0">
                                    <span className="truncate">{f.value || '—'}</span>
                                    {f.matchesApplicant === 'oui' && (
                                      <CheckCircle2
                                        className="w-3.5 h-3.5 text-[#0E8A4E] shrink-0"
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
                                        className="w-3.5 h-3.5 text-[#7D8F85] shrink-0"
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
                            <p className="text-[11px] font-semibold text-[#0B3D26]">
                              Points de vigilance détectés ({activeSortedAnomalies.length})
                            </p>
                            <ul className="space-y-1">
                              {activeSortedAnomalies.map((an, idx) => {
                                const cls =
                                  an.severity === 'critique'
                                    ? 'bg-[#FEE2E2]/70 border-[#DC2626]/25 text-[#991B1B]'
                                    : an.severity === 'attention'
                                    ? 'bg-[#FEF3C7]/70 border-[#E05A00]/30 text-[#92400E]'
                                    : 'bg-[#E6F4EC]/60 border-[#115235]/15 text-[#115235]';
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
                      <p className="text-xs text-[#5C6F65]">Analyse en cours…</p>
                    )}
                  </div>
                )}

                {/* Validation humaine obligatoire de la pièce */}
                <div className="border-2 border-[#0B3D26]/15 bg-[#F7FAF8] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#115235]" />
                      Validation de service de cette pièce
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
                        <p className="text-[11px] text-[#41544A]">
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
                            className="w-full border border-[#C5D1C9] bg-white px-3 py-2 text-xs rounded-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={validatingDocId === activeDecl?.docId}
                              onClick={() => void handleValidateDocument('valide_humain')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm hover:bg-[#0A6F3E] disabled:opacity-50 cursor-pointer"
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
                                className="px-3 py-2 border border-[#C5D1C9] bg-white text-[#41544A] text-xs font-medium rounded-sm hover:text-[#0B3D26] disabled:opacity-50 cursor-pointer"
                              >
                                Remettre en attente
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#5C6F65]">
                          Basculez sur « Validateur », « Admin ministériel » ou « Superadministrateur »
                          pour valider ou refuser cette pièce.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-[#5C6F65]">
                      Aucun fichier numérisé à examiner pour cette pièce.
                    </p>
                  )}
                </div>

                {/* Contexte demandeur, paiement et critères */}
                <div className="border border-[#DCE4DF]">
                  <button
                    type="button"
                    onClick={() => setShowDossierContext((v) => !v)}
                    className="w-full px-4 py-2.5 bg-[#FFFFFF] text-left flex items-center justify-between text-xs font-semibold text-[#0B3D26] hover:bg-[#F7FAF8] cursor-pointer"
                  >
                    <span>Identité, quittance &amp; critères déclarés</span>
                    <span className="text-[11px] text-[#5C6F65] font-normal">
                      {showDossierContext ? 'Masquer' : 'Afficher'}
                    </span>
                  </button>
                  {showDossierContext && (
                    <div className="p-4 space-y-3 text-xs border-t border-[#EEF3F0]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#5C6F65]">
                            Identité déclarée
                          </p>
                          <p className="font-semibold text-[#0B3D26]">
                            {selected.applicant.fullName} ({selected.applicant.nationality})
                          </p>
                          <p className="text-[#41544A]">
                            Né(e) le {selected.applicant.birthDate} à {selected.applicant.birthPlace}
                          </p>
                          <p className="font-mono text-[#41544A]">{selected.applicant.idNumber}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#5C6F65]">
                            Quittance électronique
                          </p>
                          {selected.payment ? (
                            <>
                              <p className="font-mono font-semibold text-[#0E8A4E]">
                                {selected.payment.receiptNumber}
                              </p>
                              <p className="text-[#41544A]">
                                {selected.payment.amountXof.toLocaleString('fr-FR')} FCFA ·{' '}
                                {PAYMENT_METHOD_META[selected.payment.method].label}
                              </p>
                            </>
                          ) : (
                            <p className="text-[#92400E] font-medium">Paiement non enregistré</p>
                          )}
                        </div>
                      </div>
                      <div className="border border-[#EEF3F0] divide-y divide-[#EEF3F0]">
                        {Object.entries(selected.criteriaAnswers).map(([k, v]) => (
                          <div key={k} className="px-3 py-1.5 flex justify-between gap-4">
                            <span className="font-mono text-[#5C6F65]">{k}</span>
                            <span className="text-[#0B3D26] text-right font-medium">
                              {typeof v === 'boolean' ? (v ? 'Confirmé' : 'Non') : String(v || '—')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Circuit multi-étapes avant délivrance & signature numérique */}
                {selected.workflowSteps && selected.workflowSteps.length > 0 && (
                  <div className="space-y-3">
                    <IssuanceWorkflowStepper
                      steps={selected.workflowSteps}
                      ministerSignature={selected.ministerSignature}
                    />
                    {canProcess &&
                      selected.status !== 'rejetee' &&
                      activeWorkflowStep &&
                      activeWorkflowStep.status !== 'valide' &&
                      activeWorkflowStep.status !== 'signe' && (
                        <div className="bg-[#F8FAF9] border border-[#DCE2DE] p-4 rounded-sm space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B84600]">
                                Action requise — Étape {activeWorkflowStep.order} /{' '}
                                {selected.workflowSteps.length}
                              </p>
                              <p className="text-xs font-semibold text-[#052014] mt-0.5">
                                {activeWorkflowStep.label} ({activeWorkflowStep.ministryAcronym}) ·{' '}
                                {activeWorkflowStep.serviceName}
                              </p>
                            </div>
                          </div>

                          {activeWorkflowStep.requiresMinisterSignature ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <p className="text-xs text-[#3F5349] max-w-xl">
                                {activeWorkflowStep.signatorySlot === 'director' ||
                                selected.typeId === 'app-casier-judiciaire'
                                  ? 'Cette étape finale appose la signature numérique du Greffier en Chef et le visa « VU AU PARQUET » du Procureur de la République sur le Bulletin N°3.'
                                  : "Cette étape finale appose la signature numérique officielle du Ministre concerné sur l'acte PDF certifié et verrouille son empreinte SHA-256."}
                              </p>
                              <button
                                type="button"
                                onClick={openSignModal}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-[#052014] text-[#E5D7BC] text-xs font-semibold rounded-sm hover:bg-[#0E6F40] hover:text-white transition-colors cursor-pointer"
                              >
                                <FileSignature className="w-4 h-4" />
                                {activeWorkflowStep.signatorySlot === 'director' ||
                                selected.typeId === 'app-casier-judiciaire'
                                  ? 'Signer numériquement (Greffier en Chef)'
                                  : 'Signer numériquement (Ministre)'}
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <input
                                type="text"
                                value={workflowNote}
                                onChange={(e) => setWorkflowNote(e.target.value)}
                                placeholder={`Observation d'instruction pour « ${activeWorkflowStep.ministryAcronym} » (obligatoire pour complément / rejet)…`}
                                className="w-full bg-white border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={workflowBusy}
                                  onClick={() => void handleAdvanceStep('valide')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0E6F40] text-white text-xs font-semibold rounded-sm hover:bg-[#095330] disabled:opacity-50 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Valider l&apos;étape ({activeWorkflowStep.ministryAcronym})
                                </button>
                                <button
                                  type="button"
                                  disabled={workflowBusy}
                                  onClick={() => void handleAdvanceStep('renvoye')}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D97706]/50 bg-white text-[#92400E] text-xs font-semibold rounded-sm hover:bg-[#FEF3C7]/40 disabled:opacity-50 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Demander complément
                                </button>
                                <button
                                  type="button"
                                  disabled={workflowBusy}
                                  onClick={() => void handleAdvanceStep('rejete')}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#991B1B]/40 bg-white text-[#991B1B] text-xs font-semibold rounded-sm hover:bg-[#FEE2E2]/40 disabled:opacity-50 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Rejeter
                                </button>
                                {ctx.role === 'superadmin' && (
                                  <button
                                    type="button"
                                    onClick={openSignModal}
                                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#052014]/30 bg-white text-[#052014] text-xs font-semibold rounded-sm hover:bg-[#F3F6F4] cursor-pointer"
                                  >
                                    <FileSignature className="w-3.5 h-3.5" />
                                    Signature ministérielle
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {/* Acte officiel PDF & Envoi e-mail */}
                {PDF_SUPPORTED_TYPE_IDS.has(selected.typeId) && (
                  <div className="border border-[#0E8A4E]/30 bg-[#E6F4EC]/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-[#0E8A4E]" />
                          {PASSPORT_TYPE_IDS.has(selected.typeId)
                            ? 'Avis de disponibilité du passeport (PDF) & notification e-mail'
                            : selected.typeId === 'app-creation-entreprise'
                            ? "Pack officiel création d'entreprise (RCCM, NIF, Certificat PDF) & e-mail"
                            : selected.typeId === 'app-attestation-bac'
                            ? "Diplôme de Bachelier de l'Enseignement du Second Degré (PDF Paysage)"
                            : 'Acte officiel généré (PDF) & envoi par e-mail'}
                        </p>
                        <p className="text-[10px] text-[#5C6F65]">
                          {PASSPORT_TYPE_IDS.has(selected.typeId)
                            ? "Notifie automatiquement le citoyen par e-mail avec sa convocation de retrait dès que le passeport est disponible."
                            : selected.typeId === 'app-creation-entreprise'
                            ? "Génère un PDF de 3 pages (Attestation RCCM, Attestation fiscale NIF, Certificat & statuts synthétiques) envoyé par e-mail à la validation."
                            : selected.typeId === 'app-attestation-bac'
                            ? "Diplôme officiel OBEECS au format paysage A4 avec signatures du DG de l'OBEECS et du Ministre de l'ES/R/IT."
                            : "Généré automatiquement à l'approbation ou sur demande du service habilité."}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {selected.typeId === 'app-attestation-bac' && (
                          <button
                            type="button"
                            onClick={() => setShowBacPreview(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#8B7132]/50 bg-[#FEFCF5] text-[#5B491F] text-[10px] font-semibold rounded-sm hover:bg-[#F7F1DF] cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Aperçu du Diplôme BAC officiel
                          </button>
                        )}
                        {selected.issuedDocument && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm ${
                              selected.issuedDocument.emailStatus === 'envoye'
                                ? 'bg-[#E6F4EC] text-[#0E8A4E]'
                                : selected.issuedDocument.emailStatus === 'echec'
                                ? 'bg-[#FEE2E2] text-[#991B1B]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {selected.issuedDocument.emailStatus === 'envoye'
                              ? 'E-mail envoyé'
                              : selected.issuedDocument.emailStatus === 'echec'
                              ? 'Échec e-mail'
                              : 'En attente SMTP'}
                          </span>
                        )}
                      </div>
                    </div>

                    {selected.issuedDocument && (
                      <div className="bg-white border border-[#DCE4DF] p-3 text-[11px] space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#0B3D26]">
                            {selected.issuedDocument.title}
                          </span>
                          <span className="font-mono text-[#C24A00] font-semibold">
                            {selected.issuedDocument.verificationCode}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-[#5C6F65]">
                          N° {selected.issuedDocument.documentNumber} · Émis le{' '}
                          {selected.issuedDocument.issuedAt} · SHA-256{' '}
                          {selected.issuedDocument.sha256.slice(0, 14)}…
                        </p>
                        {(selected.issuedDocument.template === 'casier_judiciaire' ||
                          selected.issuedDocument.directorName ||
                          selected.issuedDocument.ministerName ||
                          selected.ministerSignature?.ministerName) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#EEF3F0]">
                            {selected.issuedDocument.template === 'casier_judiciaire' ? (
                              <div className="text-[11px] text-[#052014] space-y-0.5">
                                <p>
                                  <span className="text-[#5C6F65]">Greffier en Chef :</span>{' '}
                                  <strong>
                                    {selected.issuedDocument.directorName ||
                                      selected.ministerSignature?.ministerName ||
                                      'Greffe en Chef — TGI'}
                                  </strong>
                                </p>
                                <p>
                                  <span className="text-[#5C6F65]">Parquet :</span>{' '}
                                  <strong>
                                    {selected.issuedDocument.prosecutorName ||
                                      selected.ministerSignature?.coSignatoryName ||
                                      'Le Procureur de la République'}
                                  </strong>
                                </p>
                              </div>
                            ) : (
                              <p className="text-[11px] text-[#052014]">
                                <span className="text-[#5C6F65]">Ministre signataire :</span>{' '}
                                <strong>
                                  {selected.issuedDocument.ministerName ||
                                    selected.ministerSignature?.ministerName}
                                </strong>
                                {(selected.issuedDocument.ministerTitle ||
                                  selected.ministerSignature?.ministerTitle) && (
                                  <span className="text-[#5C6F65]">
                                    {' '}
                                    —{' '}
                                    {selected.issuedDocument.ministerTitle ||
                                      selected.ministerSignature?.ministerTitle}
                                  </span>
                                )}
                              </p>
                            )}
                            {selected.ministerSignature?.signatureDataUrl && (
                              <img
                                src={selected.ministerSignature.signatureDataUrl}
                                alt="Signature officielle"
                                className="h-7 max-w-[110px] object-contain border border-[#E5D7BC] bg-[#FEFCF5] px-1.5 py-0.5 rounded-sm"
                              />
                            )}
                          </div>
                        )}
                        {selected.issuedDocument.emailError && (
                          <p className="text-[10px] text-[#92400E]">
                            {selected.issuedDocument.emailError}
                          </p>
                        )}
                      </div>
                    )}

                    {canProcess && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-[#5C6F65] shrink-0" />
                          <input
                            type="email"
                            value={recipientEmail}
                            onChange={(e) => setRecipientEmail(e.target.value)}
                            placeholder="E-mail du citoyen destinataire"
                            className="flex-1 bg-white border border-[#C5D1C9] px-2.5 py-1.5 text-xs rounded-sm"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={docBusy}
                            onClick={() => void handleGenerateIssuedPdf(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B3D26] text-white text-[11px] font-semibold rounded-sm hover:bg-[#115235] disabled:opacity-50 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {selected.issuedDocument
                              ? 'Régénérer le PDF & envoyer'
                              : 'Générer le PDF officiel'}
                          </button>
                          {selected.issuedDocument && (
                            <>
                              <button
                                type="button"
                                disabled={docBusy}
                                onClick={() => void handleSendIssuedEmail()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E05A00] text-white text-[11px] font-semibold rounded-sm hover:bg-[#C24A00] disabled:opacity-50 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Envoyer par e-mail
                              </button>
                              <button
                                type="button"
                                disabled={docBusy}
                                onClick={() => void handleOpenIssuedPdf(false)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C5D1C9] bg-white text-[#0B3D26] text-[11px] font-semibold rounded-sm hover:bg-[#F7FAF8] cursor-pointer disabled:opacity-50"
                              >
                                Aperçu PDF
                              </button>
                              <button
                                type="button"
                                disabled={docBusy}
                                onClick={() => void handleOpenIssuedPdf(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C5D1C9] bg-white text-[#0B3D26] text-[11px] font-semibold rounded-sm hover:bg-[#F7FAF8] cursor-pointer disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Télécharger
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Barre de décision finale du dossier */}
            <div className="border-t border-[#DCE4DF] bg-[#FFFFFF] px-5 py-3.5 shrink-0 space-y-2.5">
              {selectedDocCounts &&
                selectedDocCounts.uploadedCount > 0 &&
                (selectedDocCounts.refusedCount > 0 || selectedDocCounts.pendingHumanCount > 0) && (
                  <div className="flex items-center gap-2 text-[11px] text-[#92400E] bg-[#FEF3C7]/70 border border-[#E05A00]/30 px-3 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedDocCounts.refusedCount > 0
                        ? `${selectedDocCounts.refusedCount} pièce(s) refusée(s) : l’approbation finale est bloquée tant que le citoyen n’a pas remplacé la pièce.`
                        : `${selectedDocCounts.pendingHumanCount} pièce(s) téléversée(s) attendent encore la décision du service instructeur.`}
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
                    className="flex-1 bg-white border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                  />
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {(selected.status === 'soumise' ||
                      selected.status === 'payee_demo' ||
                      selected.status === 'complement_requis') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('en_instruction')}
                        className="px-3.5 py-2 bg-[#115235] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Passer en instruction
                      </button>
                    )}
                    {(selected.status === 'soumise' ||
                      selected.status === 'en_instruction') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('en_attente_verification')}
                        className="px-3 py-2 border border-[#0B3D26]/30 bg-white text-[#0B3D26] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Attente vérification
                      </button>
                    )}
                    {(selected.status === 'en_instruction' ||
                      selected.status === 'en_attente_verification') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('en_attente_validation')}
                        className="px-3 py-2 border border-[#0E6F40]/40 bg-white text-[#0E6F40] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Attente validation
                      </button>
                    )}
                    {(selected.status === 'soumise' ||
                      selected.status === 'payee_demo' ||
                      selected.status === 'en_instruction' ||
                      selected.status === 'en_attente_verification') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('complement_requis')}
                        className="px-3.5 py-2 bg-[#92400E] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Demander un complément
                      </button>
                    )}
                    {(selected.status === 'en_instruction' ||
                      selected.status === 'en_attente_validation') && (
                      <button
                        type="button"
                        disabled={busy || Boolean(selectedDocCounts && selectedDocCounts.refusedCount > 0)}
                        onClick={() => void runTransition('approuvee')}
                        className="px-3.5 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Approuver le dossier
                      </button>
                    )}
                    {(selected.status === 'en_instruction' ||
                      selected.status === 'en_attente_validation' ||
                      selected.status === 'approuvee') && (
                      <button
                        type="button"
                        disabled={busy || Boolean(selectedDocCounts && selectedDocCounts.refusedCount > 0)}
                        onClick={() => void runTransition('prete_au_retrait')}
                        className="px-3.5 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Document disponible
                      </button>
                    )}
                    {(selected.status === 'prete_au_retrait' || selected.status === 'approuvee') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition('cloturee')}
                        className="px-3 py-2 border border-[#41544A]/40 bg-white text-[#41544A] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                      >
                        Clôturer
                      </button>
                    )}
                    {selected.status !== 'prete_au_retrait' &&
                      selected.status !== 'cloturee' &&
                      selected.status !== 'rejetee' && (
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
                <p className="text-xs text-[#5C6F65]">
                  Mode consultation seule. Basculez sur « Validateur », « Admin ministériel » ou
                  « Superadministrateur » pour statuer sur ce dossier.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Signature numérique du Ministre */}
      {signModalOpen && selected && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#052014]/75 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !signBusy) setSignModalOpen(false);
          }}
        >
          <form
            onSubmit={handleConfirmMinisterSign}
            className="bg-white border border-[#DCE2DE] w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-sm shadow-2xl animate-gov-in"
          >
            <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EEF3F0]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B84600] flex items-center gap-1.5">
                    <FileSignature className="w-3.5 h-3.5" />
                    {selected.typeId === 'app-casier-judiciaire'
                      ? 'Acte judiciaire — Bulletin N°3'
                      : 'Acte régalien de délivrance'}
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#052014] mt-0.5">
                    {selected.typeId === 'app-casier-judiciaire'
                      ? 'Signature numérique — Greffier en Chef & Parquet'
                      : 'Signature numérique du Ministre'}
                  </h3>
                  <p className="text-xs text-[#5C6F65] mt-0.5">
                    Dossier {selected.referenceCode} — {selected.applicant.fullName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSignModalOpen(false)}
                  className="p-1.5 text-[#5C6F65] hover:text-[#052014] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {hasPriorPendingSteps && (
                <div className="bg-[#FEF3C7]/70 border border-[#D97706]/40 p-3 text-xs text-[#92400E] space-y-2">
                  <p className="font-semibold">
                    Des étapes préalables du circuit interministériel ne sont pas encore validées.
                  </p>
                  {ctx.role === 'superadmin' && (
                    <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={signForceSkip}
                        onChange={(e) => setSignForceSkip(e.target.checked)}
                      />
                      <span>
                        Autoriser exceptionnellement la signature avant la clôture des étapes
                        précédentes (journalisé dans l&apos;audit Superadmin).
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#052014] mb-1">
                    {selected.typeId === 'app-casier-judiciaire'
                      ? 'Nom du Greffier en Chef *'
                      : 'Nom complet du Ministre *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={signMinisterName}
                    onChange={(e) => setSignMinisterName(e.target.value)}
                    placeholder={
                      selected.typeId === 'app-casier-judiciaire'
                        ? 'Ex. Greffe en Chef — TGI Hors Classe de Niamey'
                        : 'Ex. Pr MAMADOU Saïdou'
                    }
                    className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#052014] mb-1">
                    Fonction officielle
                  </label>
                  <input
                    type="text"
                    value={signMinisterTitle}
                    onChange={(e) => setSignMinisterTitle(e.target.value)}
                    placeholder={
                      selected.typeId === 'app-casier-judiciaire'
                        ? 'Le Greffier en Chef'
                        : "Ex. Le Ministre de l'ES/R/IT"
                    }
                    className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                  />
                </div>
              </div>

              <SignaturePad
                label={
                  selected.typeId === 'app-casier-judiciaire'
                    ? 'Signature numérique du Greffier en Chef (tampon rouge TGI / JUSTICE)'
                    : 'Signature numérique du Ministre (pré-chargée depuis la console Superadmin ou modifiable ici)'
                }
                value={signDataUrl || undefined}
                onChange={(val) => setSignDataUrl(val)}
                inkColor={selected.typeId === 'app-casier-judiciaire' ? '#8B1A1A' : undefined}
              />

              {selected.typeId === 'app-casier-judiciaire' && (
                <div className="pt-3 border-t border-[#EEF3F0] space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0F2D75]">
                    Visa « VU AU PARQUET » — Procureur de la République
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#052014] mb-1">
                        Nom du Procureur de la République
                      </label>
                      <input
                        type="text"
                        value={signCoName}
                        onChange={(e) => setSignCoName(e.target.value)}
                        placeholder="Ex. Parquet du TGI Hors Classe de Niamey"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#052014] mb-1">
                        Fonction officielle
                      </label>
                      <input
                        type="text"
                        value={signCoTitle}
                        onChange={(e) => setSignCoTitle(e.target.value)}
                        placeholder="Le Procureur de la République"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                      />
                    </div>
                  </div>
                  <SignaturePad
                    label="Signature numérique du Procureur de la République (tampon bleu TGI / PARQUET)"
                    value={signCoDataUrl || undefined}
                    onChange={(val) => setSignCoDataUrl(val)}
                    inkColor="#0F2D75"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#052014] mb-1">
                  {selected.typeId === 'app-casier-judiciaire'
                    ? 'Mention / Observation du Greffe (optionnel)'
                    : 'Mention / Visa ministériel (optionnel)'}
                </label>
                <input
                  type="text"
                  value={signNote}
                  onChange={(e) => setSignNote(e.target.value)}
                  placeholder="Ex. Bon pour délivrance après vérification des pièces originales"
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#3F5349] cursor-pointer">
                <input
                  type="checkbox"
                  checked={signSendEmail}
                  onChange={(e) => setSignSendEmail(e.target.checked)}
                />
                <span>
                  Régénérer immédiatement l&apos;acte officiel PDF signé et notifier le citoyen par
                  e-mail
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EEF3F0]">
                <button
                  type="button"
                  disabled={signBusy}
                  onClick={() => setSignModalOpen(false)}
                  className="px-4 py-2 border border-[#C5D1C9] text-xs font-semibold text-[#3F5349] rounded-sm cursor-pointer hover:bg-[#F7FAF8]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={signBusy || (hasPriorPendingSteps && !signForceSkip)}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-[#052014] text-[#E5D7BC] text-xs font-semibold rounded-sm hover:bg-[#0E6F40] hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <FileSignature className="w-4 h-4" />
                  {signBusy ? 'Signature et scellement…' : 'Apposer la signature et délivrer'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Aperçu Diplôme BAC Officiel (Format Paysage A4) */}
      {showBacPreview && selected && selected.typeId === 'app-attestation-bac' && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#052014]/80 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowBacPreview(false);
          }}
        >
          <div className="bg-[#F4F6F4] border border-[#DCE2DE] w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-sm shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
                  République du Niger · MESRIT / OBEECS
                </p>
                <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                  Aperçu du Diplôme de Bachelier (A4 Paysage)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBacPreview(false)}
                className="p-2 bg-white border border-[#C5D1C9] rounded-sm text-[#3F5349] hover:text-[#052014] cursor-pointer"
                aria-label="Fermer l'aperçu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <BacDiplomaPreview
              numero={String(selected.criteriaAnswers?.attestationNumber || selected.referenceCode.slice(-5))}
              serie={String(selected.criteriaAnswers?.serie || 'D')}
              deliberationDate={String(selected.criteriaAnswers?.sessionYear || 'SESSION EN COURS')}
              holderName={selected.applicant.fullName.toUpperCase()}
              birthDate={selected.applicant.birthDate}
              birthPlace={selected.applicant.birthPlace}
              registrationNumber={selected.issuedDocument?.documentNumber || selected.referenceCode}
              issuedDate={selected.issuedDocument?.issuedAt || 'EN ATTENTE DE DÉLIVRANCE'}
              directorTitle={selectedMinistrySignatory?.directorTitle || "Le Directeur Général de l'OBEECS"}
              directorName={selectedMinistrySignatory?.directorName || 'Pr ALHOU Bassirou'}
              directorSignatureDataUrl={selectedMinistrySignatory?.directorSignatureDataUrl}
              ministerTitle={
                selected.ministerSignature?.ministerTitle ||
                selected.issuedDocument?.ministerTitle ||
                selectedMinistrySignatory?.ministerTitle ||
                "Le Ministre de l'ES/R/IT"
              }
              ministerName={
                selected.ministerSignature?.ministerName ||
                selected.issuedDocument?.ministerName ||
                selectedMinistrySignatory?.ministerName ||
                'Pr MAMADOU Saïdou'
              }
              ministerSignatureDataUrl={
                selected.ministerSignature?.signatureDataUrl ||
                selectedMinistrySignatory?.ministerSignatureDataUrl
              }
              verificationCode={selected.issuedDocument?.verificationCode || 'APERÇU-OFFICIEL'}
            />
          </div>
        </div>
      )}
    </div>
  );
}
