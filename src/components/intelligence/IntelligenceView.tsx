import { useEffect, useState } from 'react';
import { Globe2, Lock, Printer, Sparkles } from 'lucide-react';
import type {
  ActiveSessionContext,
  ExecutiveAiBrief,
  IntelligenceOverview,
  ObservatoryOverview,
  PeriodFilter,
} from '../../types/domain';
import {
  fetchIntelligenceOverview,
  fetchObservatoryOverview,
  generateExecutiveAiBrief,
} from '../../lib/api';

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
  const [brief, setBrief] = useState<ExecutiveAiBrief | null>(null);
  const [briefBusy, setBriefBusy] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [observatory, setObservatory] = useState<ObservatoryOverview | null>(null);

  const handleGenerateBrief = async () => {
    setBriefBusy(true);
    setBriefError(null);
    try {
      const res = await generateExecutiveAiBrief(ctx, period);
      setBrief(res.brief);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Synthèse exécutive IA momentanément indisponible.'
      );
    } finally {
      setBriefBusy(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchIntelligenceOverview(ctx, period)
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Accès non autorisé.')
      )
      .finally(() => setLoading(false));
    fetchObservatoryOverview()
      .then((obs) => setObservatory(obs))
      .catch(() => {});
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
              "Sélectionnez un rôle « Chef de service validateur », « Administrateur ministériel », « Responsable décisionnel » ou « Superadministrateur » dans l’espace d’habilitation ci-dessus."}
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
          ADS GOV360 Intelligence — Note de synthèse exécutive
        </p>
        <p className="text-xs text-[#41544A]">
          ADS ONEHUB · Période : {PERIOD_OPTIONS.find((p) => p.id === period)?.label} ·
          Données issues du référentiel actif.
        </p>
      </div>

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-7 border-b border-[#DCE2DE]">
        <div className="space-y-2.5 max-w-2xl">
          <div className="gov-masthead-accent mb-3" aria-hidden="true" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
            Module D · Aide à la décision &amp; mémoire institutionnelle
          </p>
          <h1 className="font-serif-display text-3xl sm:text-[42px] font-semibold text-[#052014] leading-[1.08] tracking-[-0.015em]">
            ADS GOV360 Intelligence
          </h1>
          <p className="text-sm text-[#3F5349] leading-relaxed">
            Tous les indicateurs ci-dessous sont calculés en temps réel à partir des
            enregistrements du périmètre ministériel sélectionné.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap transition-all ${
                  period === p.id
                    ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                    : 'text-[#3F5349] hover:text-[#052014]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={briefBusy}
            onClick={() => void handleGenerateBrief()}
            className="gov-btn-accent inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {briefBusy ? 'Rédaction IA…' : 'Note de synthèse IA'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="gov-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Exporter PDF
          </button>
        </div>
      </div>

      {/* NOTE DE SYNTHÈSE EXÉCUTIVE IA */}
      {briefError && (
        <div className="bg-[#FEF3C7]/70 border border-[#D97706]/30 text-[#92400E] px-4 py-3 text-xs">
          {briefError}
        </div>
      )}
      {brief && (
        <section className="bg-white border border-[#0B3D26]/20 overflow-hidden animate-gov-in">
          <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#EEF3F0]">
              <div>
                <p className="text-[11px] font-semibold text-[#C24A00] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Synthèse exécutive assistée par IA · Données vérifiées
                </p>
                <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                  Rapport de pilotage ministériel
                </h2>
              </div>
              <span className="font-mono text-[10px] text-[#5C6F65]">
                {brief.generatedAt} · {brief.modelUsed}
              </span>
            </div>
            <p className="text-sm text-[#24362D] leading-relaxed">{brief.executiveSummary}</p>
            <p className="text-xs text-[#0B3D26] bg-[#E6F4EC]/50 border border-[#0E8A4E]/20 px-4 py-2.5">
              <strong>Synthèse financière :</strong> {brief.financialSummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <p className="font-semibold text-[#0E8A4E] mb-2">Points forts constatés</p>
                <ul className="space-y-1.5 list-disc pl-4 text-[#24362D]">
                  {brief.keyStrengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-[#C24A00] mb-2">Points de vigilance</p>
                <ul className="space-y-1.5 list-disc pl-4 text-[#24362D]">
                  {brief.operationalBottlenecks.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
            {brief.actionPriorities.length > 0 && (
              <div className="pt-3 border-t border-[#EEF3F0]">
                <p className="text-xs font-semibold text-[#0B3D26] mb-2">Priorités d&apos;action</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {brief.actionPriorities.map((a, i) => (
                    <div key={i} className="bg-[#F7FAF8] border border-[#DCE4DF] p-3 text-xs">
                      <p className="font-semibold text-[#0B3D26]">{a.title}</p>
                      <p className="text-[11px] text-[#5C6F65] mt-1">
                        {a.owner} · {a.horizon}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* INDICATEURS NATIONAUX OPÉRATIONNELS & FINANCIERS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF]">
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Dossiers citoyens (période)</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B3D26] mt-2">
            {data.totals.applicationsTotal}
          </p>
          <p className="text-xs text-[#0E8A4E] mt-1">
            {data.totals.applicationsApproved} approuvé(s) · {data.totals.applicationsInProgress} en cours
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Taux d&apos;approbation</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0E8A4E] mt-2">
            {data.totals.approvalRatePct}%
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">
            {data.totals.documentsValidatedCount} pièce(s) validée(s)
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Recettes encaissées</p>
          <p className="font-mono tabular-nums text-2xl font-medium text-[#0B3D26] mt-2">
            {data.totals.totalRevenueXof.toLocaleString('fr-FR')}{' '}
            <span className="text-xs font-normal text-[#5C6F65]">FCFA</span>
          </p>
          <p className="text-xs text-[#C24A00] mt-1">
            {data.totals.paidTransactionsCount} quittance(s) · {data.totals.pendingRevenueXof.toLocaleString('fr-FR')} FCFA en attente
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-[#5C6F65]">Délai moyen de traitement</p>
          <p className="font-mono tabular-nums text-3xl font-medium text-[#0B3D26] mt-2">
            {data.totals.avgProcessingHours !== null ? `${data.totals.avgProcessingHours}h` : '—'}
          </p>
          <p className="text-xs text-[#5C6F65] mt-1">
            {data.totals.documentsAnalyzedCount} pièce(s) pré-analysée(s)
          </p>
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

      {/* PERFORMANCE MINISTÉRIELLE & CANAUX DE PAIEMENT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-8 bg-white border border-[#DCE4DF] p-6 overflow-x-auto">
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
            Performance opérationnelle par ministère
          </h2>
          <table className="w-full text-left border-collapse min-w-[600px] text-xs mt-2">
            <thead>
              <tr className="border-b border-[#DCE4DF] text-[11px] font-semibold text-[#5C6F65]">
                <th className="py-2.5 pr-4">Ministère</th>
                <th className="py-2.5 px-3 text-right">Dossiers</th>
                <th className="py-2.5 px-3 text-right">Approuvés</th>
                <th className="py-2.5 px-3 text-right">Docs publiés</th>
                <th className="py-2.5 pl-3 text-right">Recettes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {data.byMinistry.map((m) => (
                <tr key={m.ministryId}>
                  <td className="py-2.5 pr-4">
                    <span className="font-mono text-[#C24A00] mr-2">{m.acronym}</span>
                    <span className="text-[#0B3D26] font-medium">{m.name}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{m.appsTotal}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0E8A4E]">
                    {m.appsApproved}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {m.publishedDocs}/{m.totalDocs}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-[#0B3D26]">
                    {m.revenueXof.toLocaleString('fr-FR')} FCFA
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="lg:col-span-4 bg-white border border-[#DCE4DF] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] pb-3 border-b border-[#EEF3F0]">
            Recettes par canal
          </h2>
          <ul className="divide-y divide-[#EEF3F0] text-xs">
            {data.byPaymentMethod.map((pm) => (
              <li key={pm.method} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#0B3D26]">{pm.label}</p>
                  <p className="text-[10px] text-[#5C6F65]">{pm.count} transaction(s)</p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#0B3D26]">
                  {pm.amountXof.toLocaleString('fr-FR')} FCFA
                </span>
              </li>
            ))}
          </ul>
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

      {/* OBSERVATOIRE NATIONAL DES SERVICES PUBLICS */}
      {observatory && (
        <section className="bg-white border border-[#DCE4DF] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#EEF3F0]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600] flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5" />
                Données agrégées anonymisées · République du Niger
              </p>
              <h2 className="font-serif-display text-2xl font-semibold text-[#052014] mt-0.5">
                Observatoire national des démarches
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#5C6F65]">
              Mis à jour : {observatory.generatedAt}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF]">
            <div className="bg-[#F8FAF9] p-4">
              <p className="text-xs text-[#5C6F65]">Démarches au catalogue</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#052014] mt-1">
                {observatory.totals.activeProcedures}
                <span className="text-xs font-normal text-[#5C6F65] ml-1">
                  / {observatory.totals.catalogProcedures}
                </span>
              </p>
            </div>
            <div className="bg-[#F8FAF9] p-4">
              <p className="text-xs text-[#5C6F65]">Dossiers suivis (global)</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#052014] mt-1">
                {observatory.totals.applicationsTotal}
              </p>
            </div>
            <div className="bg-[#F8FAF9] p-4">
              <p className="text-xs text-[#5C6F65]">Approuvés / En cours</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0E6F40] mt-1">
                {observatory.totals.applicationsApproved}
                <span className="text-xs font-normal text-[#5C6F65] ml-1.5">
                  / {observatory.totals.applicationsInProgress}
                </span>
              </p>
            </div>
            <div className="bg-[#F8FAF9] p-4">
              <p className="text-xs text-[#5C6F65]">Services transversaux</p>
              <p className="text-xs text-[#24362D] font-mono tabular-nums mt-1.5">
                {observatory.totals.appointmentsTotal} RDV ·{' '}
                {observatory.totals.complaintsResolved}/{observatory.totals.complaintsTotal} récl. ·{' '}
                {observatory.totals.queueTicketsActive} ticket(s)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#052014]">Par domaine (A–H)</h3>
              <ul className="divide-y divide-[#EEF3F0] text-xs">
                {observatory.byDomain.map((d) => (
                  <li key={d.domainKey} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#24362D] truncate">
                      <span className="font-mono text-[#B84600] mr-1.5">{d.domainKey}</span>
                      {d.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#5C6F65] shrink-0">
                      {d.proceduresCount} dém. · {d.applicationsCount} dos.
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#052014]">Par ministère</h3>
              <ul className="divide-y divide-[#EEF3F0] text-xs">
                {observatory.byMinistry.map((m) => (
                  <li key={m.ministryId} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#24362D] truncate">
                      <span className="font-mono text-[#B84600] mr-1.5">{m.acronym}</span>
                      {m.name}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#052014] shrink-0">
                      {m.proceduresCount} dém. · {m.approvalRatePct}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#052014]">Par région</h3>
              <ul className="divide-y divide-[#EEF3F0] text-xs">
                {observatory.byRegion.length === 0 ? (
                  <li className="py-2 text-[#5C6F65]">Aucune répartition régionale enregistrée.</li>
                ) : (
                  observatory.byRegion.map((r) => (
                    <li key={r.region} className="py-2 flex items-center justify-between gap-2">
                      <span className="text-[#24362D]">{r.region}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#052014]">
                        {r.count}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
