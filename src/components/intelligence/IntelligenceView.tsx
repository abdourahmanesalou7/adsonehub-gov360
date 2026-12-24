import { useEffect, useState } from 'react';
import { Lock, Printer } from 'lucide-react';
import type { ActiveSessionContext, IntelligenceOverview } from '../../types/domain';
import { fetchIntelligenceOverview } from '../../lib/api';

interface IntelligenceViewProps {
  ctx: ActiveSessionContext;
}

export function IntelligenceView({ ctx }: IntelligenceViewProps) {
  const [data, setData] = useState<IntelligenceOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchIntelligenceOverview(ctx)
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Accès non autorisé.')
      )
      .finally(() => setLoading(false));
  }, [ctx]);

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-[#64748B]">
        Chargement des indicateurs décisionnels…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-[#E2DCD0] p-10 max-w-2xl space-y-3">
          <Lock className="w-6 h-6 text-[#93713E]" />
          <h1 className="font-serif-display text-3xl font-semibold text-[#0B1F3A]">
            Accès restreint aux responsables habilités
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            {error ||
              "Utilisez la barre de simulation RBAC ci-dessus pour sélectionner un rôle « Chef de service validateur », « Administrateur ministériel », « Responsable décisionnel » ou « Superadministrateur »."}
          </p>
        </div>
      </div>
    );
  }

  const maxDocs = Math.max(1, ...data.byMinistry.map((m) => m.totalDocs));
  const totalRel = Math.max(
    1,
    data.byReliability.reduce((sum, item) => sum + item.count, 0)
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#E2DCD0]">
        <div>
          <p className="text-xs font-medium text-[#93713E] mb-1.5">
            Module D · Aide à la décision & mémoire institutionnelle
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
            ADS GOV360 Intelligence
          </h1>
          <p className="text-sm text-[#475569] mt-1.5">
            L&apos;intelligence artificielle synthétise et met en lumière les écarts documentaires ;
            la décision appartient exclusivement aux autorités compétentes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-[#F8F6F1] hover:bg-[#122B4F] text-xs font-semibold rounded-sm cursor-pointer shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          Imprimer / Exporter PDF
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2DCD0] border border-[#E2DCD0]">
        <div className="bg-white p-6">
          <p className="text-xs text-[#64748B]">Documents indexés (périmètre)</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B1F3A] mt-2">
            {data.totals.documents}
          </p>
          <p className="text-xs text-[#1F6E4A] mt-1">
            {data.totals.publishedPublic} publié(s) au public
          </p>
        </div>
        <div className="bg-white p-6">
          <p className="text-xs text-[#64748B]">En attente de validation</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#92400E] mt-2">
            {data.totals.pendingValidation}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Brouillons et révisions</p>
        </div>
        <div className="bg-white p-6">
          <p className="text-xs text-[#64748B]">Contenus à re-vérifier</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#991B1B] mt-2">
            {data.totals.outdatedItems}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Obsolescence détectée</p>
        </div>
        <div className="bg-white p-6">
          <p className="text-xs text-[#64748B]">Signalements ouverts</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B1F3A] mt-2">
            {data.totals.openReports}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {data.totals.confidentialProtected} doc(s) protégé(s)
          </p>
        </div>
      </div>

      {/* Graphiques épurés */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 bg-white border border-[#E2DCD0] p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#EFEBE1]">
            <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
              Couverture documentaire par ministère
            </h2>
            <span className="text-xs text-[#64748B]">Publiés / total</span>
          </div>

          <div className="space-y-4">
            {data.byMinistry.map((m) => (
              <div key={m.ministryId} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0B1F3A]">
                    <span className="font-mono text-[#93713E] mr-2">{m.acronym}</span>
                    {m.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#475569] shrink-0">
                    {m.publishedDocs}/{m.totalDocs} ({m.coveragePct}%)
                  </span>
                </div>
                <div className="h-2.5 bg-[#EFEBE1] w-full flex overflow-hidden">
                  <div
                    className="bg-[#0B1F3A] h-full"
                    style={{ width: `${(m.publishedDocs / maxDocs) * 100}%` }}
                  />
                  <div
                    className="bg-[#B08D57] h-full"
                    style={{ width: `${(m.pendingDocs / maxDocs) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-5 text-xs text-[#64748B] pt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0B1F3A]" /> Publiés
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#B08D57]" /> En attente de validation
            </span>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E2DCD0] p-6 space-y-6">
          <div>
            <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-[#EFEBE1]">
              Indice de fiabilité du corpus
            </h2>
            <div className="mt-4 space-y-3">
              {data.byReliability.map((item) => {
                const pct = Math.round((item.count / totalRel) * 100);
                const barColor =
                  item.status === 'official_verified'
                    ? 'bg-[#1F6E4A]'
                    : item.status === 'outdated'
                    ? 'bg-[#B45309]'
                    : item.status === 'unavailable'
                    ? 'bg-[#991B1B]'
                    : 'bg-[#475569]';
                return (
                  <div key={item.status} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#0B1F3A]">{item.label}</span>
                      <span className="font-mono tabular-nums text-[#64748B]">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-[#EFEBE1]">
                      <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#64748B] font-sans mb-3">
              Répartition par classification
            </h3>
            <dl className="divide-y divide-[#EFEBE1] text-xs">
              {data.byClassification.map((c) => (
                <div key={c.level} className="py-2 flex justify-between">
                  <dt className="text-[#334155]">{c.label}</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#0B1F3A]">
                    {c.count}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>

      {/* Lacunes documentaires détectées */}
      <section className="bg-white border border-[#E2DCD0] p-6">
        <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-[#EFEBE1]">
          Informations manquantes et priorités d&apos;actualisation
        </h2>
        <div className="divide-y divide-[#EFEBE1]">
          {data.informationGaps.map((gap) => (
            <div
              key={gap.id}
              className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div>
                <p className="text-sm font-medium text-[#0B1F3A]">{gap.issue}</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {gap.category} · {gap.ministryName}
                </p>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 ${
                  gap.priority === 'haute' ? 'text-[#991B1B]' : 'text-[#92400E]'
                }`}
              >
                Priorité {gap.priority}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
