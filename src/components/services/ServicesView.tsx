import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckSquare,
  Copy,
  Flag,
  History,
  Layers,
  MessageSquareText,
  Printer,
  RotateCcw,
  Scale,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  Ministry,
  Procedure,
  ReliabilityStatus,
  ServiceCategory,
} from '../../types/domain';
import { ReliabilityLabel } from '../ui/Shared';
import { PublicActsSection } from './PublicActsSection';
import { NationalCatalogView } from '../catalog/NationalCatalogView';

const DEFAULT_PUBLIC_CTX: ActiveSessionContext = {
  userName: 'Citoyen visiteur',
  role: 'citoyen',
  ministryId: 'public',
  clearanceLabel: 'Accès public',
  authenticated: false,
  authMethod: 'workspace_profile',
};

interface ServicesViewProps {
  ctx?: ActiveSessionContext;
  categories: ServiceCategory[];
  ministries: Ministry[];
  procedures: Procedure[];
  initialQuery?: string;
  initialCategoryId?: string;
  initialSelectedId?: string | null;
  initialTab?: 'national' | 'catalogue' | 'favoris' | 'historique' | 'textes' | null;
  initialDocId?: string | null;
  onConsumeInitialTab?: () => void;
  onConsumeInitialDoc?: () => void;
  onClearSelection?: () => void;
  onAskAboutProcedure: (question: string) => void;
  onReportProcedure: (proc: Procedure) => void;
  onStartApplication?: (procedureId: string) => void;
}

const FAV_KEY = 'gov360_fav_procedures';
const HIST_KEY = 'gov360_hist_procedures';
const CHECK_KEY = 'gov360_checklist_state';

export function ServicesView({
  ctx,
  categories,
  ministries,
  procedures,
  initialQuery = '',
  initialCategoryId = 'all',
  initialSelectedId = null,
  initialTab = null,
  initialDocId = null,
  onConsumeInitialTab,
  onConsumeInitialDoc,
  onClearSelection,
  onAskAboutProcedure,
  onReportProcedure,
  onStartApplication,
}: ServicesViewProps) {
  const [tab, setTab] = useState<'national' | 'catalogue' | 'favoris' | 'historique' | 'textes'>(
    initialTab || (initialSelectedId ? 'catalogue' : 'national')
  );
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(initialCategoryId || 'all');
  const [ministryId, setMinistryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReliabilityStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [copiedCode, setCopiedCode] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [history, setHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [checks, setChecks] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(CHECK_KEY) || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (initialCategoryId) setCategoryId(initialCategoryId);
  }, [initialCategoryId]);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
      setTab('catalogue');
      addToHistory(initialSelectedId);
    }
  }, [initialSelectedId]);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      if (initialTab === 'textes' || initialTab === 'national') setSelectedId(null);
      onConsumeInitialTab?.();
    }
  }, [initialTab]);

  const addToHistory = (id: string) => {
    setHistory((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 12);
      localStorage.setItem(HIST_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleDocCheck = (docId: string) => {
    setChecks((prev) => {
      const next = { ...prev, [docId]: !prev[docId] };
      localStorage.setItem(CHECK_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetProcedureChecks = (proc: Procedure) => {
    setChecks((prev) => {
      const next = { ...prev };
      for (const d of proc.requiredDocuments) {
        delete next[d.id];
      }
      localStorage.setItem(CHECK_KEY, JSON.stringify(next));
      return next;
    });
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    categoryId !== 'all' ||
    ministryId !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setCategoryId('all');
    setMinistryId('all');
    setStatusFilter('all');
  };

  const filtered = useMemo(() => {
    let list = procedures;
    if (tab === 'favoris') {
      list = list.filter((p) => favorites.includes(p.id));
    } else if (tab === 'historique') {
      list = history
        .map((id) => procedures.find((p) => p.id === id))
        .filter((x): x is Procedure => Boolean(x));
    }

    if (categoryId !== 'all') {
      list = list.filter((p) => p.categoryId === categoryId);
    }
    if (ministryId !== 'all') {
      list = list.filter(
        (p) =>
          p.ministryId === ministryId ||
          Boolean(p.coManagingMinistryIds?.includes(ministryId))
      );
    }
    if (statusFilter !== 'all') {
      list = list.filter((p) => p.reliabilityStatus === statusFilter);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const hay = `${p.title} ${p.summary} ${p.ministryName} ${p.competentService || ''} ${(p.coManagingMinistryNames || []).join(' ')} ${p.tags.join(' ')} ${p.requiredDocuments.map((d) => d.label).join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return list;
  }, [procedures, tab, favorites, history, categoryId, ministryId, statusFilter, query]);

  const selected = useMemo(
    () => procedures.find((p) => p.id === selectedId) || null,
    [procedures, selectedId]
  );

  const openProcedure = (id: string) => {
    setSelectedId(id);
    addToHistory(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  if (selected) {
    const isFav = favorites.includes(selected.id);
    const totalDocs = selected.requiredDocuments.length;
    const checkedCount = selected.requiredDocuments.filter((d) => checks[d.id]).length;
    const requiredTotal = selected.requiredDocuments.filter((d) => d.required).length;
    const requiredChecked = selected.requiredDocuments.filter(
      (d) => d.required && checks[d.id]
    ).length;
    const progressPct = totalDocs > 0 ? Math.round((checkedCount / totalDocs) * 100) : 0;
    const cat = categories.find((c) => c.id === selected.categoryId);

    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 animate-gov-in">
        <div className="print-only mb-6 pb-4 border-b border-[#0B3D26]">
          <p className="text-xs font-semibold text-[#0B3D26]">
            ADS GOV360 — Fiche officielle de démarche administrative
          </p>
          <p className="text-[11px] text-[#41544A]">
            République du Niger · Une solution conçue par ADS ONEHUB · Les tarifs et délais indicatifs sont confirmés par le service compétent.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            onClearSelection?.();
          }}
          className="no-print inline-flex items-center gap-2 text-xs font-semibold text-[#41544A] hover:text-[#0B3D26] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Retour au catalogue des démarches
        </button>

        <div className="bg-white border border-[#DCE4DF] shadow-[0_1px_2px_rgba(11,61,38,0.04)] p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 pb-7 border-b border-[#DCE4DF]">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6F65]">
                <button
                  type="button"
                  onClick={() => void handleCopyCode(selected.code)}
                  title="Copier la référence"
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-[#C24A00] hover:text-[#0B3D26] cursor-pointer"
                >
                  {selected.code}
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-[#0E8A4E]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
                <span aria-hidden="true">·</span>
                <span>{cat?.label || 'Démarche'}</span>
                <span aria-hidden="true">·</span>
                <span>Dernière vérification : {selected.lastVerifiedAt}</span>
              </div>
              <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26] leading-tight">
                {selected.title}
              </h1>
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0B3D26]">{selected.ministryName}</p>
                {selected.competentService && (
                  <p className="text-xs text-[#C24A00] font-medium">
                    Service compétent : {selected.competentService}
                  </p>
                )}
                {selected.coManagingMinistryNames && selected.coManagingMinistryNames.length > 0 && (
                  <p className="text-xs text-[#5C6F65]">
                    Co-gestion : {selected.coManagingMinistryNames.join(' · ')}
                  </p>
                )}
              </div>
              <div className="pt-1">
                <ReliabilityLabel status={selected.reliabilityStatus} />
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#C5D1C9] text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimer
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(selected.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#C5D1C9] text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm transition-colors cursor-pointer"
              >
                {isFav ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#0E8A4E]" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                {isFav ? 'Enregistrée' : 'Favori'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskAboutProcedure(
                    `Explique-moi étape par étape la démarche : "${selected.title}". Quelles sont les pièces à préparer ?`
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#0B3D26] text-[#0B3D26] hover:bg-[#F7FAF8] rounded-sm transition-colors cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Guide IA
              </button>
              {onStartApplication && (
                <button
                  type="button"
                  onClick={() => onStartApplication(selected.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0E8A4E] text-white hover:bg-[#0A6F3E] rounded-sm transition-colors cursor-pointer"
                >
                  Déposer une demande
                </button>
              )}
            </div>
          </div>

          <p className="mt-6 text-sm text-[#24362D] leading-relaxed max-w-3xl">
            {selected.summary}
          </p>

          <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8 p-6 bg-[#F7FAF8] border border-[#DCE4DF]">
            <div>
              <dt className="text-xs text-[#5C6F65]">Coût officiel vérifié</dt>
              <dd className="text-sm font-semibold text-[#0B3D26] mt-1">{selected.costLabel}</dd>
              <dd className="text-[11px] text-[#92400E] mt-1">
                Non confirmé officiellement
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5C6F65]">Délai annoncé</dt>
              <dd className="text-sm font-semibold text-[#0B3D26] mt-1">{selected.delayLabel}</dd>
              <dd className="text-[11px] text-[#92400E] mt-1">
                À vérifier au guichet
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5C6F65]">Service compétent</dt>
              <dd className="text-sm text-[#0B3D26] mt-1">{selected.address}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#5C6F65]">Contacts & références</dt>
              <dd className="text-sm text-[#0B3D26] mt-1">
                {selected.contact}
                {selected.documentRefs.length > 0 && (
                  <span className="block font-mono text-xs text-[#C24A00] mt-1">
                    Réf. {selected.documentRefs.join(', ')}
                  </span>
                )}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-10">
            <div className="lg:col-span-7 space-y-10">
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#DCE4DF]">
                  Conditions d&apos;éligibilité
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-[#24362D]">
                  {selected.eligibility.map((item, i) => (
                    <li key={i} className="flex items-start gap-3 leading-relaxed">
                      <span className="font-mono text-xs text-[#E05A00] mt-1 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#DCE4DF]">
                  Parcours étape par étape
                </h2>
                <ol className="mt-4 divide-y divide-[#EEF3F0]">
                  {selected.steps.map((step) => (
                    <li key={step.order} className="py-4 flex items-start gap-4">
                      <span className="font-mono tabular-nums text-sm font-medium text-[#0B3D26] bg-[#EEF3F0] w-8 h-8 flex items-center justify-center rounded-sm shrink-0">
                        {step.order}
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0B3D26] font-sans">
                          {step.title}
                        </h3>
                        <p className="text-sm text-[#41544A] mt-1 leading-relaxed">
                          {step.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <aside className="lg:col-span-5">
              <div className="bg-[#FFFFFF] border border-[#DCE4DF] p-6 sticky top-24">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#DCE4DF]">
                  <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                    Préparer mon dossier
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#0E8A4E]">
                    {progressPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#5C6F65] mt-3">
                  <span>
                    {requiredChecked}/{requiredTotal} obligatoire(s) · {checkedCount}/{totalDocs} au total
                  </span>
                  {checkedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => resetProcedureChecks(selected)}
                      className="no-print inline-flex items-center gap-1 text-[11px] hover:text-[#0B3D26] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Réinitialiser
                    </button>
                  )}
                </div>

                <div className="w-full h-1.5 bg-[#EEF3F0] mt-2.5 overflow-hidden">
                  <div
                    className="h-full bg-[#0E8A4E] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <ul className="mt-5 divide-y divide-[#EEF3F0]">
                  {selected.requiredDocuments.map((doc) => {
                    const checked = Boolean(checks[doc.id]);
                    return (
                      <li key={doc.id} className="py-3">
                        <button
                          type="button"
                          onClick={() => toggleDocCheck(doc.id)}
                          className="w-full flex items-start gap-3 text-left cursor-pointer group min-h-[40px]"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#0E8A4E] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-[#5C6F65] group-hover:text-[#0B3D26] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p
                              className={`text-sm leading-snug ${
                                checked
                                  ? 'line-through text-[#5C6F65]'
                                  : 'text-[#0B3D26] font-medium'
                              }`}
                            >
                              {doc.label}
                              {!doc.required && (
                                <span className="ml-1.5 text-xs font-normal text-[#5C6F65]">
                                  (selon situation)
                                </span>
                              )}
                            </p>
                            {doc.notes && (
                              <p className="text-xs text-[#5C6F65] mt-1">{doc.notes}</p>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <div className="no-print mt-6 pt-4 border-t border-[#DCE4DF] flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => onReportProcedure(selected)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#41544A] hover:text-[#991B1B] border border-[#DCE4DF] rounded-sm transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Signaler une information obsolète ou erronée
                  </button>
                  <p className="text-[11px] text-[#5C6F65] leading-relaxed">
                    Progression enregistrée localement. Cette version n&apos;émet pas de documents
                    officiels et ne collecte aucun paiement.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-gov-in">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-7 border-b border-[#DCE2DE]">
        <div className="space-y-2.5 max-w-2xl">
          <div className="gov-masthead-accent mb-3" aria-hidden="true" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
            Module B · Priorité citoyenne
          </p>
          <h1 className="font-serif-display text-3xl sm:text-[42px] font-semibold text-[#052014] leading-[1.08] tracking-[-0.015em]">
            ADS GOV360 Services
          </h1>
          <p className="text-sm text-[#3F5349] leading-relaxed">
            Référentiel intégré couvrant {categories.length} domaines administratifs nationaux.
            Consultez les pièces requises, délais indicatifs et conditions de dépôt en ligne.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm shrink-0 gap-0.5">
          <button
            type="button"
            onClick={() => setTab('national')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'national'
                ? 'bg-[#0E6F40] text-white shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Catalogue national
            <span className="font-mono text-[10px] opacity-85 ml-0.5 tabular-nums">49</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('catalogue')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-all whitespace-nowrap cursor-pointer ${
              tab === 'catalogue'
                ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            Guides &amp; fiches <span className="font-mono text-[10px] opacity-65 ml-1 tabular-nums">{procedures.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('textes')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'textes'
                ? 'bg-[#052014] text-white shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            Textes &amp; Actes officiels
          </button>
          <button
            type="button"
            onClick={() => setTab('favoris')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'favoris'
                ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Favoris <span className="font-mono text-[10px] opacity-65 tabular-nums">{favorites.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('historique')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'historique'
                ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                : 'text-[#3F5349] hover:text-[#052014]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Historique
          </button>
        </div>
      </div>

      {tab === 'national' ? (
        <NationalCatalogView
          ctx={ctx || DEFAULT_PUBLIC_CTX}
          ministries={ministries}
          initialQuery={query}
          onStartApplication={(typeId) => onStartApplication?.(typeId)}
          onAskAssistant={onAskAboutProcedure}
        />
      ) : tab === 'textes' ? (
        <PublicActsSection
          ministries={ministries}
          initialDocId={initialDocId}
          onConsumeInitialDoc={onConsumeInitialDoc}
          onAskAssistant={onAskAboutProcedure}
        />
      ) : (
        <>
      {/* Recherche & filtres */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-[#5C6F65] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Recherche instantanée par mot-clé, pièce ou démarche…"
              className="w-full bg-white border border-[#C5D1C9] pl-10 pr-9 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            />
            {query && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="md:col-span-3">
            <select
              aria-label="Filtrer par ministère"
              value={ministryId}
              onChange={(e) => setMinistryId(e.target.value)}
              className="w-full bg-white border border-[#C5D1C9] px-3 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            >
              <option value="all">Tous les ministères</option>
              {ministries.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.acronym} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              aria-label="Filtrer par domaine"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full bg-white border border-[#C5D1C9] px-3 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            >
              <option value="all">15 domaines</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              aria-label="Filtrer par statut de fiabilité"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReliabilityStatus)}
              className="w-full bg-white border border-[#C5D1C9] px-3 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            >
              <option value="all">Tous statuts</option>
              <option value="unverified_demo">Démo / à valider</option>
              <option value="outdated">À re-vérifier</option>
              <option value="official_verified">Officielle validée</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6F65]">
          <span>
            <strong className="font-mono tabular-nums text-[#0B3D26]">{filtered.length}</strong>{' '}
            résultat{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[#0B3D26] hover:text-[#C24A00] font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Réinitialiser les filtres
            </button>
          )}
        </div>
      </div>

      {/* Corps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3">
          <h2 className="text-xs font-semibold text-[#5C6F65] font-sans mb-3">
            Domaines administratifs (15)
          </h2>
          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            <button
              type="button"
              onClick={() => setCategoryId('all')}
              className={`px-3 py-2 text-left text-xs rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryId === 'all'
                  ? 'bg-[#0B3D26] text-white font-semibold'
                  : 'text-[#41544A] hover:bg-[#EEF3F0]'
              }`}
            >
              Tous les domaines ({procedures.length})
            </button>
            {categories.map((cat) => {
              const count = procedures.filter((p) => p.categoryId === cat.id).length;
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`px-3 py-2 text-left text-xs rounded-sm transition-colors flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B3D26] text-white font-semibold'
                      : 'text-[#41544A] hover:bg-[#EEF3F0]'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'text-[#FFD9BA]' : 'text-[#7D8F85]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="lg:col-span-9">
          {filtered.length === 0 ? (
            <div className="bg-white border border-[#DCE4DF] p-10 text-center space-y-3">
              <p className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                {tab === 'favoris'
                  ? 'Aucune démarche enregistrée en favori'
                  : tab === 'historique'
                  ? 'Aucune démarche consultée récemment'
                  : 'Aucune fiche disponible pour ces critères'}
              </p>
              <p className="text-sm text-[#41544A] max-w-md mx-auto">
                {tab === 'catalogue'
                  ? 'Ce domaine fait partie de la feuille de route documentaire. Réinitialisez les filtres ou interrogez l’assistant sur votre démarche.'
                  : 'Consultez le catalogue principal pour explorer les démarches disponibles.'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTab('catalogue');
                    resetFilters();
                  }}
                  className="px-4 py-2 text-xs font-semibold border border-[#C5D1C9] text-[#0B3D26] rounded-sm cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskAboutProcedure(
                      `Quelles informations sont disponibles concernant : ${
                        query || categories.find((c) => c.id === categoryId)?.label || 'cette démarche'
                      } ?`
                    )
                  }
                  className="px-4 py-2 text-xs font-semibold bg-[#0B3D26] text-white rounded-sm cursor-pointer"
                >
                  Demander à l&apos;assistant
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((proc) => {
                const isFav = favorites.includes(proc.id);
                const cat = categories.find((c) => c.id === proc.categoryId);
                const checkedCount = proc.requiredDocuments.filter((d) => checks[d.id]).length;
                const totalDocs = proc.requiredDocuments.length;
                return (
                  <article
                    key={proc.id}
                    className="bg-white border border-[#DCE4DF] p-6 flex flex-col justify-between hover:border-[#E05A00] transition-colors shadow-[0_1px_2px_rgba(11,61,38,0.03)]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs text-[#5C6F65]">
                          <span>{cat?.label}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{proc.code}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(proc.id)}
                          aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          className="text-[#5C6F65] hover:text-[#E05A00] cursor-pointer p-1 -m-1"
                        >
                          {isFav ? (
                            <BookmarkCheck className="w-4 h-4 text-[#0E8A4E]" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openProcedure(proc.id)}
                        className="text-left mt-3 cursor-pointer"
                      >
                        <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26] leading-snug hover:text-[#C24A00] transition-colors">
                          {proc.title}
                        </h3>
                      </button>

                      <div className="mt-2.5 space-y-1">
                        <p className="text-xs font-medium text-[#0B3D26]">{proc.ministryName}</p>
                        {proc.competentService && (
                          <p className="text-[11px] text-[#C24A00] font-medium leading-snug">
                            {proc.competentService}
                          </p>
                        )}
                        {proc.coManagingMinistryNames && proc.coManagingMinistryNames.length > 0 && (
                          <p className="text-[11px] text-[#5C6F65] leading-snug">
                            Co-gestion : {proc.coManagingMinistryNames.join(' · ')}
                          </p>
                        )}
                      </div>
                      <p className="text-sm text-[#41544A] mt-3 leading-relaxed line-clamp-3">
                        {proc.summary}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#EEF3F0] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ReliabilityLabel status={proc.reliabilityStatus} compact />
                        {checkedCount > 0 && (
                          <span className="font-mono tabular-nums text-[11px] text-[#0E8A4E]">
                            {checkedCount}/{totalDocs}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openProcedure(proc.id)}
                        className="text-xs font-semibold text-[#0B3D26] hover:text-[#C24A00] whitespace-nowrap cursor-pointer"
                      >
                        Voir la fiche →
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
}
