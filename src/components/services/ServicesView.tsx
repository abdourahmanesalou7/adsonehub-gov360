import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckSquare,
  Flag,
  History,
  MessageSquareText,
  Search,
  Square,
} from 'lucide-react';
import type {
  Ministry,
  Procedure,
  ReliabilityStatus,
  ServiceCategory,
} from '../../types/domain';
import { ReliabilityLabel } from '../ui/Shared';

interface ServicesViewProps {
  categories: ServiceCategory[];
  ministries: Ministry[];
  procedures: Procedure[];
  initialQuery?: string;
  initialCategoryId?: string;
  initialSelectedId?: string | null;
  onClearSelection?: () => void;
  onAskAboutProcedure: (question: string) => void;
  onReportProcedure: (proc: Procedure) => void;
}

const FAV_KEY = 'gov360_fav_procedures';
const HIST_KEY = 'gov360_hist_procedures';
const CHECK_KEY = 'gov360_checklist_state';

export function ServicesView({
  categories,
  ministries,
  procedures,
  initialQuery = '',
  initialCategoryId = 'all',
  initialSelectedId = null,
  onClearSelection,
  onAskAboutProcedure,
  onReportProcedure,
}: ServicesViewProps) {
  const [tab, setTab] = useState<'catalogue' | 'favoris' | 'historique'>('catalogue');
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(initialCategoryId || 'all');
  const [ministryId, setMinistryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReliabilityStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);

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
      addToHistory(initialSelectedId);
    }
  }, [initialSelectedId]);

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
      list = list.filter((p) => p.ministryId === ministryId);
    }
    if (statusFilter !== 'all') {
      list = list.filter((p) => p.reliabilityStatus === statusFilter);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const hay = `${p.title} ${p.summary} ${p.ministryName} ${p.tags.join(' ')} ${p.requiredDocuments.map((d) => d.label).join(' ')}`.toLowerCase();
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

  if (selected) {
    const isFav = favorites.includes(selected.id);
    const totalDocs = selected.requiredDocuments.length;
    const checkedCount = selected.requiredDocuments.filter((d) => checks[d.id]).length;
    const progressPct = totalDocs > 0 ? Math.round((checkedCount / totalDocs) * 100) : 0;
    const cat = categories.find((c) => c.id === selected.categoryId);

    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            onClearSelection?.();
          }}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] hover:text-[#0B1F3A] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Retour au catalogue des démarches
        </button>

        {/* En-tête fiche */}
        <div className="bg-white border border-[#E2DCD0] p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 pb-7 border-b border-[#E2DCD0]">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="font-mono tabular-nums text-[#93713E]">
                  {selected.code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{cat?.label || 'Démarche'}</span>
                <span aria-hidden="true">·</span>
                <span>Dernière vérification : {selected.lastVerifiedAt}</span>
              </div>
              <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A] leading-tight">
                {selected.title}
              </h1>
              <p className="text-sm font-medium text-[#475569]">{selected.ministryName}</p>
              <div className="pt-1">
                <ReliabilityLabel status={selected.reliabilityStatus} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => toggleFavorite(selected.id)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8F6F1] rounded-sm transition-colors cursor-pointer"
              >
                {isFav ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#1F6E4A]" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                {isFav ? 'Enregistrée' : 'Ajouter aux favoris'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskAboutProcedure(
                    `Explique-moi étape par étape la démarche : "${selected.title}". Quelles sont les pièces à préparer ?`
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0B1F3A] text-[#F8F6F1] hover:bg-[#122B4F] rounded-sm transition-colors cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Guide IA
              </button>
            </div>
          </div>

          <p className="mt-6 text-sm text-[#334155] leading-relaxed max-w-3xl">
            {selected.summary}
          </p>

          {/* Synthèse clé */}
          <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8 p-5 bg-[#F8F6F1] border border-[#E2DCD0]">
            <div>
              <dt className="text-xs text-[#64748B]">Coût officiel vérifié</dt>
              <dd className="text-sm font-semibold text-[#0B1F3A] mt-1">{selected.costLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Délai annoncé</dt>
              <dd className="text-sm font-semibold text-[#0B1F3A] mt-1">{selected.delayLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Service compétent</dt>
              <dd className="text-sm text-[#0B1F3A] mt-1">{selected.address}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Contacts & références</dt>
              <dd className="text-sm text-[#0B1F3A] mt-1">
                {selected.contact}
                {selected.documentRefs.length > 0 && (
                  <span className="block font-mono text-xs text-[#93713E] mt-1">
                    Réf. {selected.documentRefs.join(', ')}
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {/* Corps en deux colonnes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-10">
            <div className="lg:col-span-7 space-y-10">
              {/* Conditions */}
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-[#E2DCD0]">
                  Conditions d&apos;éligibilité
                </h2>
                <ul className="mt-4 space-y-2.5 text-sm text-[#334155]">
                  {selected.eligibility.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="font-mono text-xs text-[#B08D57] mt-1">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Étapes */}
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-[#E2DCD0]">
                  Étapes à suivre
                </h2>
                <ol className="mt-4 divide-y divide-[#EFEBE1]">
                  {selected.steps.map((step) => (
                    <li key={step.order} className="py-4 flex items-start gap-4">
                      <span className="font-mono tabular-nums text-sm font-medium text-[#0B1F3A] bg-[#EFEBE1] w-8 h-8 flex items-center justify-center rounded-sm shrink-0">
                        {step.order}
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0B1F3A] font-sans">
                          {step.title}
                        </h3>
                        <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                          {step.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Checklist interactive de préparation */}
            <aside className="lg:col-span-5">
              <div className="bg-[#FCFBF8] border border-[#E2DCD0] p-6 sticky top-24">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2DCD0]">
                  <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                    Préparer mon dossier
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-medium text-[#1F6E4A]">
                    {checkedCount}/{totalDocs}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-3">
                  Cochez les pièces rassemblées (sauvegardées localement sur votre appareil).
                </p>

                <div className="w-full h-1.5 bg-[#EFEBE1] mt-3 overflow-hidden">
                  <div
                    className="h-full bg-[#1F6E4A] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <ul className="mt-5 divide-y divide-[#EFEBE1]">
                  {selected.requiredDocuments.map((doc) => {
                    const checked = Boolean(checks[doc.id]);
                    return (
                      <li key={doc.id} className="py-3">
                        <button
                          type="button"
                          onClick={() => toggleDocCheck(doc.id)}
                          className="w-full flex items-start gap-3 text-left cursor-pointer group"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#1F6E4A] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-[#64748B] group-hover:text-[#0B1F3A] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p
                              className={`text-sm leading-snug ${
                                checked
                                  ? 'line-through text-[#64748B]'
                                  : 'text-[#0B1F3A] font-medium'
                              }`}
                            >
                              {doc.label}
                              {!doc.required && (
                                <span className="ml-1.5 text-xs font-normal text-[#64748B]">
                                  (selon situation)
                                </span>
                              )}
                            </p>
                            {doc.notes && (
                              <p className="text-xs text-[#64748B] mt-1">{doc.notes}</p>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-6 pt-4 border-t border-[#E2DCD0] flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => onReportProcedure(selected)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#991B1B] border border-[#E2DCD0] rounded-sm transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Signaler une information obsolète ou erronée
                  </button>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Cette version n&apos;émet pas de documents officiels et ne collecte aucun
                    paiement.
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
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* En-tête du module */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#E2DCD0]">
        <div>
          <p className="text-xs font-medium text-[#93713E] mb-1.5">
            Module B · Priorité citoyenne
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
            ADS GOV360 Services
          </h1>
          <p className="text-sm text-[#475569] mt-2 max-w-2xl">
            Catalogue démonstratif couvrant {categories.length} domaines administratifs.
            Chaque fiche distingue clairement son statut de vérification afin d&apos;éviter toute
            confusion avec des textes officiels non rattachés.
          </p>
        </div>

        {/* Onglets segmentés */}
        <div className="inline-flex items-center bg-[#EFEBE1] p-1 rounded-sm shrink-0">
          <button
            type="button"
            onClick={() => setTab('catalogue')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'catalogue'
                ? 'bg-white text-[#0B1F3A]'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            Catalogue ({procedures.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('favoris')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'favoris'
                ? 'bg-white text-[#0B1F3A]'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            <Bookmark className="w-3 h-3" />
            Favoris ({favorites.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('historique')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'historique'
                ? 'bg-white text-[#0B1F3A]'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            <History className="w-3 h-3" />
            Historique
          </button>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer par mot-clé, pièce ou démarche…"
            className="w-full bg-white border border-[#CBD5E1] pl-10 pr-3 py-2.5 text-sm text-[#0B1F3A] rounded-sm min-h-[42px]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            aria-label="Filtrer par ministère"
            value={ministryId}
            onChange={(e) => setMinistryId(e.target.value)}
            className="w-full bg-white border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#0B1F3A] rounded-sm min-h-[42px]"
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
            className="w-full bg-white border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#0B1F3A] rounded-sm min-h-[42px]"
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
            className="w-full bg-white border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#0B1F3A] rounded-sm min-h-[42px]"
          >
            <option value="all">Tous statuts</option>
            <option value="unverified_demo">Démo / à valider</option>
            <option value="outdated">À re-vérifier</option>
            <option value="official_verified">Officielle validée</option>
          </select>
        </div>
      </div>

      {/* Corps : 15 catégories + résultats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3">
          <h2 className="text-xs font-semibold text-[#64748B] font-sans mb-3">
            Domaines administratifs (15)
          </h2>
          <div className="flex flex-wrap lg:flex-col gap-1">
            <button
              type="button"
              onClick={() => setCategoryId('all')}
              className={`px-3 py-2 text-left text-xs rounded-sm transition-colors cursor-pointer ${
                categoryId === 'all'
                  ? 'bg-[#0B1F3A] text-[#F8F6F1] font-semibold'
                  : 'text-[#475569] hover:bg-[#EFEBE1]'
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
                  className={`px-3 py-2 text-left text-xs rounded-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-[#0B1F3A] text-[#F8F6F1] font-semibold'
                      : 'text-[#475569] hover:bg-[#EFEBE1]'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'text-[#E2D4BA]' : 'text-[#94A3B8]'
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
            <div className="bg-white border border-[#E2DCD0] p-10 text-center space-y-3">
              <p className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                {tab === 'favoris'
                  ? 'Aucune démarche enregistrée en favori'
                  : tab === 'historique'
                  ? 'Aucune démarche consultée récemment'
                  : 'Aucune fiche disponible pour ces critères'}
              </p>
              <p className="text-sm text-[#475569] max-w-md mx-auto">
                {tab === 'catalogue'
                  ? 'Ce domaine fait partie de la feuille de route documentaire. Vous pouvez réinitialiser les filtres ou interroger l’assistant sur votre besoin.'
                  : 'Consultez le catalogue principal pour explorer les démarches disponibles.'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTab('catalogue');
                    setCategoryId('all');
                    setMinistryId('all');
                    setStatusFilter('all');
                    setQuery('');
                  }}
                  className="px-4 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#0B1F3A] rounded-sm cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskAboutProcedure(
                      `Quelles informations sont disponibles concernant : ${query || categories.find((c) => c.id === categoryId)?.label || 'cette démarche'} ?`
                    )
                  }
                  className="px-4 py-2 text-xs font-semibold bg-[#0B1F3A] text-[#F8F6F1] rounded-sm cursor-pointer"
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
                return (
                  <article
                    key={proc.id}
                    className="bg-white border border-[#E2DCD0] p-6 flex flex-col justify-between hover:border-[#B08D57] transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs text-[#64748B]">
                          <span>{cat?.label}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{proc.code}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(proc.id)}
                          aria-label={
                            isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'
                          }
                          className="text-[#64748B] hover:text-[#B08D57] cursor-pointer"
                        >
                          {isFav ? (
                            <BookmarkCheck className="w-4 h-4 text-[#1F6E4A]" />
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
                        <h3 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] leading-snug hover:text-[#93713E] transition-colors">
                          {proc.title}
                        </h3>
                      </button>

                      <p className="text-xs text-[#475569] mt-2">{proc.ministryName}</p>
                      <p className="text-sm text-[#475569] mt-3 leading-relaxed line-clamp-3">
                        {proc.summary}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#EFEBE1] flex items-center justify-between gap-3">
                      <ReliabilityLabel status={proc.reliabilityStatus} compact />
                      <button
                        type="button"
                        onClick={() => openProcedure(proc.id)}
                        className="text-xs font-semibold text-[#0B1F3A] hover:text-[#93713E] whitespace-nowrap cursor-pointer"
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
    </div>
  );
}
