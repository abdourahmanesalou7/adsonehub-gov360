import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  RefreshCw,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  DatabaseScriptFile,
  DatabaseStatus,
} from '../../types/domain';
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
  const [engine, setEngine] = useState<'mysql' | 'postgresql'>('mysql');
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

  const visibleScripts = useMemo(
    () => (status?.availableScripts || []).filter((s) => s.engine === engine),
    [status, engine]
  );

  const handleDownload = async (file: DatabaseScriptFile) => {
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
      setNotice(`Fichier « ${file} » téléchargé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Téléchargement refusé.');
    }
  };

  const handlePreview = async (file: DatabaseScriptFile) => {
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
      setNotice('Base de données opérationnelle restaurée aux valeurs initiales.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation refusée.');
    } finally {
      setResetting(false);
    }
  };

  const setupCmd =
    engine === 'mysql'
      ? 'mysql -u root -p < database/mysql_install.sql'
      : 'export DATABASE_URL="postgresql://user:pass@host:5432/ads_gov360" && chmod +x database/setup.sh && ./database/setup.sh';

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
      <div className="bg-white border border-[#DCE4DF] p-8 text-sm text-[#41544A]">
        Sélectionnez le rôle « Superadministrateur » pour gérer la base de données et exporter les
        scripts SQL.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-[#E6F4EC] border border-[#0E8A4E]/25 text-[#0E8A4E] px-4 py-2.5 text-xs font-medium">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-[#FEE2E2] border border-[#DC2626]/25 text-[#991B1B] px-4 py-2.5 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Runtime summary */}
      <div className="bg-white border border-[#DCE4DF] overflow-hidden">
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
        <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#0E8A4E] flex items-center gap-1.5">
              <Database className="w-4 h-4" />
              Base opérationnelle persistée active ({status?.storagePath || 'server/data/db.json'})
            </p>
            <p className="text-xs text-[#41544A]">
              Dernière écriture atomique :{' '}
              <span className="font-mono text-[#0B3D26]">{status?.lastSavedAt || '—'}</span> · Taille :{' '}
              <span className="font-mono tabular-nums text-[#0B3D26]">
                {status ? `${Math.max(1, Math.round(status.fileSizeBytes / 1024))} Ko` : '—'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadStatus()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C5D1C9] text-xs font-semibold text-[#0B3D26] rounded-sm hover:bg-[#F7FAF8] cursor-pointer"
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
                Réinitialiser la base initiale
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Engine switch & automated setup command */}
      <div className="bg-[#0B3D26] text-white p-6 space-y-4 border border-[#115235]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-semibold text-[#FFD9BA] flex items-center gap-2">
            <Terminal className="w-4 h-4 shrink-0" />
            <span>
              {engine === 'mysql'
                ? 'Créer automatiquement votre base MySQL 8+ / MariaDB (18 tables)'
                : 'Créer automatiquement votre base PostgreSQL réelle (18 tables)'}
            </span>
          </p>

          <div
            className="inline-flex bg-[#062819] p-1 rounded-sm border border-[#196B46] self-start sm:self-auto"
            role="tablist"
            aria-label="Choisir le moteur de base de données"
          >
            <button
              type="button"
              role="tab"
              aria-selected={engine === 'mysql'}
              onClick={() => {
                setEngine('mysql');
                setPreviewFile(null);
              }}
              className={`px-3 py-1 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                engine === 'mysql'
                  ? 'bg-[#E05A00] text-white'
                  : 'text-[#D7E6DC] hover:text-white'
              }`}
            >
              MySQL 8+
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={engine === 'postgresql'}
              onClick={() => {
                setEngine('postgresql');
                setPreviewFile(null);
              }}
              className={`px-3 py-1 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                engine === 'postgresql'
                  ? 'bg-[#E05A00] text-white'
                  : 'text-[#D7E6DC] hover:text-white'
              }`}
            >
              PostgreSQL
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <pre className="flex-1 bg-[#062819] p-3.5 text-[11px] font-mono overflow-x-auto text-[#DCE4DF] rounded-sm">
            {setupCmd}
          </pre>
          <button
            type="button"
            onClick={() => void copyCommand()}
            className="inline-flex items-center gap-1.5 px-3.5 py-3 bg-[#115235] hover:bg-[#196B46] text-xs font-medium rounded-sm cursor-pointer shrink-0"
          >
            {copiedCmd ? <Check className="w-3.5 h-3.5 text-[#86EFAC]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCmd ? 'Copié' : 'Copier'}
          </button>
        </div>

        <p className="text-[11px] text-[#D7E6DC] leading-relaxed">
          {engine === 'mysql' ? (
            <>
              <strong>Option graphique :</strong> importez directement{' '}
              <span className="font-mono text-[#FFD9BA]">database/mysql_install.sql</span> dans
              phpMyAdmin, MySQL Workbench, DBeaver, Laragon ou XAMPP — ou double-cliquez sur{' '}
              <span className="font-mono text-[#FFD9BA]">setup_mysql.bat</span> sous Windows.
            </>
          ) : (
            <>
              Ajoutez <span className="font-mono text-[#FFD9BA]">SKIP_SEED=1</span> avant la
              commande pour créer uniquement la structure vide sans jeu d&apos;amorçage initial.
            </>
          )}
        </p>
      </div>

      {/* Exportable scripts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {visibleScripts.map((script) => (
          <div
            key={script.file}
            className="bg-white border border-[#DCE4DF] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-[#0B3D26]">{script.label}</p>
                <span className="text-[11px] font-medium text-[#C24A00]">
                  {engine === 'mysql' ? 'MySQL' : 'PostgreSQL'}
                </span>
              </div>
              <p className="text-xs text-[#41544A] leading-relaxed">{script.description}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!isSuperadmin}
                onClick={() => void handlePreview(script.file)}
                className="flex-1 py-2 border border-[#C5D1C9] text-xs font-semibold text-[#0B3D26] rounded-sm hover:bg-[#F7FAF8] disabled:opacity-50 cursor-pointer"
              >
                Aperçu
              </button>
              <button
                type="button"
                disabled={!isSuperadmin}
                onClick={() => void handleDownload(script.file)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#0E8A4E] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Télécharger
              </button>
            </div>
          </div>
        ))}
      </div>

      {previewFile && (
        <div className="bg-white border border-[#DCE4DF]">
          <div className="px-4 py-2.5 border-b border-[#DCE4DF] bg-[#FFFFFF] flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-[#0B3D26]">
              database/{previewFile}
            </span>
            <button
              type="button"
              onClick={() => setPreviewFile(null)}
              className="text-xs text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
            >
              Fermer l&apos;aperçu
            </button>
          </div>
          <pre className="p-4 text-[11px] font-mono overflow-x-auto max-h-96 bg-[#062819] text-[#DCE4DF]">
            {previewContent}
          </pre>
        </div>
      )}

      {/* Table row counts */}
      <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[540px]">
          <thead>
            <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
              <th className="py-3 px-4">Table (miroir MySQL &amp; PostgreSQL)</th>
              <th className="py-3 px-4">Rôle métier</th>
              <th className="py-3 px-4 text-right">Lignes actives</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF3F0]">
            {loading ? (
              <tr>
                <td colSpan={3} className="py-6 px-4 text-[#5C6F65]">
                  Chargement des compteurs…
                </td>
              </tr>
            ) : (
              (status?.tables || []).map((t) => (
                <tr key={t.table} className="hover:bg-[#F7FAF8]">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0B3D26]">
                    {t.table}
                  </td>
                  <td className="py-2.5 px-4 text-[#41544A]">{t.description}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B3D26]">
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
        title="Réinitialiser la base de données ?"
        description="Cette action restaure l’ensemble des données initiales dans server/data/db.json. Les dossiers et règlements enregistrés depuis l’initialisation seront remplacés."
        confirmLabel="Réinitialiser"
        tone="danger"
        busy={resetting}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => void handleReset()}
      />
    </div>
  );
}
