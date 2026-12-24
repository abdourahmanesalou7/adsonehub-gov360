import { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import type {
  ActiveSessionContext,
  AuditEntry,
  Ministry,
} from '../../types/domain';
import { fetchAuditLogs, updateAiSettings } from '../../lib/api';

interface SuperadminViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
  onAiSettingsUpdated: (next: SuperadminViewProps['aiSettings']) => void;
}

const RBAC_MATRIX = [
  { role: 'Citoyen', docs: 'Public publié', workflow: 'Aucun', rag: 'Public uniquement', audit: 'Non' },
  { role: 'Rédacteur', docs: 'Public + Interne (ministère)', workflow: 'Créer / Soumettre', rag: 'Son ministère', audit: 'Non' },
  { role: 'Validateur', docs: 'Jusqu’à Confidentiel (ministère)', workflow: 'Valider / Publier', rag: 'Son ministère', audit: 'Son ministère' },
  { role: 'Admin ministériel', docs: 'Jusqu’à Accès restreint (ministère)', workflow: 'Complet (ministère)', rag: 'Son ministère', audit: 'Son ministère' },
  { role: 'Décideur', docs: 'Transverse (jusqu’à Confidentiel)', workflow: 'Lecture seule', rag: 'Transverse autorisé', audit: 'Non' },
  { role: 'Superadmin', docs: 'Supervision globale', workflow: 'Politiques globales', rag: 'Supervision', audit: 'Global' },
];

export function SuperadminView({
  ctx,
  ministries,
  aiSettings,
  onAiSettingsUpdated,
}: SuperadminViewProps) {
  const [tab, setTab] = useState<'ministeres' | 'rbac' | 'audit' | 'ia'>('audit');
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canViewAudit = ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel';

  useEffect(() => {
    if (tab !== 'audit') return;
    if (!canViewAudit) {
      setError('Sélectionnez le rôle « Superadministrateur » ou « Admin ministériel » pour consulter les journaux d’audit.');
      return;
    }
    setError(null);
    fetchAuditLogs(ctx)
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur audit.'));
  }, [ctx, tab, canViewAudit]);

  const handleToggleSetting = async (
    key: 'strictGrounding' | 'requireHumanValidationForPublic'
  ) => {
    setStatusMsg(null);
    setError(null);
    try {
      const res = await updateAiSettings(ctx, { [key]: !aiSettings[key] });
      onAiSettingsUpdated(res.aiSettings);
      setStatusMsg('Paramètre de gouvernance IA mis à jour et journalisé.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification réservée au superadministrateur.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="pb-6 border-b border-[#E2DCD0]">
        <p className="text-xs font-medium text-[#93713E] mb-1.5">
          Gouvernance globale & supervision
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
          Console Superadministrateur
        </h1>
        <p className="text-sm text-[#475569] mt-1.5">
          Supervision des espaces ministériels, matrice RBAC, traçabilité des accès et règles
          d&apos;encadrement de l&apos;assistant IA.
        </p>
      </div>

      <div className="inline-flex flex-wrap bg-[#EFEBE1] p-1 rounded-sm">
        {(
          [
            { id: 'audit', label: "Journal d'audit" },
            { id: 'ministeres', label: `Ministères (${ministries.length})` },
            { id: 'rbac', label: 'Matrice RBAC' },
            { id: 'ia', label: 'Gouvernance IA' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setError(null);
              setStatusMsg(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
              tab === item.id ? 'bg-white text-[#0B1F3A]' : 'text-[#475569]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <p className="text-xs bg-[#EAF3EE] text-[#1F6E4A] px-4 py-2.5 border border-[#1F6E4A]/20 rounded-sm">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="text-xs bg-[#FEE2E2] text-[#991B1B] px-4 py-2.5 border border-[#DC2626]/20 rounded-sm">
          {error}
        </p>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
          {!canViewAudit ? (
            <div className="p-8 text-sm text-[#475569] flex items-center gap-3">
              <Lock className="w-4 h-4 text-[#93713E]" />
              <span>Accès réservé aux rôles Admin ministériel et Superadministrateur.</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px] text-xs">
              <thead>
                <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Horodatage</th>
                  <th className="py-3 px-4">Acteur</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Cible</th>
                  <th className="py-3 px-4 text-right">Résultat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBE1]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FCFBF8]">
                    <td className="py-3 px-4 font-mono tabular-nums text-[#64748B]">
                      {log.timestamp}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-[#0B1F3A]">{log.actorName}</span>
                      <span className="text-[#64748B]"> · {log.actorRole}</span>
                    </td>
                    <td className="py-3 px-4 text-[#334155]">{log.action}</td>
                    <td className="py-3 px-4 font-mono text-[#475569]">{log.target}</td>
                    <td
                      className={`py-3 px-4 text-right font-semibold ${
                        log.outcome === 'autorise' ? 'text-[#1F6E4A]' : 'text-[#991B1B]'
                      }`}
                    >
                      {log.outcome === 'autorise' ? 'Autorisé' : 'Refusé'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'ministeres' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ministries.map((m) => (
            <div key={m.id} className="bg-white border border-[#E2DCD0] p-5 space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base font-semibold text-[#0B1F3A] font-sans">{m.name}</h2>
                <span className="font-mono text-xs text-[#93713E] shrink-0">{m.acronym}</span>
              </div>
              <p className="text-xs text-[#64748B]">
                {m.code} · {m.sector}
              </p>
              <p className="text-sm text-[#475569] leading-relaxed">{m.description}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'rbac' && (
        <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px] text-xs">
            <thead>
              <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4">Rôle</th>
                <th className="py-3 px-4">Visibilité documentaire</th>
                <th className="py-3 px-4">Circuit validation</th>
                <th className="py-3 px-4">Périmètre RAG</th>
                <th className="py-3 px-4">Journal audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE1]">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role}>
                  <td className="py-3.5 px-4 font-semibold text-[#0B1F3A]">{row.role}</td>
                  <td className="py-3.5 px-4 text-[#334155]">{row.docs}</td>
                  <td className="py-3.5 px-4 text-[#334155]">{row.workflow}</td>
                  <td className="py-3.5 px-4 text-[#334155]">{row.rag}</td>
                  <td className="py-3.5 px-4 text-[#334155]">{row.audit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'ia' && (
        <div className="bg-white border border-[#E2DCD0] p-6 space-y-6 max-w-2xl">
          <div className="flex items-start gap-3 pb-4 border-b border-[#EFEBE1]">
            <ShieldCheck className="w-5 h-5 text-[#1F6E4A] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                Garde-fous du moteur IA
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                Couche LLM interchangeable exécutée exclusivement côté serveur. Modèle actif du
                prototype : <span className="font-mono text-[#0B1F3A]">{aiSettings.activeModel}</span>.
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#EFEBE1]">
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  Ancrage documentaire strict (anti-hallucination)
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Refuse de répondre lorsqu&apos;aucune source autorisée suffisante n&apos;est présente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleSetting('strictGrounding')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer shrink-0 ${
                  aiSettings.strictGrounding
                    ? 'bg-[#1F6E4A] text-white'
                    : 'bg-[#EFEBE1] text-[#475569]'
                }`}
              >
                {aiSettings.strictGrounding ? 'Activé' : 'Désactivé'}
              </button>
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  Validation humaine obligatoire avant publication publique
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Aucun brouillon ni classement IA ne peut être diffusé sans approbation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleSetting('requireHumanValidationForPublic')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer shrink-0 ${
                  aiSettings.requireHumanValidationForPublic
                    ? 'bg-[#1F6E4A] text-white'
                    : 'bg-[#EFEBE1] text-[#475569]'
                }`}
              >
                {aiSettings.requireHumanValidationForPublic ? 'Activé' : 'Désactivé'}
              </button>
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  Seuil d&apos;alerte d&apos;obsolescence documentaire
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Toute fiche plus ancienne est signalée comme « Ancienne · À re-vérifier ».
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#0B1F3A]">
                {aiSettings.outdatedThresholdDays} jours
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
