import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationPayment,
  PaymentProviderConfig,
  PaymentReconciliationReport,
} from '../../types/domain';
import {
  downloadPaymentsCsv,
  fetchPaymentLedger,
  fetchPaymentProviders,
  fetchPaymentReconciliation,
  runPaymentReconciliation,
} from '../../lib/api';
import { PAYMENT_METHOD_META } from '../../i18n/locales';

interface SuperadminPaymentsPanelProps {
  ctx: ActiveSessionContext;
}

export function SuperadminPaymentsPanel({ ctx }: SuperadminPaymentsPanelProps) {
  const [providers, setProviders] = useState<PaymentProviderConfig[]>([]);
  const [report, setReport] = useState<PaymentReconciliationReport | null>(null);
  const [ledger, setLedger] = useState<
    (ApplicationPayment & { ministryId: string; ministryName: string; typeTitle: string })[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canView =
    ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel' || ctx.role === 'decideur';
  const canReconcile = ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel';

  const loadAll = async () => {
    if (!canView) return;
    setError(null);
    try {
      const [provRes, recRes, ledRes] = await Promise.all([
        fetchPaymentProviders(),
        fetchPaymentReconciliation(ctx),
        fetchPaymentLedger(ctx),
      ]);
      setProviders(provRes.providers);
      setReport(recRes);
      setLedger(ledRes.ledger);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement registre financier.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, [ctx.role, ctx.ministryId, ctx.authenticated]);

  const handleRunReconciliation = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runPaymentReconciliation(ctx);
      setReport(res);
      setNotice(
        `Rapprochement exécuté : ${res.reconciledCount}/${res.confirmedCount} quittance(s) rapprochée(s), ${res.discrepancies.length} écart(s).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rapprochement refusé.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setError(null);
    try {
      const csv = await downloadPaymentsCsv(ctx);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ads-gov360-journal-paiements.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export CSV indisponible.');
    }
  };

  if (!canView) {
    return (
      <div className="bg-white border border-[#DCE4DF] p-8 text-sm text-[#41544A]">
        Accès réservé à la supervision financière (Administrateur ministériel, Décideur ou
        Superadministrateur).
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-[#E6F4EC] border border-[#0E8A4E]/25 text-[#0E8A4E] px-4 py-2.5 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-[#FEE2E2] border border-[#DC2626]/25 text-[#991B1B] px-4 py-2.5 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Reconciliation KPI Strip */}
      {report && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF]">
          <div className="bg-white p-5">
            <p className="text-[11px] text-[#5C6F65]">Recettes confirmées</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0B3D26] mt-1">
              {report.totalConfirmedXof.toLocaleString('fr-FR')} <span className="text-xs font-normal">FCFA</span>
            </p>
            <p className="text-[11px] text-[#0E8A4E] mt-1">
              {report.confirmedCount} quittance(s) signée(s)
            </p>
          </div>
          <div className="bg-white p-5">
            <p className="text-[11px] text-[#5C6F65]">Quittances rapprochées</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0E8A4E] mt-1">
              {report.reconciledCount}/{report.confirmedCount}
            </p>
            <p className="text-[11px] text-[#5C6F65] mt-1">
              {report.unreconciledCount} en attente de rapprochement
            </p>
          </div>
          <div className="bg-white p-5">
            <p className="text-[11px] text-[#5C6F65]">Écarts détectés</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                report.discrepancies.length > 0 ? 'text-[#991B1B]' : 'text-[#0E8A4E]'
              }`}
            >
              {report.discrepancies.length}
            </p>
            <p className="text-[11px] text-[#5C6F65] mt-1">Contrôle idempotence &amp; barème</p>
          </div>
          <div className="bg-white p-5">
            <p className="text-[11px] text-[#5C6F65]">En attente d&apos;encaissement</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#C24A00] mt-1">
              {report.pendingExpectedXof.toLocaleString('fr-FR')} <span className="text-xs font-normal">FCFA</span>
            </p>
            <p className="text-[11px] text-[#5C6F65] mt-1">
              {report.pendingApplicationsCount} dossier(s) non réglé(s)
            </p>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
            Rapprochement &amp; passerelles agréées
          </h2>
          <p className="text-xs text-[#5C6F65]">
            API prêtes pour raccordement sécurisé après convention et signature HMAC des webhooks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C5D1C9] bg-white text-[#0B3D26] text-xs font-semibold rounded-sm hover:bg-[#F7FAF8] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export comptable CSV
          </button>
          {canReconcile && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRunReconciliation()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Lancer le rapprochement
            </button>
          )}
        </div>
      </div>

      {/* Providers readiness matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {providers.map((p) => (
          <div key={p.id} className="bg-white border border-[#DCE4DF] p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#E05A00] shrink-0" />
                <p className="text-xs font-semibold text-[#0B3D26]">{p.name}</p>
              </div>
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold rounded-sm shrink-0 ${
                  p.status === 'actif_production'
                    ? 'bg-[#E6F4EC] text-[#0E8A4E]'
                    : 'bg-[#EEF3F0] text-[#41544A]'
                }`}
              >
                {p.status === 'actif_production' ? 'Connecté' : 'Prêt pour agrément'}
              </span>
            </div>
            <p className="text-[11px] text-[#5C6F65]">
              Opérateur : {p.operator} · Règlement : {p.settlementCycle}
            </p>
            <p className="font-mono text-[10px] text-[#41544A] truncate">
              Webhook : {p.webhookPath}
            </p>
            <div className="flex items-center gap-3 text-[10px] pt-1 border-t border-[#EEF3F0]">
              <span className={p.apiConfigured ? 'text-[#0E8A4E] font-medium' : 'text-[#7D8F85]'}>
                Clé API : {p.apiConfigured ? 'Configurée' : p.envKeyName}
              </span>
              <span className={p.webhookConfigured ? 'text-[#0E8A4E] font-medium' : 'text-[#7D8F85]'}>
                Signature : {p.webhookConfigured ? 'Active' : 'À configurer'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Discrepancies */}
      {report && report.discrepancies.length > 0 && (
        <div className="bg-[#FEF3C7]/70 border border-[#D97706]/30 p-4 space-y-2">
          <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Écarts à régulariser ({report.discrepancies.length})
          </p>
          <ul className="space-y-1 text-xs text-[#0B3D26]">
            {report.discrepancies.map((d) => (
              <li key={d.paymentId} className="font-mono text-[11px]">
                {d.receiptNumber} ({d.referenceCode}) : {d.issue}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Accounting Ledger */}
      <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-[#EEF3F0] flex items-center justify-between">
          <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0E8A4E]" />
            Grand livre des quittances électroniques ({ledger.length})
          </p>
        </div>
        {ledger.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5C6F65]">
            Aucune transaction enregistrée dans votre périmètre.
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[820px] text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                <th className="py-3 px-4">Quittance</th>
                <th className="py-3 px-4">Code contrôle</th>
                <th className="py-3 px-4">Dossier</th>
                <th className="py-3 px-4">Canal</th>
                <th className="py-3 px-4 text-right">Montant</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Rapprochement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {ledger.map((row) => (
                <tr key={row.id} className="hover:bg-[#F7FAF8]">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0B3D26]">
                    {row.receiptNumber}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#C24A00]">
                    {row.verificationCode || '—'}
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-mono text-[11px] text-[#0B3D26]">{row.referenceCode}</p>
                    <p className="text-[10px] text-[#5C6F65] truncate max-w-[200px]">
                      {row.ministryName}
                    </p>
                  </td>
                  <td className="py-2.5 px-4 text-[#41544A]">
                    {PAYMENT_METHOD_META[row.method].label}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B3D26]">
                    {row.amountXof.toLocaleString('fr-FR')} FCFA
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#5C6F65]">
                    {row.paidAt}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded-sm ${
                        row.reconciled
                          ? 'bg-[#E6F4EC] text-[#0E8A4E]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {row.reconciled ? 'Rapprochée' : 'À rapprocher'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
