import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  Lock,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ClassificationLevel,
  ContentReport,
  GovDocument,
  Ministry,
  ServiceCategory,
  ValidationStatus,
} from '../../types/domain';
import { CLASSIFICATION_META, WORKFLOW_META } from '../../i18n/locales';
import {
  attemptReadDocument,
  classifyDocumentAi,
  createAdminDocument,
  fetchAdminDocuments,
  fetchReports,
  resolveReport,
  updateDocumentWorkflow,
} from '../../lib/api';

interface AdminViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  categories: ServiceCategory[];
}

export function AdminView({ ctx, ministries, categories }: AdminViewProps) {
  const [tab, setTab] = useState<'documents' | 'signalements'>('documents');
  const [docs, setDocs] = useState<GovDocument[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-etat-civil');
  const [docType, setDocType] = useState<GovDocument['docType']>('Note');
  const [classification, setClassification] = useState<ClassificationLevel>('interne');
  const [sourceRef, setSourceRef] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [saving, setSaving] = useState(false);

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
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur de chargement.',
      });
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const canCreate =
    ctx.role === 'redacteur' ||
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';

  const canValidate =
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';

  const handleTransition = async (docId: string, status: ValidationStatus) => {
    setFeedback(null);
    try {
      await updateDocumentWorkflow(ctx, docId, status);
      setFeedback({ type: 'ok', text: `Statut mis à jour : ${WORKFLOW_META[status].label}.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action refusée.',
      });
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
        } (événement journalisé dans l'audit)`,
      });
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
      });
      setShowCreate(false);
      setTitle('');
      setSummary('');
      setContent('');
      setSourceRef('');
      setFeedback({
        type: 'ok',
        text: 'Document créé au statut Brouillon. Une validation humaine est requise avant publication.',
      });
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

  const handleResolveReport = async (id: string, status: ContentReport['status']) => {
    try {
      await resolveReport(ctx, id, status);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action refusée.',
      });
    }
  };

  const activeMinistry = ministries.find((m) => m.id === ctx.ministryId);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#E2DCD0]">
        <div>
          <p className="text-xs font-medium text-[#93713E] mb-1.5">
            Module C · Gestion documentaire cloisonnée
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
            ADS GOV360 Admin
          </h1>
          <p className="text-sm text-[#475569] mt-1.5">
            Espace actif :{' '}
            <strong className="text-[#0B1F3A]">
              {ctx.ministryId === 'all'
                ? 'Supervision transverse'
                : activeMinistry?.name || ctx.ministryId}
            </strong>{' '}
            · {blockedCount} document(s) masqué(s) par les règles d&apos;isolation et de
            confidentialité.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleIsolationTest()}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] bg-white hover:bg-[#F8F6F1] rounded-sm cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#92400E]" />
            Tester isolation inter-ministère
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-[#F8F6F1] hover:bg-[#122B4F] text-xs font-semibold rounded-sm cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Nouveau document
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 px-4 py-3 text-xs border rounded-sm ${
            feedback.type === 'ok'
              ? 'bg-[#EAF3EE] border-[#1F6E4A]/25 text-[#1F6E4A]'
              : 'bg-[#FEE2E2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
          role="status"
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* Onglets */}
      <div className="inline-flex bg-[#EFEBE1] p-1 rounded-sm">
        <button
          type="button"
          onClick={() => setTab('documents')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
            tab === 'documents' ? 'bg-white text-[#0B1F3A]' : 'text-[#475569]'
          }`}
        >
          Documents accessibles ({docs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('signalements')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
            tab === 'signalements' ? 'bg-white text-[#0B1F3A]' : 'text-[#475569]'
          }`}
        >
          Signalements usagers ({reports.filter((r) => r.status !== 'resolu').length})
        </button>
      </div>

      {tab === 'documents' ? (
        <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4">Référence & Titre</th>
                <th className="py-3 px-4">Administration</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Workflow</th>
                <th className="py-3 px-4">Maj</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE1] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    Chargement du référentiel documentaire…
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    Aucun document visible avec ce niveau d&apos;habilitation.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#FCFBF8]">
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-mono tabular-nums text-[11px] text-[#93713E]">
                        {doc.uid} · {doc.docType} · v{doc.version}
                      </p>
                      <p className="font-semibold text-[#0B1F3A] mt-0.5">{doc.title}</p>
                      <p className="text-[#64748B] line-clamp-1 mt-0.5">{doc.summary}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#475569]">{doc.ministryName}</td>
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
                      <span className={`font-medium ${WORKFLOW_META[doc.validationStatus].color}`}>
                        {WORKFLOW_META[doc.validationStatus].label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#64748B]">
                      {doc.updatedAt}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {doc.validationStatus === 'brouillon' && canCreate && (
                          <button
                            type="button"
                            onClick={() => void handleTransition(doc.id, 'en_revision')}
                            className="text-[#0B1F3A] hover:underline font-medium cursor-pointer"
                          >
                            Soumettre
                          </button>
                        )}
                        {doc.validationStatus === 'en_revision' && canValidate && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleTransition(doc.id, 'valide')}
                              className="text-[#1F6E4A] hover:underline font-semibold cursor-pointer"
                            >
                              Valider
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleTransition(doc.id, 'rejete')}
                              className="text-[#991B1B] hover:underline cursor-pointer"
                            >
                              Rejeter
                            </button>
                          </>
                        )}
                        {doc.validationStatus === 'valide' && canValidate && (
                          <button
                            type="button"
                            onClick={() => void handleTransition(doc.id, 'publie')}
                            className="text-[#1F6E4A] hover:underline font-semibold cursor-pointer"
                          >
                            Publier
                          </button>
                        )}
                        {doc.validationStatus === 'publie' && canValidate && (
                          <button
                            type="button"
                            onClick={() => void handleTransition(doc.id, 'archive')}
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
      ) : (
        <div className="bg-white border border-[#E2DCD0] divide-y divide-[#EFEBE1]">
          {reports.map((rep) => (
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
                    onClick={() => void handleResolveReport(rep.id, 'resolu')}
                    className="px-3 py-1.5 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    Marquer résolu
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modale dépôt documentaire avec classement IA */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-[#071527]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2DCD0] w-full max-w-xl rounded-sm p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#E2DCD0]">
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                Déposer un document (brouillon)
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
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
                  className="w-full border border-[#CBD5E1] px-3 py-2 text-sm rounded-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#0B1F3A]">
                    Extrait ou contenu (pour indexation RAG)
                  </label>
                  <button
                    type="button"
                    disabled={classifying}
                    onClick={() => void handleAiClassify()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#93713E] hover:text-[#0B1F3A] cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {classifying ? 'Analyse…' : 'Proposer un classement IA'}
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Collez un extrait du texte administratif…"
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
                    className="w-full border border-[#CBD5E1] px-2 py-2 text-xs rounded-sm bg-white"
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
                    className="w-full border border-[#CBD5E1] px-2 py-2 text-xs rounded-sm bg-white"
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
                    onChange={(e) => setClassification(e.target.value as ClassificationLevel)}
                    className="w-full border border-[#CBD5E1] px-2 py-2 text-xs rounded-sm bg-white"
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

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer le brouillon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
