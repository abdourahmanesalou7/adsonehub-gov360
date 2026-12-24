import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  RefreshCw,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import type { ActiveSessionContext, DatabaseStatus } from '../../types/domain';
import {
  downloadDatabaseScript,
  fetchDatabaseStatus,
  resetDemoDatabase,
} from '../../lib/api';
import { ConfirmActionModal } from '../ui/Shared';

interface SuperadminDatabasePanelProps {
  ctx: ActiveSessionContext;
}

export function SuperadminDatabasePanel({ ctx }: SuperadminDatabasePanelProps) {
  const [status, setStatus] = useState<DatabaseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isSuperadmin = ctx.role === 'superadmin';
  const canView = isSuperadmin || ctx.role === 'admin_ministeriel';

  const loadStatus = useCallback(async () => {
    if (!canView) {
      setError('Accès réservé aux rôles Admin ministériel et Superadministrateur.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDatabaseStatus(ctx);
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de lire l’état de la base.');
    } finally {
      setLoading(false);
    }
  }, [ctx, canView]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleDownload = async (file: 'schema.sql' | 'seed.sql' | 'setup.sh') => {
    setError(null);
    setNotice(null);
    try {
      const content = await downloadDatabaseScript(ctx, file);
      setPreviewFile(file);
      setPreviewContent(content);
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ads-gov360-${file}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice(`Script « ${file} » téléchargé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Téléchargement refusé.');
    }
  };

  const handlePreview = async (file: 'schema.sql' | 'seed.sql' | 'setup.sh') => {
    setError(null);
    try {
      const content = await downloadDatabaseScript(ctx, file);
      setPreviewFile(file);
      setPreviewContent(content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aperçu réservé au superadministrateur.');
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resetDemoDatabase(ctx);
      setStatus(res.status);
      setConfirmResetOpen(false);
      setNotice('Base de données fictive réinitialisée aux valeurs initiales.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation refusée.');
    } finally {
      setResetting(false);
    }
  };

  const setupCmd =
    'export DATABASE_URL="postgresql://user:pass@host:5432/ads_gov360" && chmod +x database/setup.sh && ./database/setup.sh';

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(setupCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  if (!canView) {
    return (
      <div className="bg-white border border-[#E2DCD0] p-8 text-sm text-[#475569]">
        Sélectionnez le rôle « Superadministrateur » pour gérer la base de données et exporter les
        scripts SQL.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-[#EAF3EE] border border-[#1F6E4A]/25 text-[#1F6E4A] px-4 py-2.5 text-xs font-medium">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-[#FEE2E2] border border-[#DC2626]/25 text-[#991B1B] px-4 py-2.5 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Runtime summary */}
      <div className="bg-white border border-[#E2DCD0] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#1F6E4A] flex items-center gap-1.5">
            <Database className="w-4 h-4" />
            Base fictive persistée active ({status?.storagePath || 'server/data/db.json'})
          </p>
          <p className="text-xs text-[#475569]">
            Dernière écriture atomique :{' '}
            <span className="font-mono text-[#0B1F3A]">{status?.lastSavedAt || '—'}</span> · Taille :{' '}
            <span className="font-mono tabular-nums text-[#0B1F3A]">
              {status ? `${Math.max(1, Math.round(status.fileSizeBytes / 1024))} Ko` : '—'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] rounded-sm hover:bg-[#F8F6F1] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#991B1B]/30 text-xs font-semibold text-[#991B1B] rounded-sm hover:bg-[#FEE2E2]/40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser les données démo
            </button>
          )}
        </div>
      </div>

      {/* Automated real PostgreSQL setup command */}
      <div className="bg-[#0B1F3A] text-[#F8F6F1] p-6 space-y-3 border border-[#16325C]">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-semibold text-[#E7D9C1] flex items-center gap-2">
            <Terminal className="w-4 h-4" />
            Créer automatiquement toute votre base PostgreSQL réelle (18 tables)
          </p>
          <button
            type="button"
            onClick={() => void copyCommand()}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#16325C] hover:bg-[#1E4174] text-xs font-medium rounded-sm cursor-pointer"
          >
            {copiedCmd ? <Check className="w-3.5 h-3.5 text-[#86EFAC]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCmd ? 'Copié' : 'Copier'}
          </button>
        </div>
        <pre className="bg-[#071527] p-3.5 text-[11px] font-mono overflow-x-auto text-[#E2E8F0] rounded-sm">
          {setupCmd}
        </pre>
        <p className="text-[11px] text-[#CBD5E1]">
          Ajoutez <span className="font-mono">SKIP_SEED=1</span> avant la commande pour créer
          uniquement la structure vide sans données de démonstration.
        </p>
      </div>

      {/* Exportable scripts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(status?.availableScripts || []).map((script) => (
          <div key={script.file} className="bg-white border border-[#E2DCD0] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-sm font-semibold text-[#0B1F3A]">{script.label}</p>
              <p className="text-xs text-[#475569] leading-relaxed">{script.description}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!isSuperadmin}
                onClick={() => void handlePreview(script.file)}
                className="flex-1 py-2 border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] rounded-sm hover:bg-[#F8F6F1] disabled:opacity-50 cursor-pointer"
              >
                Aperçu
              </button>
              <button
                type="button"
                disabled={!isSuperadmin}
                onClick={() => void handleDownload(script.file)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm hover:bg-[#16325C] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Télécharger
              </button>
            </div>
          </div>
        ))}
      </div>

      {previewFile && (
        <div className="bg-white border border-[#E2DCD0]">
          <div className="px-4 py-2.5 border-b border-[#E2DCD0] bg-[#FCFBF8] flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-[#0B1F3A]">
              database/{previewFile}
            </span>
            <button
              type="button"
              onClick={() => setPreviewFile(null)}
              className="text-xs text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
            >
              Fermer l&apos;aperçu
            </button>
          </div>
          <pre className="p-4 text-[11px] font-mono overflow-x-auto max-h-96 bg-[#071527] text-[#E2E8F0]">
            {previewContent}
          </pre>
        </div>
      )}

      {/* Table row counts */}
      <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[540px]">
          <thead>
            <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
              <th className="py-3 px-4">Table (miroir PostgreSQL)</th>
              <th className="py-3 px-4">Rôle métier</th>
              <th className="py-3 px-4 text-right">Lignes actives</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEBE1]">
            {loading ? (
              <tr>
                <td colSpan={3} className="py-6 px-4 text-[#64748B]">
                  Chargement des compteurs…
                </td>
              </tr>
            ) : (
              (status?.tables || []).map((t) => (
                <tr key={t.table} className="hover:bg-[#FCFBF8]">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1F3A]">
                    {t.table}
                  </td>
                  <td className="py-2.5 px-4 text-[#475569]">{t.description}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F3A]">
                    {t.rowCount}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmActionModal
        open={confirmResetOpen}
        title="Réinitialiser la base fictive ?"
        description="Cette action restaure l’ensemble des données de démonstration initiales dans server/data/db.json. Les demandes et paiements fictifs créés pendant vos tests seront remplacés."
        confirmLabel="Réinitialiser"
        tone="danger"
        busy={resetting}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => void handleReset()}
      />
    </div>
  );
}
