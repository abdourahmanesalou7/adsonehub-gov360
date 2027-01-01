import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Plus,
  Power,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationRequiredDoc,
  ApplicationType,
  CatalogDomainKey,
  CatalogDomainMeta,
  CriterionField,
  CriterionFieldType,
  Ministry,
  MinistryDepartment,
  ProcedureKind,
} from '../../types/domain';
import {
  createCatalogType,
  deleteDepartmentApi,
  fetchDepartments,
  fetchNationalCatalog,
  toggleCatalogTypeActive,
  updateCatalogType,
  upsertDepartmentApi,
} from '../../lib/api';

interface SuperadminCatalogPanelProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
}

export function SuperadminCatalogPanel({ ctx, ministries }: SuperadminCatalogPanelProps) {
  const [subTab, setSubTab] = useState<'procedures' | 'departments'>('procedures');
  const [domains, setDomains] = useState<CatalogDomainMeta[]>([]);
  const [procedures, setProcedures] = useState<ApplicationType[]>([]);
  const [departments, setDepartments] = useState<MinistryDepartment[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Editable procedure state
  const [draft, setDraft] = useState<Partial<ApplicationType>>({});
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CriterionFieldType>('text');
  const [newDocLabel, setNewDocLabel] = useState('');

  // Department form
  const [deptMinId, setDeptMinId] = useState(ministries[0]?.id || 'min-int');
  const [deptName, setDeptName] = useState('');
  const [deptAcronym, setDeptAcronym] = useState('');
  const [deptRegion, setDeptRegion] = useState('Niamey');
  const [deptHead, setDeptHead] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [cat, deptRes] = await Promise.all([
        fetchNationalCatalog(ctx, true),
        fetchDepartments(ctx),
      ]);
      setDomains(cat.domains);
      setProcedures(cat.procedures);
      setDepartments(deptRes.departments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement du catalogue.');
    }
  }, [ctx]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return procedures;
    return procedures.filter((p) =>
      `${p.code} ${p.title} ${p.ministryName} ${p.competentService || ''}`.toLowerCase().includes(q)
    );
  }, [procedures, query]);

  const startEdit = (proc: ApplicationType) => {
    setIsCreating(false);
    setSelectedId(proc.id);
    setDraft(structuredClone(proc));
    setNotice(null);
    setError(null);
  };

  const startCreate = () => {
    setIsCreating(true);
    setSelectedId(null);
    setDraft({
      code: '',
      title: '',
      shortTitle: '',
      description: '',
      domainKey: domains[0]?.key || 'identite_etat_civil',
      procedureKind: 'delivrance',
      ministryId: ministries[0]?.id || 'min-int',
      competentService: '',
      demoFeeAmountXof: 0,
      feeConfirmed: false,
      indicativeDelayLabel: "Information à confirmer auprès de l'administration compétente",
      delayConfirmed: false,
      pickupLocation: 'Service compétent (à confirmer)',
      active: true,
      popular: false,
      criteriaFields: [],
      requiredDocs: [],
      eligibilitySummary: ["Conditions à confirmer auprès de l'administration compétente."],
    });
    setNotice(null);
    setError(null);
  };

  const handleSaveProcedure = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (isCreating) {
        const res = await createCatalogType(ctx, draft);
        setNotice(`Démarche « ${res.type.title} » ajoutée au catalogue national.`);
        setIsCreating(false);
        setSelectedId(res.type.id);
      } else if (selectedId) {
        const res = await updateCatalogType(ctx, selectedId, draft);
        setNotice(`Démarche « ${res.type.title} » mise à jour.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      const res = await toggleCatalogTypeActive(ctx, id);
      setNotice(
        `Démarche ${res.type.active === false ? 'désactivée' : 'activée'} : ${res.type.shortTitle}.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const addDynamicField = () => {
    if (!newFieldLabel.trim()) return;
    const key = newFieldLabel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32) || `champ_${Date.now()}`;
    const field: CriterionField = {
      key,
      label: newFieldLabel.trim(),
      type: newFieldType,
      required: true,
    };
    setDraft((prev) => ({ ...prev, criteriaFields: [...(prev.criteriaFields || []), field] }));
    setNewFieldLabel('');
  };

  const addRequiredDoc = () => {
    if (!newDocLabel.trim()) return;
    const doc: ApplicationRequiredDoc = {
      id: `doc-${Date.now()}`,
      label: newDocLabel.trim(),
      required: true,
      notes: 'À confirmer auprès du service compétent.',
    };
    setDraft((prev) => ({ ...prev, requiredDocs: [...(prev.requiredDocs || []), doc] }));
    setNewDocLabel('');
  };

  const handleSaveDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await upsertDepartmentApi(ctx, {
        ministryId: deptMinId,
        name: deptName.trim(),
        acronym: deptAcronym.trim().toUpperCase(),
        region: deptRegion,
        headName: deptHead.trim() || undefined,
        active: true,
      });
      setDeptName('');
      setDeptAcronym('');
      setDeptHead('');
      setNotice('Direction / service enregistré.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur création direction.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm">
          <button
            type="button"
            onClick={() => setSubTab('procedures')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
              subTab === 'procedures' ? 'bg-white text-[#052014] shadow-sm' : 'text-[#4F6359]'
            }`}
          >
            Catalogue & Formulaires ({procedures.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('departments')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
              subTab === 'departments' ? 'bg-white text-[#052014] shadow-sm' : 'text-[#4F6359]'
            }`}
          >
            Directions & Services ({departments.length})
          </button>
        </div>

        {subTab === 'procedures' && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#052014] text-white text-xs font-semibold rounded-sm hover:bg-[#0E6F40] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter une démarche
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center gap-2 bg-[#E6F4EC] border border-[#0E6F40]/30 px-4 py-2.5 text-xs text-[#0B3D26] rounded-sm">
          <CheckCircle2 className="w-4 h-4 text-[#0E6F40]" />
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-[#FEE2E2] border border-[#991B1B]/30 px-4 py-2.5 text-xs text-[#991B1B] rounded-sm">
          {error}
        </div>
      )}

      {subTab === 'procedures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left catalog list */}
          <div className="lg:col-span-5 bg-white border border-[#DCE2DE] rounded-sm overflow-hidden flex flex-col max-h-[680px]">
            <div className="p-3 border-b border-[#ECF0ED] relative">
              <Search className="w-3.5 h-3.5 text-[#5B6F65] absolute left-5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrer les démarches…"
                className="w-full border border-[#C2CCC5] pl-8 pr-3 py-1.5 text-xs rounded-sm"
              />
            </div>
            <div className="overflow-y-auto divide-y divide-[#ECF0ED]">
              {filtered.map((p) => (
                <div
                  key={p.id}
                  onClick={() => startEdit(p)}
                  className={`p-3.5 text-xs cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                    selectedId === p.id ? 'bg-[#E6F4EC]/60' : 'hover:bg-[#F8FAF9]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#052014] truncate">{p.title}</p>
                    <p className="text-[10px] font-mono text-[#5B6F65]">
                      {p.code} · {p.active === false ? 'Désactivée' : 'Active'}
                    </p>
                  </div>
                  <button
                    type="button"
                    title={p.active === false ? 'Activer' : 'Désactiver'}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggle(p.id);
                    }}
                    className={`p-1.5 rounded-sm border cursor-pointer shrink-0 ${
                      p.active === false
                        ? 'border-[#C2CCC5] text-[#7D8F85]'
                        : 'border-[#0E6F40]/40 text-[#0E6F40]'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right editor */}
          <div className="lg:col-span-7 bg-white border border-[#DCE2DE] p-6 rounded-sm">
            {!selectedId && !isCreating ? (
              <p className="text-xs text-[#5B6F65] py-12 text-center">
                Sélectionnez une démarche à gauche pour la configurer (routage, frais, délais, champs de formulaire, pièces) ou cliquez sur « Ajouter une démarche ».
              </p>
            ) : (
              <form onSubmit={handleSaveProcedure} className="space-y-4 text-xs">
                <h4 className="font-serif-display text-2xl font-semibold text-[#052014] border-b border-[#ECF0ED] pb-2">
                  {isCreating ? 'Nouvelle démarche administrative' : `Configurer : ${draft.shortTitle}`}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Code référence</label>
                    <input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="Ex. DEM-NEW-01" className="w-full border border-[#C2CCC5] px-2.5 py-2 font-mono rounded-sm" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Domaine (A–H)</label>
                    <select value={draft.domainKey || 'identite_etat_civil'} onChange={(e) => setDraft({ ...draft, domainKey: e.target.value as CatalogDomainKey })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm">
                      {domains.map((d) => <option key={d.key} value={d.key}>{d.code}. {d.shortLabel}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Intitulé complet *</label>
                    <input required value={draft.title || ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Ministère principal *</label>
                    <select value={draft.ministryId || ''} onChange={(e) => setDraft({ ...draft, ministryId: e.target.value })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm">
                      {ministries.map((m) => <option key={m.id} value={m.id}>{m.acronym} — {m.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Type de démarche</label>
                    <select value={draft.procedureKind || 'delivrance'} onChange={(e) => setDraft({ ...draft, procedureKind: e.target.value as ProcedureKind })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm">
                      <option value="delivrance">Délivrance</option>
                      <option value="renouvellement">Renouvellement</option>
                      <option value="duplicata">Duplicata</option>
                      <option value="declaration">Déclaration</option>
                      <option value="paiement">Paiement</option>
                      <option value="autorisation">Autorisation</option>
                      <option value="inscription">Inscription</option>
                      <option value="reclamation">Réclamation</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Direction / service compétent</label>
                    <input value={draft.competentService || ''} onChange={(e) => setDraft({ ...draft, competentService: e.target.value })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Description</label>
                    <textarea rows={2} value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Frais (FCFA, 0 si à confirmer)</label>
                    <input type="number" min={0} value={draft.demoFeeAmountXof ?? 0} onChange={(e) => setDraft({ ...draft, demoFeeAmountXof: Number(e.target.value) })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
                    <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] cursor-pointer">
                      <input type="checkbox" checked={Boolean(draft.feeConfirmed)} onChange={(e) => setDraft({ ...draft, feeConfirmed: e.target.checked })} />
                      Tarif officiellement confirmé
                    </label>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Délai indicatif</label>
                    <input value={draft.indicativeDelayLabel || ''} onChange={(e) => setDraft({ ...draft, indicativeDelayLabel: e.target.value })} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
                    <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] cursor-pointer">
                      <input type="checkbox" checked={Boolean(draft.delayConfirmed)} onChange={(e) => setDraft({ ...draft, delayConfirmed: e.target.checked })} />
                      Délai officiellement confirmé
                    </label>
                  </div>
                </div>

                {/* Dynamic Form Fields Builder */}
                <div className="pt-3 border-t border-[#ECF0ED] space-y-2">
                  <p className="font-semibold text-[#052014]">
                    Champs du formulaire configurable ({(draft.criteriaFields || []).length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input value={newFieldLabel} onChange={(e) => setNewFieldLabel(e.target.value)} placeholder="Nom du champ (ex. Numéro NIF)" className="flex-1 min-w-[180px] border border-[#C2CCC5] px-2.5 py-1.5 rounded-sm" />
                    <select value={newFieldType} onChange={(e) => setNewFieldType(e.target.value as CriterionFieldType)} className="border border-[#C2CCC5] px-2 py-1.5 rounded-sm">
                      <option value="text">Texte</option>
                      <option value="date">Date</option>
                      <option value="number">Nombre</option>
                      <option value="textarea">Zone de texte</option>
                      <option value="checkbox">Case à cocher</option>
                    </select>
                    <button type="button" onClick={addDynamicField} className="px-3 py-1.5 border border-[#052014] text-[#052014] font-semibold rounded-sm cursor-pointer">
                      + Champ
                    </button>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {(draft.criteriaFields || []).map((f, idx) => (
                      <div key={`${f.key}-${idx}`} className="flex items-center justify-between gap-2 bg-[#F8FAF9] px-2.5 py-1.5 border border-[#ECF0ED]">
                        <span>{f.label} <em className="text-[#5B6F65]">({f.type})</em></span>
                        <button
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, criteriaFields: (prev.criteriaFields || []).filter((_, i) => i !== idx) }))}
                          className="text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Required Docs Builder */}
                <div className="pt-3 border-t border-[#ECF0ED] space-y-2">
                  <p className="font-semibold text-[#052014]">
                    Pièces justificatives ({(draft.requiredDocs || []).length})
                  </p>
                  <div className="flex gap-2">
                    <input value={newDocLabel} onChange={(e) => setNewDocLabel(e.target.value)} placeholder="Libellé de la pièce…" className="flex-1 border border-[#C2CCC5] px-2.5 py-1.5 rounded-sm" />
                    <button type="button" onClick={addRequiredDoc} className="px-3 py-1.5 border border-[#052014] text-[#052014] font-semibold rounded-sm cursor-pointer">
                      + Pièce
                    </button>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {(draft.requiredDocs || []).map((d, idx) => (
                      <div key={d.id} className="flex items-center justify-between gap-2 bg-[#F8FAF9] px-2.5 py-1.5 border border-[#ECF0ED]">
                        <span>{d.label}</span>
                        <button
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, requiredDocs: (prev.requiredDocs || []).filter((_, i) => i !== idx) }))}
                          className="text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#052014] text-white font-semibold rounded-sm hover:bg-[#0E6F40] disabled:opacity-50 cursor-pointer">
                    <Save className="w-3.5 h-3.5" />
                    {busy ? 'Enregistrement…' : 'Enregistrer la démarche'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {subTab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSaveDepartment} className="lg:col-span-5 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-3 text-xs">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#B84600]" />
              Créer une direction ou un service
            </h4>
            <div>
              <label className="block font-semibold mb-1">Ministère de tutelle *</label>
              <select value={deptMinId} onChange={(e) => setDeptMinId(e.target.value)} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm">
                {ministries.map((m) => <option key={m.id} value={m.id}>{m.acronym} — {m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Nom de la direction / service *</label>
              <input required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Ex. Direction Générale des Impôts" className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Sigle *</label>
                <input required value={deptAcronym} onChange={(e) => setDeptAcronym(e.target.value)} placeholder="Ex. DGI" className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Région</label>
                <input value={deptRegion} onChange={(e) => setDeptRegion(e.target.value)} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Responsable (optionnel)</label>
              <input value={deptHead} onChange={(e) => setDeptHead(e.target.value)} className="w-full border border-[#C2CCC5] px-2.5 py-2 rounded-sm" />
            </div>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#052014] text-white font-semibold rounded-sm hover:bg-[#0E6F40] cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              Enregistrer
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-3">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014]">
              Directions & services enregistrés ({departments.length})
            </h4>
            {departments.length === 0 ? (
              <p className="text-xs text-[#5B6F65]">Aucune direction personnalisée ajoutée pour le moment.</p>
            ) : (
              <div className="divide-y divide-[#ECF0ED]">
                {departments.map((d) => {
                  const min = ministries.find((m) => m.id === d.ministryId);
                  return (
                    <div key={d.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#052014]">
                          {d.acronym} — {d.name}
                        </p>
                        <p className="text-[#5B6F65]">
                          {min?.acronym || d.ministryId} · {d.region}
                          {d.headName ? ` · Resp. : ${d.headName}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDepartmentApi(ctx, d.id);
                          await load();
                        }}
                        className="p-1.5 text-[#991B1B] hover:bg-[#FEE2E2]/50 rounded-sm cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
