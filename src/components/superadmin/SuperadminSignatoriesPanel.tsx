import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Eye,
  FileSignature,
  GitBranch,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  IssuanceWorkflowStepTemplate,
  Ministry,
} from '../../types/domain';
import {
  fetchMinistrySignatories,
  fetchWorkflowTemplates,
  saveWorkflowTemplate,
  updateMinistrySignatory,
  type MinistrySignatoryItem,
  type WorkflowTemplateEntry,
} from '../../lib/api';
import { SignaturePad } from '../ui/SignaturePad';
import { BacDiplomaPreview } from '../documents/BacDiplomaPreview';

interface SuperadminSignatoriesPanelProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  onRefreshMeta?: () => void;
}

export function SuperadminSignatoriesPanel({
  ctx,
  ministries,
  onRefreshMeta,
}: SuperadminSignatoriesPanelProps) {
  const [subTab, setSubTab] = useState<'signataires' | 'circuits'>('signataires');
  const [signatories, setSignatories] = useState<MinistrySignatoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('min-edu');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showBacPreview, setShowBacPreview] = useState(false);

  // Signatory editor draft
  const [ministerName, setMinisterName] = useState('');
  const [ministerTitle, setMinisterTitle] = useState('');
  const [ministerSig, setMinisterSig] = useState<string | null>(null);
  const [directorName, setDirectorName] = useState('');
  const [directorTitle, setDirectorTitle] = useState('');
  const [directorSig, setDirectorSig] = useState<string | null>(null);
  const [prosecutorName, setProsecutorName] = useState('');
  const [prosecutorTitle, setProsecutorTitle] = useState('');
  const [prosecutorSig, setProsecutorSig] = useState<string | null>(null);

  // Workflows editor
  const [workflows, setWorkflows] = useState<WorkflowTemplateEntry[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<string>('app-passeport-nouveau');
  const [draftSteps, setDraftSteps] = useState<IssuanceWorkflowStepTemplate[]>([]);
  const [savingWf, setSavingWf] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sigRes, wfRes] = await Promise.all([
        fetchMinistrySignatories(ctx),
        fetchWorkflowTemplates(ctx),
      ]);
      setSignatories(sigRes.signatories);
      setWorkflows(wfRes.workflows);

      const defaultMin =
        sigRes.signatories.find((s) => s.id === selectedId) || sigRes.signatories[0];
      if (defaultMin) {
        setSelectedId(defaultMin.id);
        setMinisterName(defaultMin.ministerName);
        setMinisterTitle(defaultMin.ministerTitle);
        setMinisterSig(defaultMin.ministerSignatureDataUrl || null);
        setDirectorName(defaultMin.directorName);
        setDirectorTitle(defaultMin.directorTitle);
        setDirectorSig(defaultMin.directorSignatureDataUrl || null);
        setProsecutorName(defaultMin.prosecutorName || '');
        setProsecutorTitle(defaultMin.prosecutorTitle || '');
        setProsecutorSig(defaultMin.prosecutorSignatureDataUrl || null);
      }

      const defaultWf =
        wfRes.workflows.find((w) => w.typeId === selectedTypeId) || wfRes.workflows[0];
      if (defaultWf) {
        setSelectedTypeId(defaultWf.typeId);
        setDraftSteps(structuredClone(defaultWf.steps));
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur chargement des signataires.',
      });
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectMinistry = (item: MinistrySignatoryItem) => {
    setSelectedId(item.id);
    setMinisterName(item.ministerName || '');
    setMinisterTitle(item.ministerTitle || '');
    setMinisterSig(item.ministerSignatureDataUrl || null);
    setDirectorName(item.directorName || '');
    setDirectorTitle(item.directorTitle || '');
    setDirectorSig(item.directorSignatureDataUrl || null);
    setProsecutorName(item.prosecutorName || '');
    setProsecutorTitle(item.prosecutorTitle || '');
    setProsecutorSig(item.prosecutorSignatureDataUrl || null);
    setFeedback(null);
  };

  const handleSaveSignatory = async () => {
    if (!selectedId) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateMinistrySignatory(ctx, selectedId, {
        ministerName: ministerName.trim(),
        ministerTitle: ministerTitle.trim(),
        ministerSignatureDataUrl: ministerSig ?? '',
        directorName: directorName.trim(),
        directorTitle: directorTitle.trim(),
        directorSignatureDataUrl: directorSig ?? '',
        ...(selectedId === 'min-jus'
          ? {
              prosecutorName: prosecutorName.trim(),
              prosecutorTitle: prosecutorTitle.trim(),
              prosecutorSignatureDataUrl: prosecutorSig ?? '',
            }
          : {}),
      });
      await loadAll();
      onRefreshMeta?.();
      setFeedback({
        type: 'ok',
        text: 'Nom du Ministre et signature numérique enregistrés avec succès. Ils apparaîtront sur les documents délivrés.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Enregistrement refusé.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSelectWorkflow = (wf: WorkflowTemplateEntry) => {
    setSelectedTypeId(wf.typeId);
    setDraftSteps(structuredClone(wf.steps));
    setFeedback(null);
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    const next = [...draftSteps];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraftSteps(next.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const updateStep = (index: number, patch: Partial<IssuanceWorkflowStepTemplate>) => {
    setDraftSteps((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        const merged = { ...s, ...patch };
        if (patch.ministryId) {
          const m = ministries.find((x) => x.id === patch.ministryId);
          if (m && !patch.ministryAcronym) merged.ministryAcronym = m.acronym;
        }
        return merged;
      })
    );
  };

  const addStep = () => {
    const firstMin = ministries[0];
    setDraftSteps((prev) => [
      ...prev,
      {
        order: prev.length + 1,
        id: `step-custom-${Date.now()}`,
        label: 'Nouvelle étape de validation',
        ministryId: firstMin?.id || 'min-mae',
        ministryAcronym: firstMin?.acronym || 'MAEC/NE',
        serviceName: firstMin?.name || 'Direction compétente',
        roleDescription: 'Contrôle et validation administrative avant délivrance.',
        requiresMinisterSignature: false,
      },
    ]);
  };

  const handleSaveWorkflow = async () => {
    setSavingWf(true);
    setFeedback(null);
    try {
      await saveWorkflowTemplate(ctx, selectedTypeId, draftSteps);
      await loadAll();
      setFeedback({
        type: 'ok',
        text: 'Circuit de validation multi-étapes sauvegardé pour les prochaines demandes.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur sauvegarde du circuit.',
      });
    } finally {
      setSavingWf(false);
    }
  };

  const selectedMinistry = signatories.find((s) => s.id === selectedId);
  const eduSignatory = signatories.find((s) => s.id === 'min-edu');

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm">
          <button
            type="button"
            onClick={() => setSubTab('signataires')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-sm cursor-pointer transition-all ${
              subTab === 'signataires'
                ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <FileSignature className="w-3.5 h-3.5" />
            Ministres &amp; Signatures numériques
          </button>
          <button
            type="button"
            onClick={() => setSubTab('circuits')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-sm cursor-pointer transition-all ${
              subTab === 'circuits'
                ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            Circuits multi-étapes ({workflows.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowBacPreview(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#C2CCC5] hover:border-[#052014] text-xs font-semibold text-[#052014] rounded-sm transition-colors cursor-pointer shadow-[var(--shadow-subtle)]"
        >
          <Eye className="w-3.5 h-3.5 text-[#B84600]" />
          Aperçu officiel du Diplôme BAC
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 text-xs font-medium border rounded-sm flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#E6F4EC] border-[#0E6F40]/25 text-[#0E6F40]'
              : 'bg-[#FEE2E2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#DCE2DE] p-12 text-center text-sm text-[#5B6F65]">
          Chargement du registre des signataires…
        </div>
      ) : subTab === 'signataires' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Ministry List */}
          <div className="lg:col-span-4 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5B6F65] px-1">
              Ministères &amp; Autorités signataires
            </p>
            <div className="bg-white border border-[#DCE2DE] rounded-sm divide-y divide-[#ECF0ED] shadow-[var(--shadow-subtle)]">
              {signatories.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectMinistry(item)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      active ? 'bg-[#052014] text-white' : 'hover:bg-[#F5F7F5] text-[#052014]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`font-mono text-[10px] font-semibold tracking-[0.08em] ${
                          active ? 'text-[#E5D7BC]' : 'text-[#B84600]'
                        }`}
                      >
                        {item.acronym}
                      </p>
                      <p className="text-xs font-semibold truncate mt-0.5">
                        {item.ministerName || 'Ministre non renseigné'}
                      </p>
                      <p
                        className={`text-[11px] truncate ${
                          active ? 'text-[#C5D1C9]' : 'text-[#5B6F65]'
                        }`}
                      >
                        {item.name}
                      </p>
                    </div>
                    {item.hasMinisterSignature && (
                      <span
                        title="Signature numérique configurée"
                        className={`shrink-0 mt-1 text-[10px] font-semibold ${
                          active ? 'text-[#6FE0A2]' : 'text-[#0E6F40]'
                        }`}
                      >
                        <FileSignature className="w-4 h-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Editor */}
          <div className="lg:col-span-8 bg-white border border-[#DCE2DE] rounded-sm overflow-hidden shadow-[var(--shadow-subtle)]">
            <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
            <div className="p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECF0ED]">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B84600]">
                    {selectedMinistry?.acronym} · Autorité signataire
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#052014] mt-0.5">
                    {selectedMinistry?.name}
                  </h3>
                </div>
                {selectedId === 'min-edu' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0E6F40]">
                    <Award className="w-3.5 h-3.5" />
                    Diplôme du Baccalauréat (MESRIT / OBEECS)
                  </span>
                )}
              </div>

              {/* Minister Block */}
              <div className="space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                  1. Signataire principal (Ministre)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                      Nom complet du Ministre
                    </label>
                    <input
                      type="text"
                      value={ministerName}
                      onChange={(e) => setMinisterName(e.target.value)}
                      placeholder="Ex. Pr MAMADOU Saïdou"
                      className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                      Titre officiel affiché sur le document
                    </label>
                    <input
                      type="text"
                      value={ministerTitle}
                      onChange={(e) => setMinisterTitle(e.target.value)}
                      placeholder="Ex. Le Ministre de l'ES/R/IT"
                      className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                    />
                  </div>
                </div>

                <SignaturePad
                  label="Signature numérique du Ministre"
                  value={ministerSig || undefined}
                  onChange={setMinisterSig}
                />
              </div>

              {/* Secondary Signatory Block (DG OBEECS / DST / Greffier en Chef) */}
              <div className="pt-5 border-t border-[#ECF0ED] space-y-4">
                {selectedId === 'min-jus' && (
                  <div className="bg-[#EEF4FC] border border-[#BFD2EF] rounded-sm p-3.5 text-xs text-[#153161] leading-relaxed">
                    <strong>Casier judiciaire (Bulletin N°3) :</strong> ce document est signé par le{' '}
                    <strong>Procureur de la République</strong> (visa « VU AU PARQUET ») et le{' '}
                    <strong>Greffier en Chef</strong> du Tribunal de Grande Instance — et{' '}
                    <strong>jamais par le Ministre de la Justice</strong>. Configurez leurs noms et
                    signatures ci-dessous.
                  </div>
                )}
                <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                  {selectedId === 'min-jus'
                    ? '2. Greffier en Chef (Signataire du Casier judiciaire — Bulletin N°3)'
                    : '2. Signataire secondaire (optionnel — ex. Directeur Général OBEECS / DST)'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                      {selectedId === 'min-jus'
                        ? 'Nom du Greffier en Chef'
                        : 'Nom du Directeur Général / Signataire'}
                    </label>
                    <input
                      type="text"
                      value={directorName}
                      onChange={(e) => setDirectorName(e.target.value)}
                      placeholder={
                        selectedId === 'min-jus'
                          ? 'Ex. Greffe en Chef — TGI Hors Classe de Niamey'
                          : 'Ex. Pr ALHOU Bassirou'
                      }
                      className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                      Fonction officielle
                    </label>
                    <input
                      type="text"
                      value={directorTitle}
                      onChange={(e) => setDirectorTitle(e.target.value)}
                      placeholder={
                        selectedId === 'min-jus'
                          ? 'Le Greffier en Chef'
                          : "Ex. Le Directeur Général de l'OBEECS"
                      }
                      className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                    />
                  </div>
                </div>

                <SignaturePad
                  label={
                    selectedId === 'min-jus'
                      ? 'Signature numérique du Greffier en Chef (tampon rouge TGI / JUSTICE)'
                      : 'Signature du Directeur Général (optionnel)'
                  }
                  value={directorSig || undefined}
                  onChange={setDirectorSig}
                  inkColor={selectedId === 'min-jus' ? '#8B1A1A' : '#0F2D75'}
                />
              </div>

              {/* Judicial Prosecutor Block (only for Ministère de la Justice — Casier Judiciaire B3) */}
              {selectedId === 'min-jus' && (
                <div className="pt-5 border-t border-[#ECF0ED] space-y-4">
                  <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                    3. Procureur de la République (Visa « VU AU PARQUET » — Casier judiciaire B3)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                        Nom du Procureur de la République
                      </label>
                      <input
                        type="text"
                        value={prosecutorName}
                        onChange={(e) => setProsecutorName(e.target.value)}
                        placeholder="Ex. Nom du Procureur près le TGI de Niamey"
                        className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#3F5349] mb-1">
                        Fonction officielle
                      </label>
                      <input
                        type="text"
                        value={prosecutorTitle}
                        onChange={(e) => setProsecutorTitle(e.target.value)}
                        placeholder="Le Procureur de la République"
                        className="w-full bg-white border border-[#C2CCC5] rounded-sm px-3 py-2 text-sm text-[#052014]"
                      />
                    </div>
                  </div>

                  <SignaturePad
                    label="Signature numérique du Procureur de la République (tampon bleu TGI / PARQUET)"
                    value={prosecutorSig || undefined}
                    onChange={setProsecutorSig}
                    inkColor="#0F2D75"
                  />
                </div>
              )}

              <div className="pt-4 border-t border-[#ECF0ED] flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-[#5B6F65]">
                  Toute modification est tracée dans le journal d&apos;audit cryptographique.
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSignatory()}
                  className="gov-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Enregistrement…' : 'Enregistrer le signataire & la signature'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* WORKFLOW CIRCUITS EDITOR */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5B6F65] px-1">
              Documents &amp; démarches
            </p>
            <div className="bg-white border border-[#DCE2DE] rounded-sm divide-y divide-[#ECF0ED] shadow-[var(--shadow-subtle)]">
              {workflows.map((wf) => {
                const active = wf.typeId === selectedTypeId;
                return (
                  <button
                    key={wf.typeId}
                    type="button"
                    onClick={() => handleSelectWorkflow(wf)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      active ? 'bg-[#052014] text-white' : 'hover:bg-[#F5F7F5] text-[#052014]'
                    }`}
                  >
                    <p
                      className={`font-mono text-[10px] font-semibold ${
                        active ? 'text-[#E5D7BC]' : 'text-[#B84600]'
                      }`}
                    >
                      {wf.code} · {wf.steps.length} étape{wf.steps.length > 1 ? 's' : ''}
                    </p>
                    <p className="text-xs font-semibold mt-0.5">{wf.shortTitle}</p>
                    <p
                      className={`text-[11px] truncate ${
                        active ? 'text-[#C5D1C9]' : 'text-[#5B6F65]'
                      }`}
                    >
                      {wf.steps.map((s) => s.ministryAcronym).join(' → ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white border border-[#DCE2DE] rounded-sm overflow-hidden shadow-[var(--shadow-subtle)]">
            <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
            <div className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#ECF0ED]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B84600]">
                    Circuit ordonné avant délivrance
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                    {workflows.find((w) => w.typeId === selectedTypeId)?.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={addStep}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#ECF0ED] hover:bg-[#DCE2DE] text-[#052014] text-xs font-semibold rounded-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter une étape
                </button>
              </div>

              <div className="space-y-3">
                {draftSteps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="p-4 border border-[#DCE2DE] bg-[#F8FAF9] rounded-sm space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#052014]">
                        Étape {idx + 1} / {draftSteps.length}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveStep(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-[#5B6F65] hover:text-[#052014] disabled:opacity-30 cursor-pointer"
                          aria-label="Monter"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStep(idx, 1)}
                          disabled={idx === draftSteps.length - 1}
                          className="p-1 text-[#5B6F65] hover:text-[#052014] disabled:opacity-30 cursor-pointer"
                          aria-label="Descendre"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSteps((prev) =>
                              prev
                                .filter((_, i) => i !== idx)
                                .map((s, i) => ({ ...s, order: i + 1 }))
                            )
                          }
                          disabled={draftSteps.length <= 1}
                          className="p-1 text-[#991B1B] hover:bg-[#FEE2E2] rounded-sm disabled:opacity-30 cursor-pointer"
                          aria-label="Supprimer l'étape"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={step.label}
                        onChange={(e) => updateStep(idx, { label: e.target.value })}
                        placeholder="Nom de l'étape"
                        className="bg-white border border-[#C2CCC5] rounded-sm px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={step.ministryId}
                        onChange={(e) => updateStep(idx, { ministryId: e.target.value })}
                        className="bg-white border border-[#C2CCC5] rounded-sm px-2.5 py-1.5 text-xs"
                      >
                        {ministries.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.acronym} — {m.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={step.ministryAcronym}
                        onChange={(e) => updateStep(idx, { ministryAcronym: e.target.value })}
                        placeholder="Sigle affiché (ex. DPN, DST)"
                        className="bg-white border border-[#C2CCC5] rounded-sm px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>

                    <input
                      type="text"
                      value={step.serviceName}
                      onChange={(e) => updateStep(idx, { serviceName: e.target.value })}
                      placeholder="Direction / service précis (ex. Direction de la Police Nationale)"
                      className="w-full bg-white border border-[#C2CCC5] rounded-sm px-2.5 py-1.5 text-xs"
                    />

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#052014] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(step.requiresMinisterSignature)}
                        onChange={(e) =>
                          updateStep(idx, { requiresMinisterSignature: e.target.checked })
                        }
                        className="accent-[#052014]"
                      />
                      <span>Exige la signature numérique officielle du Ministre avant délivrance</span>
                    </label>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#ECF0ED] flex justify-end">
                <button
                  type="button"
                  disabled={savingWf}
                  onClick={() => void handleSaveWorkflow()}
                  className="gov-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingWf ? 'Sauvegarde…' : 'Enregistrer le circuit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Baccalauréat Diploma Preview Modal */}
      {showBacPreview && (
        <div
          className="fixed inset-0 z-50 bg-[#052014]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowBacPreview(false);
          }}
        >
          <div className="bg-white rounded-sm max-w-5xl w-full p-5 sm:p-6 space-y-4 shadow-[var(--shadow-elevated)] animate-gov-in max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 border-b border-[#DCE2DE] pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
                  Aperçu en temps réel avec les signataires enregistrés
                </p>
                <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                  Diplôme de Bachelier de l&apos;Enseignement du Second Degré
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBacPreview(false)}
                className="p-2 text-[#5B6F65] hover:text-[#052014] hover:bg-[#ECF0ED] rounded-sm cursor-pointer"
                aria-label="Fermer l'aperçu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <BacDiplomaPreview
              directorName={
                selectedId === 'min-edu' ? directorName || eduSignatory?.directorName : eduSignatory?.directorName
              }
              directorTitle={
                selectedId === 'min-edu' ? directorTitle || eduSignatory?.directorTitle : eduSignatory?.directorTitle
              }
              directorSignatureDataUrl={
                selectedId === 'min-edu' ? directorSig || undefined : eduSignatory?.directorSignatureDataUrl
              }
              ministerName={
                selectedId === 'min-edu' ? ministerName || eduSignatory?.ministerName : eduSignatory?.ministerName
              }
              ministerTitle={
                selectedId === 'min-edu' ? ministerTitle || eduSignatory?.ministerTitle : eduSignatory?.ministerTitle
              }
              ministerSignatureDataUrl={
                selectedId === 'min-edu' ? ministerSig || undefined : eduSignatory?.ministerSignatureDataUrl
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
