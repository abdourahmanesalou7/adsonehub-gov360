import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  MessageSquareText,
  Scale,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { GovDocument, Ministry } from '../../types/domain';
import { buildPublicDocumentUrl, fetchPublicDocuments } from '../../lib/api';
import { ReliabilityLabel } from '../ui/Shared';

interface PublicActsSectionProps {
  ministries: Ministry[];
  initialDocId?: string | null;
  onConsumeInitialDoc?: () => void;
  onAskAssistant: (prompt: string) => void;
}

const DOC_TYPES: ('all' | GovDocument['docType'])[] = [
  'all',
  'Décret',
  'Arrêté',
  'Circulaire',
  'Guide',
  'Rapport',
  'Formulaire',
  'Note',
];

const DOC_TYPE_STYLE: Record<
  GovDocument['docType'],
  { bar: string; badge: string; softBg: string }
> = {
  Décret: {
    bar: 'bg-[#0B3D26]',
    badge: 'bg-[#0B3D26] text-white',
    softBg: 'bg-[#E6F4EC] text-[#0B3D26] border-[#0E8A4E]/30',
  },
  Arrêté: {
    bar: 'bg-[#E05A00]',
    badge: 'bg-[#E05A00] text-white',
    softBg: 'bg-[#FFF3E8] text-[#B84500] border-[#E05A00]/30',
  },
  Circulaire: {
    bar: 'bg-[#0E8A4E]',
    badge: 'bg-[#0E8A4E] text-white',
    softBg: 'bg-[#E8F6EE] text-[#0A6E3E] border-[#0E8A4E]/30',
  },
  Guide: {
    bar: 'bg-[#0B3D26]',
    badge: 'bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25',
    softBg: 'bg-[#F0F7F3] text-[#0B3D26] border-[#DCE4DF]',
  },
  Rapport: {
    bar: 'bg-[#3A4D43]',
    badge: 'bg-[#EEF3F0] text-[#283830] border border-[#C5D1C9]',
    softBg: 'bg-[#F2F6F3] text-[#283830] border-[#DCE4DF]',
  },
  Formulaire: {
    bar: 'bg-[#C24A00]',
    badge: 'bg-[#FFF3E8] text-[#B84500] border border-[#E05A00]/25',
    softBg: 'bg-[#FFF8F1] text-[#B84500] border-[#E05A00]/20',
  },
  Note: {
    bar: 'bg-[#41544A]',
    badge: 'bg-[#EEF3F0] text-[#41544A] border border-[#C5D1C9]',
    softBg: 'bg-[#F4F7F5] text-[#41544A] border-[#DCE4DF]',
  },
};

function formatDateFr(dateStr: string): string {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateStr || '—';
  const months = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
  ];
  const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${Number(m[3])} ${months[idx]} ${m[1]}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function PublicActsSection({
  ministries,
  initialDocId,
  onConsumeInitialDoc,
  onAskAssistant,
}: PublicActsSectionProps) {
  const [docs, setDocs] = useState<(GovDocument & { downloadUrl: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [docType, setDocType] = useState<'all' | GovDocument['docType']>('all');
  const [ministryId, setMinistryId] = useState('all');
  const [selectedDoc, setSelectedDoc] = useState<(GovDocument & { downloadUrl: string }) | null>(
    null
  );
  const [readerMode, setReaderMode] = useState<'pdf' | 'text'>('pdf');

  const openActReader = (doc: GovDocument & { downloadUrl: string }) => {
    setReaderMode(doc.originalPdf ? 'pdf' : 'text');
    setSelectedDoc(doc);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPublicDocuments()
      .then((res) => {
        if (!cancelled) {
          setDocs(res.documents);
          if (initialDocId) {
            const found = res.documents.find((d) => d.id === initialDocId);
            if (found) openActReader(found);
            onConsumeInitialDoc?.();
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Impossible de charger les textes officiels.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (initialDocId && docs.length > 0) {
      const found = docs.find((d) => d.id === initialDocId);
      if (found) {
        openActReader(found);
        onConsumeInitialDoc?.();
      }
    }
  }, [initialDocId, docs]);

  useEffect(() => {
    if (!selectedDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDoc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDoc]);

  const countsByType = useMemo(() => {
    const map: Record<string, number> = { all: docs.length };
    for (const d of docs) {
      map[d.docType] = (map[d.docType] || 0) + 1;
    }
    return map;
  }, [docs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      if (docType !== 'all' && d.docType !== docType) return false;
      if (ministryId !== 'all' && d.ministryId !== ministryId) return false;
      if (q) {
        const hay = `${d.title} ${d.summary} ${d.content} ${d.uid} ${d.sourceReference} ${d.docType} ${d.ministryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [docs, query, docType, ministryId]);

  const showFeatured = filtered.length > 0 && !query.trim() && docType === 'all' && ministryId === 'all';
  const featured = showFeatured ? filtered[0] : null;
  const gridDocs = showFeatured ? filtered.slice(1) : filtered;

  return (
    <div className="space-y-8 animate-gov-in">
      {/* Sovereign Journal Masthead */}
      <section className="relative overflow-hidden bg-[#0B3D26] text-white border border-[#0B3D26] rounded-sm">
        <div className="h-1.5 w-full grid grid-cols-3">
          <div className="bg-[#E05A00]" />
          <div className="bg-white" />
          <div className="bg-[#0E8A4E]" />
        </div>
        <div className="relative p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase text-[#FFD9BA]">
              <Scale className="w-3.5 h-3.5 text-[#F07218]" />
              Journal officiel numérique · Diffusion publique
            </div>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold leading-tight text-white">
              Textes, Décrets, Arrêtés &amp; Actes officiels publiés
            </h2>
            <p className="text-sm text-[#DCE9E2] leading-relaxed">
              Accédez librement aux textes réglementaires, arrêtés ministériels, circulaires et
              guides officiels validés et rendus publics par l&apos;administration nigérienne.
              Chaque acte est consultable en intégralité et téléchargeable au format PDF certifié.
            </p>
          </div>
          <div className="flex items-center gap-4 bg-white/10 backdrop-blur-sm border border-white/15 px-5 py-4 rounded-sm shrink-0">
            <img
              src="/assets/aistudio/image_6f3b22af.png"
              alt="République du Niger"
              className="w-12 h-9 object-contain"
            />
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-white leading-none">
                {docs.length}
              </p>
              <p className="text-[11px] text-[#DCE9E2] mt-1">
                Acte{docs.length > 1 ? 's' : ''} public{docs.length > 1 ? 's' : ''} publié
                {docs.length > 1 ? 's' : ''}
              </p>
              <p className="text-[10px] text-[#FFD9BA] flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3" />
                PDF intégral vérifiable
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-[#5C6F65] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un décret, arrêté, référence, mot-clé ou ministère…"
              className="w-full bg-white border border-[#C5D1C9] pl-10 pr-9 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            />
            {query && (
              <button
                type="button"
                aria-label="Effacer"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="md:col-span-4">
            <select
              aria-label="Filtrer par ministère émetteur"
              value={ministryId}
              onChange={(e) => setMinistryId(e.target.value)}
              className="w-full bg-white border border-[#C5D1C9] px-3 py-2.5 text-sm text-[#0B3D26] rounded-sm min-h-[44px]"
            >
              <option value="all">Tous les ministères émetteurs</option>
              {ministries.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.acronym} — {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Type filter chips */}
        <div className="flex flex-wrap gap-2">
          {DOC_TYPES.map((t) => {
            const count = countsByType[t] || 0;
            if (t !== 'all' && count === 0) return null;
            const active = docType === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setDocType(t)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm border transition-colors cursor-pointer inline-flex items-center gap-2 ${
                  active
                    ? 'bg-[#0B3D26] text-white border-[#0B3D26]'
                    : 'bg-white text-[#41544A] border-[#C5D1C9] hover:border-[#E05A00] hover:text-[#0B3D26]'
                }`}
              >
                <span>{t === 'all' ? 'Tous les actes' : t}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#FFD9BA]' : 'text-[#7D8F85]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading / Error / Empty */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-48 bg-white border border-[#DCE4DF] rounded-sm p-6 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="bg-[#FEF2F2] border border-[#DC2626]/25 p-5 rounded-sm text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="bg-white border border-[#DCE4DF] p-12 text-center rounded-sm space-y-2">
          <FileText className="w-8 h-8 text-[#9AA9A0] mx-auto" />
          <p className="font-serif-display text-xl text-[#0B3D26]">
            Aucun acte officiel ne correspond à votre recherche
          </p>
          <p className="text-xs text-[#5C6F65]">
            Modifiez vos critères ou réinitialisez les filtres pour parcourir l&apos;ensemble des
            publications publiques.
          </p>
        </div>
      )}

      {/* Featured Lead Act */}
      {!loading && !error && featured && (
        <article className="bg-white border border-[#DCE4DF] hover:border-[#E05A00] transition-colors rounded-sm overflow-hidden shadow-[0_6px_24px_rgba(11,61,38,0.05)]">
          <div className="h-1 grid grid-cols-3">
            <div className="bg-[#E05A00]" />
            <div className="bg-[#EEF3F0]" />
            <div className="bg-[#0E8A4E]" />
          </div>
          <div className="p-7 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span
                  className={`px-2.5 py-0.5 font-semibold uppercase tracking-wide text-[10px] rounded-sm ${DOC_TYPE_STYLE[featured.docType].badge}`}
                >
                  {featured.docType} · À la une
                </span>
                <span className="font-mono text-[#C24A00] font-semibold tabular-nums">
                  {featured.uid}
                </span>
                <span className="text-[#9AA9A0]">·</span>
                <span className="inline-flex items-center gap-1 text-[#5C6F65]">
                  <Calendar className="w-3.5 h-3.5 text-[#0E8A4E]" />
                  Publié le {formatDateFr(featured.publishedAt)}
                </span>
                <ReliabilityLabel status={featured.reliabilityStatus} />
              </div>

              <h3
                onClick={() => openActReader(featured)}
                className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors leading-snug cursor-pointer"
              >
                {featured.title}
              </h3>

              <p className="text-sm text-[#41544A] leading-relaxed">{featured.summary}</p>

              <p className="text-xs text-[#5C6F65] flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0B3D26]">
                  <Building2 className="w-3.5 h-3.5 text-[#0E8A4E]" />
                  {featured.ministryName}
                </span>
                {featured.originalPdf && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25 rounded-sm text-[10px] font-semibold">
                    <FileCheck2 className="w-3 h-3 text-[#0E8A4E]" />
                    PDF original intact · {featured.originalPdf.pageCount} p.
                  </span>
                )}
                {featured.sourceReference && (
                  <span className="text-[#5C6F65]">Réf. {featured.sourceReference}</span>
                )}
              </p>
            </div>

            <div className="lg:col-span-4 bg-[#F7FAF8] border border-[#DCE4DF] p-5 rounded-sm space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6F65]">
                Accès officiel
              </p>
              <button
                type="button"
                onClick={() => openActReader(featured)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {featured.originalPdf ? 'Consulter le PDF original' : 'Lire le texte intégral'}
              </button>
              <a
                href={buildPublicDocumentUrl(featured.id, true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#E05A00] hover:bg-[#C24A00] text-white text-xs font-semibold rounded-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Télécharger le PDF officiel
              </a>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <a
                  href={buildPublicDocumentUrl(featured.id, false)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white border border-[#C5D1C9] hover:border-[#0B3D26] text-[#0B3D26] text-[11px] font-semibold rounded-sm transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  Aperçu PDF
                </a>
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(
                      `Explique-moi et résume l'acte officiel « ${featured.title} » (${featured.uid}).`
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white border border-[#C5D1C9] hover:border-[#E05A00] text-[#0B3D26] text-[11px] font-semibold rounded-sm transition-colors cursor-pointer"
                >
                  <MessageSquareText className="w-3 h-3 text-[#E05A00]" />
                  Assistant
                </button>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Editorial Grid */}
      {!loading && !error && gridDocs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {gridDocs.map((doc) => {
            const st = DOC_TYPE_STYLE[doc.docType];
            return (
              <article
                key={doc.id}
                className="group bg-white border border-[#DCE4DF] hover:border-[#E05A00] rounded-sm overflow-hidden flex flex-col justify-between transition-all shadow-[0_2px_10px_rgba(11,61,38,0.03)] hover:shadow-[0_10px_28px_rgba(11,61,38,0.08)]"
              >
                <div>
                  <div className={`h-1 w-full ${st.bar}`} />
                  <div className="p-6 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 font-semibold uppercase tracking-wide text-[10px] rounded-sm ${st.badge}`}
                      >
                        {doc.docType}
                      </span>
                      <span className="font-mono text-[11px] text-[#C24A00] font-semibold tabular-nums">
                        {doc.uid} · v{doc.version}
                      </span>
                    </div>

                    <h3
                      onClick={() => openActReader(doc)}
                      className="font-serif-display text-xl font-semibold text-[#0B3D26] group-hover:text-[#E05A00] transition-colors leading-snug cursor-pointer"
                    >
                      {doc.title}
                    </h3>

                    <p className="text-xs sm:text-[13px] text-[#41544A] leading-relaxed line-clamp-3">
                      {doc.summary}
                    </p>

                    <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[#5C6F65]">
                      <span className="inline-flex items-center gap-1 font-medium text-[#0B3D26]">
                        <Building2 className="w-3 h-3 text-[#0E8A4E]" />
                        {doc.ministryName}
                      </span>
                      <span>Publié le {formatDateFr(doc.publishedAt)}</span>
                      {doc.originalPdf && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25 rounded-sm text-[10px] font-semibold">
                          <FileCheck2 className="w-3 h-3 text-[#0E8A4E]" />
                          PDF original · {doc.originalPdf.pageCount} p.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 bg-[#F7FAF8] border-t border-[#E6EDE8] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openActReader(doc)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {doc.originalPdf ? 'Consulter le PDF' : "Lire l'acte"}
                  </button>

                  <div className="flex items-center gap-2">
                    <a
                      href={buildPublicDocumentUrl(doc.id, false)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#C5D1C9] hover:border-[#0B3D26] text-[11px] font-semibold text-[#0B3D26] rounded-sm transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Aperçu
                    </a>
                    <a
                      href={buildPublicDocumentUrl(doc.id, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-[11px] font-semibold rounded-sm transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      PDF
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sovereign Full-Text Reader Modal */}
      {selectedDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#062819]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={selectedDoc.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedDoc(null);
          }}
        >
          <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-sm shadow-2xl border border-[#DCE4DF] flex flex-col overflow-hidden animate-gov-in">
            <div className="h-1.5 grid grid-cols-3 shrink-0">
              <div className="bg-[#E05A00]" />
              <div className="bg-white" />
              <div className="bg-[#0E8A4E]" />
            </div>

            {/* Modal Header */}
            <header className="px-6 sm:px-8 py-5 border-b border-[#DCE4DF] bg-[#F7FAF8] flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`px-2 py-0.5 font-semibold uppercase tracking-wide text-[10px] rounded-sm ${DOC_TYPE_STYLE[selectedDoc.docType].badge}`}
                  >
                    {selectedDoc.docType} officiel
                  </span>
                  <span className="font-mono text-[#C24A00] font-semibold tabular-nums">
                    {selectedDoc.uid}
                  </span>
                  <ReliabilityLabel status={selectedDoc.reliabilityStatus} />
                </div>
                <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#0B3D26] leading-snug">
                  {selectedDoc.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Fermer la lecture"
                onClick={() => setSelectedDoc(null)}
                className="p-2 text-[#41544A] hover:text-[#0B3D26] hover:bg-white rounded-sm border border-transparent hover:border-[#DCE4DF] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            {/* View mode toggle bar */}
            {selectedDoc.originalPdf && (
              <div className="px-6 sm:px-8 py-2.5 bg-white border-b border-[#DCE4DF] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="inline-flex items-center gap-1 bg-[#EEF3F0] p-1 rounded-sm">
                  <button
                    type="button"
                    onClick={() => setReaderMode('pdf')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      readerMode === 'pdf'
                        ? 'bg-[#0B3D26] text-white'
                        : 'text-[#41544A] hover:text-[#0B3D26]'
                    }`}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    Document PDF officiel (intact)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderMode('text')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      readerMode === 'text'
                        ? 'bg-[#0B3D26] text-white'
                        : 'text-[#41544A] hover:text-[#0B3D26]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Résumé &amp; texte indexé
                  </button>
                </div>
                <span className="text-[11px] font-mono text-[#0E8A4E] font-medium">
                  Original non modifié · {selectedDoc.originalPdf.pageCount} page
                  {selectedDoc.originalPdf.pageCount > 1 ? 's' : ''} ·{' '}
                  {formatFileSize(selectedDoc.originalPdf.sizeBytes)}
                </span>
              </div>
            )}

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
              {selectedDoc.originalPdf && readerMode === 'pdf' ? (
                <div className="lg:col-span-8 bg-[#EEF3F0] flex flex-col min-h-[65vh]">
                  <iframe
                    src={buildPublicDocumentUrl(selectedDoc.id, false)}
                    title={selectedDoc.title}
                    className="w-full h-full min-h-[65vh] border-0 bg-[#EEF3F0]"
                  />
                </div>
              ) : (
                <article className="lg:col-span-8 p-6 sm:p-10 space-y-6 bg-white">
                  {selectedDoc.summary && (
                    <div className="bg-[#FFF9F2] border-l-4 border-[#E05A00] px-5 py-4 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#C24A00]">
                        Objet &amp; synthèse officielle
                      </p>
                      <p className="text-sm text-[#2E241C] italic leading-relaxed">
                        {selectedDoc.summary}
                      </p>
                    </div>
                  )}

                  <div className="space-y-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B3D26] border-b border-[#DCE4DF] pb-2">
                      Texte intégral de l&apos;acte
                    </p>
                    <div className="space-y-4 text-[15px] leading-[1.85] text-[#15241C] font-serif-display">
                      {selectedDoc.content
                        .split(/\n+/)
                        .map((p) => p.trim())
                        .filter(Boolean)
                        .map((para, idx) => {
                          const isHeading =
                            /^(article|chapitre|titre|section|vu\s|considérant|décrète|arrête|annexe)\b/i.test(
                              para
                            ) && para.length < 110;
                          return (
                            <p
                              key={idx}
                              className={
                                isHeading
                                  ? 'font-semibold text-[#0B3D26] text-base pt-2'
                                  : 'text-[#1A2B22]'
                              }
                            >
                              {para}
                            </p>
                          );
                        })}
                    </div>
                  </div>
                </article>
              )}

              {/* Sidebar */}
              <aside className="lg:col-span-4 bg-[#F7FAF8] border-t lg:border-t-0 lg:border-l border-[#DCE4DF] p-6 space-y-6">
                <div className="flex items-center gap-3 pb-4 border-b border-[#DCE4DF]">
                  <img
                    src="/assets/aistudio/image_6f3b22af.png"
                    alt="République du Niger"
                    className="w-10 h-7 object-contain"
                  />
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#0B3D26] tracking-wide">
                      République du Niger
                    </p>
                    <p className="text-[10px] text-[#5C6F65]">Fraternité · Travail · Progrès</p>
                  </div>
                </div>

                <dl className="space-y-3 text-xs">
                  <div>
                    <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                      Ministère émetteur
                    </dt>
                    <dd className="font-semibold text-[#0B3D26] mt-0.5">
                      {selectedDoc.ministryName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                      Référence officielle
                    </dt>
                    <dd className="font-mono text-[#0B3D26] mt-0.5">
                      {selectedDoc.sourceReference || selectedDoc.uid}
                    </dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                        Publication
                      </dt>
                      <dd className="font-medium text-[#0B3D26] mt-0.5">
                        {formatDateFr(selectedDoc.publishedAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                        Version
                      </dt>
                      <dd className="font-mono text-[#0B3D26] mt-0.5">v{selectedDoc.version}</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                      Validation
                    </dt>
                    <dd className="font-medium text-[#0E8A4E] mt-0.5 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {selectedDoc.validatedBy || 'Publié officiellement'}
                    </dd>
                  </div>
                  {selectedDoc.originalPdf && (
                    <div className="pt-2 border-t border-[#DCE4DF]">
                      <dt className="text-[#5C6F65] text-[10px] uppercase tracking-wider">
                        Intégrité du fichier original
                      </dt>
                      <dd className="text-[11px] font-semibold text-[#0B3D26] mt-0.5">
                        {selectedDoc.originalPdf.pageCount} page
                        {selectedDoc.originalPdf.pageCount > 1 ? 's' : ''} ·{' '}
                        {formatFileSize(selectedDoc.originalPdf.sizeBytes)}
                      </dd>
                      <dd className="text-[10px] font-mono text-[#5C6F65] mt-0.5 break-all">
                        SHA-256 : {selectedDoc.originalPdf.sha256.slice(0, 24)}…
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="space-y-2.5 pt-2 border-t border-[#DCE4DF]">
                  <a
                    href={buildPublicDocumentUrl(selectedDoc.id, true)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#E05A00] hover:bg-[#C24A00] text-white text-xs font-semibold rounded-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    {selectedDoc.originalPdf
                      ? "Télécharger l'original PDF"
                      : 'Télécharger le PDF officiel'}
                  </a>
                  <a
                    href={buildPublicDocumentUrl(selectedDoc.id, false)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-[#C5D1C9] hover:border-[#0B3D26] text-[#0B3D26] text-xs font-semibold rounded-sm transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Ouvrir l&apos;aperçu PDF
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const prompt = `Résume-moi les points clés et obligations de « ${selectedDoc.title} » (${selectedDoc.uid}).`;
                      setSelectedDoc(null);
                      onAskAssistant(prompt);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm transition-colors cursor-pointer"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    Interroger l&apos;assistant sur cet acte
                  </button>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
