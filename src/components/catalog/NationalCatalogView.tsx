import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpenCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Copy,
  CreditCard,
  DoorOpen,
  FileBadge,
  FileCheck2,
  FileEdit,
  FileMinus2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Globe,
  Globe2,
  HardHat,
  Hash,
  HeartHandshake,
  Home,
  IdCard,
  Info,
  Landmark,
  LifeBuoy,
  MapPin,
  MessageSquareText,
  Plane,
  Receipt,
  RefreshCw,
  RotateCcw,
  Scale,
  School,
  Search,
  Shield,
  ShieldCheck,
  Stamp,
  Store,
  UserCheck,
  UserMinus,
  Users,
  UsersRound,
  Wallet,
  X,
  ArrowLeftRight,
  GraduationCap,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationType,
  CatalogDomainKey,
  CatalogDomainMeta,
  Ministry,
  ProcedureKind,
} from '../../types/domain';
import { fetchNationalCatalog } from '../../lib/api';

interface NationalCatalogViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  initialQuery?: string;
  onStartApplication: (typeId: string) => void;
  onAskAssistant: (prompt: string) => void;
}

const KIND_LABELS: Record<ProcedureKind, string> = {
  delivrance: 'Délivrance',
  renouvellement: 'Renouvellement',
  duplicata: 'Duplicata',
  declaration: 'Déclaration',
  paiement: 'Paiement / Avis',
  autorisation: 'Autorisation',
  inscription: 'Inscription',
  reclamation: 'Réclamation / Assistance',
};

const ICON_MAP: Record<string, typeof FileText> = {
  Globe,
  Globe2,
  RefreshCw,
  Plane,
  FileText,
  Scale,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  CreditCard,
  Copy,
  FilePlus2,
  Users,
  FileMinus2,
  Home,
  Stamp,
  FileCheck2,
  UsersRound,
  FileWarning,
  Hash,
  BadgeCheck,
  Receipt,
  Wallet,
  AlertCircle,
  FileSpreadsheet,
  Award,
  BookOpenCheck,
  School,
  Landmark,
  ClipboardList,
  FileEdit,
  Building2,
  IdCard,
  Store,
  DoorOpen,
  MapPin,
  FileBadge,
  HardHat,
  Compass,
  ArrowLeftRight,
  UserCheck,
  Clock,
  HeartHandshake,
  UserMinus,
  Shield,
  LifeBuoy,
};

function getProcedureIcon(key?: string) {
  return (key && ICON_MAP[key]) || FileText;
}

export function NationalCatalogView({
  ctx,
  ministries,
  initialQuery = '',
  onStartApplication,
  onAskAssistant,
}: NationalCatalogViewProps) {
  const [domains, setDomains] = useState<CatalogDomainMeta[]>([]);
  const [procedures, setProcedures] = useState<ApplicationType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState(initialQuery);
  const [domainFilter, setDomainFilter] = useState<'all' | CatalogDomainKey>('all');
  const [ministryFilter, setMinistryFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<'all' | ProcedureKind>('all');
  const [selected, setSelected] = useState<ApplicationType | null>(null);

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchNationalCatalog(ctx, false)
      .then((res) => {
        if (!active) return;
        setDomains(res.domains);
        setProcedures(res.procedures);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Catalogue national indisponible.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ctx]);

  const hasFilters =
    query.trim().length > 0 ||
    domainFilter !== 'all' ||
    ministryFilter !== 'all' ||
    kindFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setDomainFilter('all');
    setMinistryFilter('all');
    setKindFilter('all');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return procedures.filter((p) => {
      if (domainFilter !== 'all' && p.domainKey !== domainFilter) return false;
      if (
        ministryFilter !== 'all' &&
        p.ministryId !== ministryFilter &&
        !p.coManagingMinistryIds?.includes(ministryFilter)
      ) {
        return false;
      }
      if (kindFilter !== 'all' && p.procedureKind !== kindFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.shortTitle} ${p.code} ${p.description} ${p.ministryName} ${p.competentService || ''} ${p.requiredDocs.map((d) => d.label).join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [procedures, query, domainFilter, ministryFilter, kindFilter]);

  const popularList = useMemo(
    () => procedures.filter((p) => p.popular).slice(0, 6),
    [procedures]
  );

  const recentList = useMemo(
    () => procedures.filter((p) => p.recentlyAdded).slice(0, 6),
    [procedures]
  );

  const domainCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of procedures) {
      if (p.domainKey) map.set(p.domainKey, (map.get(p.domainKey) || 0) + 1);
    }
    return map;
  }, [procedures]);

  const renderCard = (proc: ApplicationType) => {
    const Icon = getProcedureIcon(proc.iconKey);
    const domain = domains.find((d) => d.key === proc.domainKey);
    const min = ministries.find((m) => m.id === proc.ministryId);
    const feeText = proc.feeConfirmed && proc.demoFeeAmountXof > 0
      ? `${proc.demoFeeAmountXof.toLocaleString('fr-FR')} FCFA`
      : 'À confirmer';

    return (
      <article
        key={proc.id}
        className="group bg-white border border-[#DCE2DE] hover:border-[#0B3D26]/45 transition-colors rounded-sm p-5 flex flex-col justify-between gap-4"
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <span className="w-9 h-9 rounded-sm bg-[#F3F7F4] border border-[#DCE2DE] flex items-center justify-center text-[#0B3D26] shrink-0">
              <Icon className="w-4 h-4" />
            </span>
            <span className="text-[10px] font-mono text-[#7D8F85] pt-1">
              {proc.code}
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] text-[#B84600] font-medium">
              {domain?.shortLabel || 'Service public'}
              {proc.procedureKind ? ` · ${KIND_LABELS[proc.procedureKind]}` : ''}
            </p>
            <h3 className="font-serif-display text-xl font-semibold text-[#052014] leading-snug group-hover:text-[#0E6F40] transition-colors">
              {proc.title}
            </h3>
          </div>

          <p className="text-xs text-[#4F6359] leading-relaxed line-clamp-2">
            {proc.description}
          </p>

          <p className="text-[11px] text-[#5B6F65] pt-1">
            <span className="font-semibold text-[#052014]">{min?.acronym || 'Administration'}</span>
            {proc.competentService ? ` · ${proc.competentService}` : ''}
          </p>
        </div>

        <div className="pt-3 border-t border-[#ECF0ED] flex items-center justify-between gap-2 text-xs">
          <span className="text-[11px] text-[#5B6F65] tabular-nums">
            Frais : <strong className="text-[#052014]">{feeText}</strong>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelected(proc)}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#3F5349] hover:text-[#052014] cursor-pointer"
            >
              Détails
            </button>
            <button
              type="button"
              onClick={() => onStartApplication(proc.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#052014] text-white text-[11px] font-semibold rounded-sm hover:bg-[#0E6F40] transition-colors cursor-pointer"
            >
              Déposer
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#5B6F65]">
        Chargement du Catalogue national des démarches administratives…
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[#FEE2E2]/60 border border-[#991B1B]/30 p-5 text-sm text-[#991B1B] rounded-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Smart Search */}
      <div className="bg-white border border-[#DCE2DE] p-6 sm:p-8 rounded-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
              Guichet unique numérique · République du Niger
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#052014] leading-tight">
              Catalogue national des démarches administratives
            </h2>
            <p className="text-sm text-[#4F6359]">
              {procedures.length} démarches organisées en {domains.length} domaines publics.
              Les tarifs, délais et pièces non confirmés sont explicitement signalés « à confirmer auprès de l’administration compétente ».
            </p>
          </div>
          <div className="text-left lg:text-right text-xs text-[#5B6F65] shrink-0">
            <p className="font-mono text-2xl font-semibold text-[#052014] tabular-nums">
              {procedures.length}
            </p>
            <p>démarches référencées</p>
          </div>
        </div>

        {/* Search & filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#5B6F65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un document, une démarche, un ministère…"
              className="w-full border border-[#C2CCC5] bg-[#FAFBFA] focus:bg-white pl-9 pr-3 py-2.5 text-sm rounded-sm outline-none focus:border-[#0B3D26]"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={ministryFilter}
              onChange={(e) => setMinistryFilter(e.target.value)}
              className="w-full border border-[#C2CCC5] bg-white px-3 py-2.5 text-sm rounded-sm outline-none focus:border-[#0B3D26]"
              aria-label="Filtrer par ministère"
            >
              <option value="all">Tous les ministères ({ministries.length})</option>
              {ministries.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.acronym} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'all' | ProcedureKind)}
              className="w-full border border-[#C2CCC5] bg-white px-3 py-2.5 text-sm rounded-sm outline-none focus:border-[#0B3D26]"
              aria-label="Filtrer par type de démarche"
            >
              <option value="all">Tous les types</option>
              {(Object.keys(KIND_LABELS) as ProcedureKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Domain Filter Strip A–H */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setDomainFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-sm border transition-colors cursor-pointer ${
              domainFilter === 'all'
                ? 'bg-[#052014] text-white border-[#052014]'
                : 'bg-white text-[#3F5349] border-[#DCE2DE] hover:border-[#0B3D26]'
            }`}
          >
            Toutes ({procedures.length})
          </button>
          {domains.map((dom) => {
            const active = domainFilter === dom.key;
            const count = domainCounts.get(dom.key) || 0;
            return (
              <button
                key={dom.key}
                type="button"
                onClick={() => setDomainFilter(dom.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#052014] text-white border-[#052014]'
                    : 'bg-white text-[#3F5349] border-[#DCE2DE] hover:border-[#0B3D26]'
                }`}
              >
                {dom.code}. {dom.shortLabel} ({count})
              </button>
            );
          })}
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#B84600] hover:underline cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3 h-3" />
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {/* Popular & Recently Added (when browsing without filters) */}
      {!hasFilters && (
        <>
          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#DCE2DE] pb-2.5">
              <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                Démarches les plus demandées
              </h3>
              <span className="text-xs text-[#5B6F65]">Accès direct au formulaire</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {popularList.map(renderCard)}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#DCE2DE] pb-2.5">
              <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                Récemment intégrées au catalogue national
              </h3>
              <span className="text-xs text-[#5B6F65]">Nouvelles pré-demandes</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentList.map(renderCard)}
            </div>
          </section>
        </>
      )}

      {/* Full filtered directory grouped or flat */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-[#DCE2DE] pb-2.5">
          <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
            {hasFilters
              ? `Résultats (${filtered.length})`
              : domainFilter === 'all'
              ? 'Répertoire complet par domaine'
              : domains.find((d) => d.key === domainFilter)?.label}
          </h3>
          <span className="text-xs text-[#5B6F65]">
            {filtered.length} fiche{filtered.length > 1 ? 's' : ''}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#DCE2DE] p-10 text-center space-y-3 rounded-sm">
            <p className="text-sm font-semibold text-[#052014]">
              Aucune démarche ne correspond à vos critères.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 text-xs font-semibold bg-[#052014] text-white rounded-sm cursor-pointer"
            >
              Afficher toutes les démarches
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(renderCard)}
          </div>
        )}
      </section>

      {/* Procedure Detail Drawer / Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#052014]/70 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="bg-white border border-[#DCE2DE] w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-sm shadow-2xl">
            <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECF0ED]">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono text-[#B84600]">
                    {selected.code} · {domains.find((d) => d.key === selected.domainKey)?.label}
                  </p>
                  <h3 className="font-serif-display text-3xl font-semibold text-[#052014] leading-tight">
                    {selected.title}
                  </h3>
                  <p className="text-xs text-[#3F5349]">
                    <strong>{selected.ministryName}</strong>
                    {selected.competentService ? ` · ${selected.competentService}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 text-[#5B6F65] hover:text-[#052014] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-[#3F5349] leading-relaxed">{selected.description}</p>

              {/* Honest Fee & Delay Transparency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAF9] border border-[#DCE2DE] p-4 rounded-sm text-xs">
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5B6F65]">
                    Frais officiels
                  </p>
                  <p className="font-semibold text-[#052014]">
                    {selected.feeConfirmed && selected.demoFeeAmountXof > 0
                      ? `${selected.demoFeeAmountXof.toLocaleString('fr-FR')} FCFA`
                      : "Information à confirmer auprès de l'administration compétente"}
                  </p>
                  <p className="text-[11px] text-[#5B6F65]">{selected.feeDisclaimer}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5B6F65]">
                    Délai indicatif
                  </p>
                  <p className="font-semibold text-[#052014]">
                    {selected.delayConfirmed
                      ? selected.indicativeDelayLabel
                      : "Information à confirmer auprès de l'administration compétente"}
                  </p>
                  <p className="text-[11px] text-[#5B6F65]">
                    Lieu de retrait / dépôt : {selected.pickupLocation}
                  </p>
                </div>
              </div>

              {/* Eligibility */}
              {selected.eligibilitySummary.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                    Conditions d&apos;éligibilité
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#3F5349]">
                    {selected.eligibilitySummary.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0E6F40] shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Required Documents */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                  Pièces justificatives ({selected.requiredDocs.length})
                </h4>
                <ul className="divide-y divide-[#ECF0ED] border border-[#DCE2DE] rounded-sm">
                  {selected.requiredDocs.map((doc) => (
                    <li key={doc.id} className="px-4 py-2.5 text-xs flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="font-medium text-[#052014]">{doc.label}</span>
                        {doc.notes && (
                          <p className="text-[11px] text-[#5B6F65] mt-0.5">{doc.notes}</p>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B84600]">
                        {doc.required ? 'Recommandée / requise' : 'Optionnelle'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Workflow steps when confirmed */}
              {selected.workflowSteps && selected.workflowSteps.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#052014]">
                    Circuit d&apos;instruction configuré
                  </h4>
                  <ol className="flex flex-wrap items-center gap-2 text-xs text-[#3F5349]">
                    {selected.workflowSteps.map((st, idx) => (
                      <li key={st.id} className="inline-flex items-center gap-1.5">
                        <span className="font-semibold text-[#052014]">
                          {st.order}. {st.ministryAcronym}
                        </span>
                        <span className="text-[#5B6F65]">({st.label})</span>
                        {idx < selected.workflowSteps!.length - 1 && (
                          <ArrowRight className="w-3 h-3 text-[#B84600]" />
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="flex items-start gap-2 text-[11px] text-[#5B6F65] bg-[#FAFBFA] border border-[#DCE2DE] p-3 rounded-sm">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B84600]" />
                <p>
                  Ce formulaire enregistre une <strong>pré-demande numérique</strong>. L’approbation
                  officielle et la délivrance définitive interviennent uniquement après vérification
                  par un agent habilité de l’administration compétente.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECF0ED]">
                <button
                  type="button"
                  onClick={() => {
                    onAskAssistant(
                      `Quelles sont les conditions, pièces et étapes pour la démarche « ${selected.title} » (${selected.ministryName}) ?`
                    );
                    setSelected(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#C2CCC5] text-xs font-semibold text-[#052014] rounded-sm hover:bg-[#F3F7F4] cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Poser une question à l&apos;Assistant
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selected.id;
                    setSelected(null);
                    onStartApplication(id);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#052014] text-white text-xs font-semibold rounded-sm hover:bg-[#0E6F40] transition-colors cursor-pointer"
                >
                  Démarrer la pré-demande
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
