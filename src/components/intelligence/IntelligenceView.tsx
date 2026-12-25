import { useEffect, useState } from 'react';
import { Lock, Printer } from 'lucide-react';
import type {
  ActiveSessionContext,
  IntelligenceOverview,
  PeriodFilter,
} from '../../types/domain';
import { fetchIntelligenceOverview } from '../../lib/api';

interface IntelligenceViewProps {
  ctx: ActiveSessionContext;
}

const PERIOD_OPTIONS: { id: PeriodFilter; label: string }[] = [
  { id: 'all', label: 'Toutes périodes' },
  { id: '365d', label: '12 mois' },
  { id: '90d', label: '90 jours' },
  { id: '30d', label: '30 jours' },
];

export function IntelligenceView({ ctx }: IntelligenceViewProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [data, setData] = useState<IntelligenceOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchIntelligenceOverview(ctx, period)
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Accès non autorisé.')
      )
      .finally(() => setLoading(false));
  }, [ctx, period]);

  if (loading && !data) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-[#5C6F65]">
        Chargement des indicateurs décisionnels…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-14 animate-gov-in">
        <div className="bg-white border border-[#DCE4DF] p-10 max-w-2xl space-y-3">
          <Lock className="w-6 h-6 text-[#C24A00]" />
          <h1 className="font-serif-display text-3xl font-semibold text-[#0B3D26]">
            Accès restreint aux responsables habilités
          </h1>
          <p className="text-sm text-[#41544A] leading-relaxed">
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

  // Build SVG donut segments directly from real counts
  const ringColors: Record<string, string> = {
    official_verified: '#0E8A4E',
    unverified_demo: '#41544A',
    outdated: '#B45309',
    unavailable: '#991B1B',
  };
  let cumulative = 0;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-gov-in">
      <div className="print-only pb-4 border-b border-[#0B3D26]">
        <p className="text-sm font-semibold text-[#0B3D26]">
          ADS GOV360 Intelligence — Note de synthèse exécutive (environnement de démonstration)
        </p>
        <p className="text-xs text-[#41544A]">
          ADS ONEHUB · Période : {PERIOD_OPTIONS.find((p) => p.id === period)?.label} ·
          Données issues du référentiel actif.
        </p>
      </div>

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#DCE4DF]">
        <div>
          <p className="text-xs font-medium text-[#C24A00] mb-1.5">
            Module D · Aide à la décision & mémoire institutionnelle
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
            ADS GOV360 Intelligence
          </h1>
          <p className="text-sm text-[#41544A] mt-1.5">
            Tous les indicateurs ci-dessous sont calculés à partir des enregistrements réels
            du périmètre sélectionné — aucune statistique fictive injectée.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex bg-[#EEF3F0] p-1 rounded-sm">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap ${
                  period === p.id
                    ? 'bg-white text-[#0B3D26] shadow-[0_1px_2px_rgba(11,61,38,0.06)]'
                    : 'text-[#41544A] hover:text-[#0B3D26]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B3D26] text-white hover:bg-[#115235] text-xs font-semibold rounded-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Exporter PDF
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#DCE4DF] border border-[#DCE4DF]">
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Documents (période)</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B3D26] mt-2">
            {data.totals.documents}
          </p>
          <p className="text-xs text-[#0E8A4E] mt-1">
            {data.totals.publishedPublic} publié(s) au public
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">En attente validation</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#92400E] mt-2">
            {data.totals.pendingValidation}
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">Brouillons et révisions</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">À re-vérifier</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#991B1B] mt-2">
            {data.totals.outdatedItems}
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">Obsolescence détectée</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Signalements ouverts</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B3D26] mt-2">
            {data.totals.openReports}
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">
            {data.totals.confidentialProtected} protégé(s)
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Questions sans réponse</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B3D26] mt-2">
            {data.totals.unansweredCount}
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">Captées en session</p>
        </div>
      </div>

      {/* GRAPHIQUES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 bg-white border border-[#DCE4DF] p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#EEF3F0]">
            <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
              Couverture documentaire par ministère
            </h2>
            <span className="text-xs text-[#5C6F65]">Publiés / total</span>
          </div>

          <div className="space-y-4">
            {data.byMinistry.map((m) => (
              <div key={m.ministryId} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0B3D26]">
                    <span className="font-mono text-[#C24A00] mr-2">{m.acronym}</span>
                    {m.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#41544A] shrink-0">
                    {m.publishedDocs}/{m.totalDocs} ({m.coveragePct}%)
                  </span>
                </div>
                <div className="h-2.5 bg-[#EEF3F0] w-full flex overflow-hidden">
                  <div
                    className="bg-[#0B3D26] h-full transition-all duration-300"
                    style={{ width: `${(m.publishedDocs / maxDocs) * 100}%` }}
                  />
                  <div
                    className="bg-[#E05A00] h-full transition-all duration-300"
                    style={{ width: `${(m.pendingDocs / maxDocs) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-5 text-xs text-[#5C6F65] pt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0B3D26]" /> Publiés
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#E05A00]" /> En attente de validation
            </span>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DCE4DF] p-6 space-y-6">
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
            Fiabilité & classification
          </h2>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg width="132" height="132" viewBox="0 0 132 132" className="shrink-0">
              <circle
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke="#EEF3F0"
                strokeWidth="14"
              />
              {data.byReliability.map((item) => {
                if (item.count === 0) return null;
                const frac = item.count / totalRel;
                const dash = frac * circumference;
                const offset = -cumulative * circumference;
                cumulative += frac;
                return (
                  <circle
                    key={item.status}
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke={ringColors[item.status] || '#41544A'}
                    strokeWidth="14"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 66 66)"
                  />
                );
              })}
              <text
                x="66"
                y="63"
                textAnchor="middle"
                className="fill-[#0B3D26] font-mono text-lg font-medium"
              >
                {data.totals.documents + data.totals.procedures}
              </text>
              <text
                x="66"
                y="80"
                textAnchor="middle"
                className="fill-[#5C6F65] text-[10px]"
              >
                éléments
              </text>
            </svg>

            <div className="flex-1 w-full space-y-2.5 text-xs">
              {data.byReliability.map((item) => (
                <div key={item.status} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[#0B3D26]">
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: ringColors[item.status] || '#41544A' }}
                    />
                    {item.label}
                  </span>
                  <span className="font-mono tabular-nums text-[#41544A]">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#EEF3F0]">
            <h3 className="text-xs font-semibold text-[#5C6F65] font-sans mb-2.5">
              Répartition par classification
            </h3>
            <dl className="divide-y divide-[#EEF3F0] text-xs">
              {data.byClassification.map((c) => (
                <div key={c.level} className="py-2 flex justify-between">
                  <dt className="text-[#24362D]">{c.label}</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#0B3D26]">
                    {c.count}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>

      {/* QUESTIONS SANS RÉPONSE & SIGNALEMENTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="bg-white border border-[#DCE4DF] p-6">
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
            Questions sans réponse (Assistant IA)
          </h2>
          {data.unansweredQueries.length === 0 ? (
            <p className="text-xs text-[#5C6F65] py-6 leading-relaxed">
              Aucune question non couverte n&apos;a encore été enregistrée sur cette période.
              Les requêtes auxquelles l&apos;assistant répond « Information indisponible »
              apparaîtront automatiquement ici.
            </p>
          ) : (
            <ul className="divide-y divide-[#EEF3F0]">
              {data.unansweredQueries.map((uq) => (
                <li key={uq.id} className="py-3.5">
                  <p className="text-sm font-medium text-[#0B3D26]">{uq.question}</p>
                  <p className="text-[11px] font-mono text-[#5C6F65] mt-1 tabular-nums">
                    {uq.timestamp} · {uq.role} · {uq.language.toUpperCase()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-[#DCE4DF] p-6">
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
            Signalements ouverts
          </h2>
          {data.openReports.length === 0 ? (
            <p className="text-xs text-[#5C6F65] py-6">Aucun signalement ouvert sur cette période.</p>
          ) : (
            <ul className="divide-y divide-[#EEF3F0]">
              {data.openReports.map((rep) => (
                <li key={rep.id} className="py-3.5">
                  <p className="text-sm font-medium text-[#0B3D26]">{rep.targetTitle}</p>
                  <p className="text-xs text-[#41544A] mt-0.5">{rep.comment}</p>
                  <p className="text-[11px] font-mono text-[#5C6F65] mt-1 tabular-nums">
                    {rep.createdAt} · {rep.reason} · {rep.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* LACUNES DOCUMENTAIRES */}
      <section className="bg-white border border-[#DCE4DF] p-6">
        <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
          Informations manquantes et priorités d&apos;actualisation
        </h2>
        <div className="divide-y divide-[#EEF3F0]">
          {data.informationGaps.map((gap) => (
            <div
              key={gap.id}
              className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div>
                <p className="text-sm font-medium text-[#0B3D26]">{gap.issue}</p>
                <p className="text-xs text-[#5C6F65] mt-0.5">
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
