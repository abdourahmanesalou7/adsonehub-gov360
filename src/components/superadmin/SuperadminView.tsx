import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Database,
  HardDrive,
  History,
  Lock,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  AuditEntry,
  AuditVerificationResult,
  Ministry,
  PlatformUser,
  SourceRegistryItem,
  UserRole,
} from '../../types/domain';
import {
  createAdminUser,
  createMinistry,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchSourcesRegistry,
  updateAdminUser,
  updateAiSettings,
  verifyAuditChainApi,
} from '../../lib/api';
import { CLASSIFICATION_META } from '../../i18n/locales';
import { ReliabilityLabel, ROLE_LABELS } from '../ui/Shared';
import { SuperadminDatabasePanel } from './SuperadminDatabasePanel';
import { SuperadminPaymentsPanel } from './SuperadminPaymentsPanel';

interface SuperadminViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  onMinistryCreated: (ministry: Ministry) => void;
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
  onAiSettingsUpdated: (next: SuperadminViewProps['aiSettings']) => void;
}

type SuperTab =
  | 'audit'
  | 'paiements'
  | 'ministeres'
  | 'utilisateurs'
  | 'rbac'
  | 'sources'
  | 'database'
  | 'supervision'
  | 'ia';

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
  onMinistryCreated,
  aiSettings,
  onAiSettingsUpdated,
}: SuperadminViewProps) {
  const [tab, setTab] = useState<SuperTab>('audit');
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [sources, setSources] = useState<SourceRegistryItem[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditOutcome, setAuditOutcome] = useState<'all' | 'autorise' | 'refuse'>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [auditCheck, setAuditCheck] = useState<AuditVerificationResult | null>(null);
  const [checkingChain, setCheckingChain] = useState(false);

  // Add ministry form
  const [showAddMin, setShowAddMin] = useState(false);
  const [minName, setMinName] = useState('');
  const [minAcronym, setMinAcronym] = useState('');
  const [minSector, setMinSector] = useState('');

  // Add user form
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState<UserRole>('validateur');
  const [uMin, setUMin] = useState(ministries[0]?.id || 'min-int');

  const canViewAudit = ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel';
  const isSuperadmin = ctx.role === 'superadmin';

  useEffect(() => {
    setError(null);
    if (tab === 'audit') {
      if (!canViewAudit) {
        setError(
          'Sélectionnez le rôle « Superadministrateur » ou « Admin ministériel » pour consulter les journaux d’audit.'
        );
        return;
      }
      fetchAuditLogs(ctx)
        .then((res) => setLogs(res.logs))
        .catch((err) => setError(err instanceof Error ? err.message : 'Erreur audit.'));
    } else if (tab === 'utilisateurs') {
      if (ctx.role === 'citoyen') {
        setError('Accès réservé aux profils internes.');
        return;
      }
      fetchAdminUsers(ctx)
        .then((res) => setUsers(res.users))
        .catch((err) => setError(err instanceof Error ? err.message : 'Erreur utilisateurs.'));
    } else if (tab === 'sources') {
      fetchSourcesRegistry(ctx)
        .then((res) => setSources(res.sources))
        .catch((err) =>
          setError(err instanceof Error ? err.message : 'Accès réservé à la supervision documentaire.')
        );
    }
  }, [ctx, tab, canViewAudit]);

  const filteredLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (auditOutcome !== 'all' && l.outcome !== auditOutcome) return false;
      if (q) {
        return `${l.actorName} ${l.action} ${l.target}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [logs, auditQuery, auditOutcome]);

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

  const handleAddMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      const res = await createMinistry(ctx, {
        name: minName,
        acronym: minAcronym,
        sector: minSector,
      });
      onMinistryCreated(res.ministry);
      setMinName('');
      setMinAcronym('');
      setMinSector('');
      setShowAddMin(false);
      setStatusMsg(`Espace ministériel « ${res.ministry.acronym} » créé et journalisé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action réservée au superadministrateur.');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      const res = await createAdminUser(ctx, {
        fullName: uName,
        email: uEmail,
        role: uRole,
        ministryId: uMin,
      });
      setUsers((prev) => [res.user, ...prev]);
      setUName('');
      setUEmail('');
      setShowAddUser(false);
      setStatusMsg(`Compte « ${res.user.email} » créé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création refusée.');
    }
  };

  const handleVerifyAuditChain = async () => {
    setCheckingChain(true);
    setError(null);
    try {
      const res = await verifyAuditChainApi(ctx);
      setAuditCheck(res);
      setStatusMsg(
        res.intact
          ? `Chaîne d’audit intègre (${res.checkedCount} entrée(s) cryptographiquement vérifiée(s)).`
          : `Anomalie détectée sur l’entrée ${res.brokenEntryId || 'inconnue'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vérification impossible.');
    } finally {
      setCheckingChain(false);
    }
  };

  const tabs: { id: SuperTab; label: string; icon: typeof History }[] = [
    { id: 'audit', label: "Journal d'audit", icon: History },
    { id: 'paiements', label: 'Paiements & Rapprochement', icon: Wallet },
    { id: 'ministeres', label: `Ministères (${ministries.length})`, icon: Building2 },
    { id: 'utilisateurs', label: 'Comptes', icon: Users },
    { id: 'rbac', label: 'Matrice RBAC', icon: ShieldCheck },
    { id: 'sources', label: 'Sources', icon: Database },
    { id: 'database', label: 'Base & SQL', icon: HardDrive },
    { id: 'supervision', label: 'Modules', icon: Activity },
    { id: 'ia', label: 'Paramètres IA', icon: Settings },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-gov-in">
      <div className="pb-6 border-b border-[#DCE4DF]">
        <p className="text-xs font-medium text-[#C24A00] mb-1.5">
          Gouvernance globale & supervision
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
          Console Superadministrateur
        </h1>
        <p className="text-sm text-[#41544A] mt-1.5">
          Gestion des ministères, comptes utilisateurs, permissions RBAC, registre unifié des
          sources documentaires et paramètres d&apos;encadrement de l&apos;IA.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 bg-[#EEF3F0] p-1 rounded-sm">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white text-[#0B3D26] shadow-[0_1px_2px_rgba(11,61,38,0.06)]'
                  : 'text-[#41544A] hover:text-[#0B3D26]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <p className="text-xs bg-[#E6F4EC] text-[#0E8A4E] px-4 py-2.5 border border-[#0E8A4E]/20 rounded-sm">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="text-xs bg-[#FEE2E2] text-[#991B1B] px-4 py-2.5 border border-[#DC2626]/20 rounded-sm">
          {error}
        </p>
      )}

      {/* JOURNAL D'AUDIT */}
      {tab === 'audit' && (
        <div className="space-y-3">
          {canViewAudit && (
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-[#5C6F65] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filtrer par acteur, action ou cible…"
                  className="w-full bg-white border border-[#C5D1C9] pl-9 pr-3 py-2 text-xs rounded-sm"
                />
              </div>
              <select
                aria-label="Filtrer par résultat"
                value={auditOutcome}
                onChange={(e) =>
                  setAuditOutcome(e.target.value as 'all' | 'autorise' | 'refuse')
                }
                className="bg-white border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm"
              >
                <option value="all">Tous résultats</option>
                <option value="autorise">Autorisé</option>
                <option value="refuse">Refusé</option>
              </select>
              <button
                type="button"
                disabled={checkingChain}
                onClick={() => void handleVerifyAuditChain()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#E05A00]" />
                {checkingChain ? 'Vérification…' : 'Vérifier chaîne SHA-256'}
              </button>
            </div>
          )}

          {auditCheck && (
            <div
              className={`px-4 py-2.5 text-xs border flex items-center justify-between gap-2 ${
                auditCheck.intact
                  ? 'bg-[#E6F4EC]/70 border-[#0E8A4E]/30 text-[#0B3D26]'
                  : 'bg-[#FEE2E2] border-[#DC2626]/30 text-[#991B1B]'
              }`}
            >
              <span>
                {auditCheck.intact
                  ? `Intégrité confirmée : ${auditCheck.checkedCount} empreinte(s) SHA-256 chaînée(s) valide(s).`
                  : `Rupture de chaîne détectée à l’entrée ${auditCheck.brokenEntryId}.`}
              </span>
              <span className="font-mono text-[10px] opacity-80">{auditCheck.checkedAt}</span>
            </div>
          )}

          <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
            {!canViewAudit ? (
              <div className="p-8 text-sm text-[#41544A] flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#C24A00]" />
                <span>Accès réservé aux rôles Admin ministériel et Superadministrateur.</span>
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[720px] text-xs">
                <thead>
                  <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                    <th className="py-3 px-4">Horodatage</th>
                    <th className="py-3 px-4">Acteur</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Cible</th>
                    <th className="py-3 px-4">Empreinte</th>
                    <th className="py-3 px-4 text-right">Résultat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FFFFFF]">
                      <td className="py-3 px-4 font-mono tabular-nums text-[#5C6F65]">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-[#0B3D26]">{log.actorName}</span>
                        <span className="text-[#5C6F65]"> · {log.actorRole}</span>
                      </td>
                      <td className="py-3 px-4 text-[#24362D]">{log.action}</td>
                      <td className="py-3 px-4 font-mono text-[#41544A]">{log.target}</td>
                      <td className="py-3 px-4 font-mono text-[10px] text-[#7D8F85]">
                        {log.entryHash ? `${log.entryHash.slice(0, 10)}…` : '—'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold ${
                          log.outcome === 'autorise' ? 'text-[#0E8A4E]' : 'text-[#991B1B]'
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
        </div>
      )}

      {/* MINISTÈRES */}
      {tab === 'ministeres' && (
        <div className="space-y-4">
          {isSuperadmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAddMin((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter un ministère
              </button>
            </div>
          )}

          {showAddMin && isSuperadmin && (
            <form
              onSubmit={handleAddMinistry}
              className="bg-white border border-[#DCE4DF] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#41544A] mb-1">Nom officiel</label>
                <input
                  required
                  type="text"
                  value={minName}
                  onChange={(e) => setMinName(e.target.value)}
                  placeholder="Ex. Ministère de l'Agriculture et de l'Élevage"
                  className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#41544A] mb-1">Sigle</label>
                <input
                  required
                  type="text"
                  value={minAcronym}
                  onChange={(e) => setMinAcronym(e.target.value)}
                  placeholder="MAE"
                  className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm uppercase"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm cursor-pointer"
              >
                Créer
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ministries.map((m) => (
              <div key={m.id} className="bg-white border border-[#DCE4DF] p-5 space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-base font-semibold text-[#0B3D26] font-sans">{m.name}</h2>
                  <span className="font-mono text-xs text-[#C24A00] shrink-0">{m.acronym}</span>
                </div>
                <p className="text-xs text-[#5C6F65]">
                  {m.code} · {m.sector}
                </p>
                <p className="text-sm text-[#41544A] leading-relaxed">{m.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMPTES */}
      {tab === 'utilisateurs' && (
        <div className="space-y-4">
          {isSuperadmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAddUser((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nouveau compte agent
              </button>
            </div>
          )}

          {showAddUser && isSuperadmin && (
            <form
              onSubmit={handleAddUser}
              className="bg-white border border-[#DCE4DF] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
            >
              <input
                required
                placeholder="Nom complet"
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
              />
              <input
                required
                type="email"
                placeholder="prenom.nom@gouv.ne"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                className="border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
              />
              <select
                value={uRole}
                onChange={(e) => setURole(e.target.value as UserRole)}
                className="border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
              >
                <option value="redacteur">Rédacteur</option>
                <option value="validateur">Validateur</option>
                <option value="admin_ministeriel">Admin ministériel</option>
                <option value="decideur">Décideur</option>
              </select>
              <select
                value={uMin}
                onChange={(e) => setUMin(e.target.value)}
                className="border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
              >
                {ministries.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.acronym}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm cursor-pointer"
              >
                Ajouter
              </button>
            </form>
          )}

          <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                  <th className="py-3 px-4">Utilisateur</th>
                  <th className="py-3 px-4">Rôle</th>
                  <th className="py-3 px-4">Périmètre</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0B3D26]">{u.fullName}</p>
                      <p className="font-mono text-[11px] text-[#5C6F65]">{u.email}</p>
                    </td>
                    <td className="py-3 px-4">{ROLE_LABELS[u.role]}</td>
                    <td className="py-3 px-4 font-mono text-[#5C6F65]">
                      {u.ministryId === 'all' ? 'Transverse' : u.ministryId}
                    </td>
                    <td
                      className={`py-3 px-4 font-medium ${
                        u.active ? 'text-[#0E8A4E]' : 'text-[#991B1B]'
                      }`}
                    >
                      {u.active ? 'Actif' : 'Suspendu'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isSuperadmin ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await updateAdminUser(ctx, u.id, {
                              active: !u.active,
                            });
                            setUsers((prev) =>
                              prev.map((x) => (x.id === u.id ? res.user : x))
                            );
                          }}
                          className="text-[#0B3D26] hover:underline font-medium cursor-pointer"
                        >
                          {u.active ? 'Suspendre' : 'Réactiver'}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MATRICE RBAC */}
      {tab === 'rbac' && (
        <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px] text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                <th className="py-3 px-4">Rôle</th>
                <th className="py-3 px-4">Visibilité documentaire</th>
                <th className="py-3 px-4">Circuit validation</th>
                <th className="py-3 px-4">Périmètre RAG</th>
                <th className="py-3 px-4">Journal audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role}>
                  <td className="py-3.5 px-4 font-semibold text-[#0B3D26]">{row.role}</td>
                  <td className="py-3.5 px-4 text-[#24362D]">{row.docs}</td>
                  <td className="py-3.5 px-4 text-[#24362D]">{row.workflow}</td>
                  <td className="py-3.5 px-4 text-[#24362D]">{row.rag}</td>
                  <td className="py-3.5 px-4 text-[#24362D]">{row.audit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* REGISTRE DES SOURCES */}
      {tab === 'sources' && (
        <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Titre</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Fiabilité</th>
                <th className="py-3 px-4">Vérif.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {sources.map((s) => (
                <tr key={`${s.sourceType}-${s.id}`}>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#C24A00]">{s.uid}</td>
                  <td className="py-3 px-4 font-medium text-[#0B3D26]">{s.title}</td>
                  <td className="py-3 px-4 text-[#5C6F65]">
                    {s.sourceType === 'procedure' ? 'Démarche' : 'Document'}
                  </td>
                  <td className={`py-3 px-4 ${CLASSIFICATION_META[s.classification].color}`}>
                    {CLASSIFICATION_META[s.classification].label}
                  </td>
                  <td className="py-3 px-4">
                    <ReliabilityLabel status={s.reliabilityStatus} compact />
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#5C6F65]">
                    {s.lastVerifiedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SUPERVISION DES MODULES */}
      {tab === 'supervision' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { name: 'Module A — Assistant IA (RAG)', mode: `Serveur Express · ${aiSettings.activeModel}`, state: 'Opérationnel (clé serveur requise)' },
            { name: 'Module B — Services', mode: 'Référentiel 15 domaines · cache local', state: 'Opérationnel' },
            { name: 'Module C — Admin ministériel', mode: 'Cloisonnement RBAC actif côté serveur', state: 'Opérationnel (approbation de service requise)' },
            { name: 'Module D — Intelligence', mode: 'Agrégation temps réel sur la base active', state: 'Opérationnel' },
          ].map((mod) => (
            <div key={mod.name} className="bg-white border border-[#DCE4DF] p-5 space-y-1.5">
              <h2 className="text-sm font-semibold text-[#0B3D26] font-sans">{mod.name}</h2>
              <p className="text-xs text-[#5C6F65] font-mono">{mod.mode}</p>
              <p className="text-xs text-[#0E8A4E] font-medium pt-1">{mod.state}</p>
            </div>
          ))}
        </div>
      )}

      {/* PARAMÈTRES IA */}
      {tab === 'ia' && (
        <div className="bg-white border border-[#DCE4DF] p-6 space-y-6 max-w-2xl">
          <div className="flex items-start gap-3 pb-4 border-b border-[#EEF3F0]">
            <ShieldCheck className="w-5 h-5 text-[#0E8A4E] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                Garde-fous du moteur IA
              </h2>
              <p className="text-xs text-[#5C6F65] mt-1">
                Couche LLM interchangeable exécutée exclusivement côté serveur. Modèle actif :{' '}
                <span className="font-mono text-[#0B3D26]">{aiSettings.activeModel}</span>.
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#EEF3F0]">
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B3D26]">
                  Ancrage documentaire strict (anti-hallucination)
                </p>
                <p className="text-xs text-[#5C6F65] mt-0.5">
                  Refuse de répondre lorsqu&apos;aucune source autorisée suffisante n&apos;est présente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleSetting('strictGrounding')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer shrink-0 ${
                  aiSettings.strictGrounding
                    ? 'bg-[#0E8A4E] text-white'
                    : 'bg-[#EEF3F0] text-[#41544A]'
                }`}
              >
                {aiSettings.strictGrounding ? 'Activé' : 'Désactivé'}
              </button>
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B3D26]">
                  Approbation du service requise avant publication publique
                </p>
                <p className="text-xs text-[#5C6F65] mt-0.5">
                  Aucun brouillon ni classement IA ne peut être diffusé sans approbation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleSetting('requireHumanValidationForPublic')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer shrink-0 ${
                  aiSettings.requireHumanValidationForPublic
                    ? 'bg-[#0E8A4E] text-white'
                    : 'bg-[#EEF3F0] text-[#41544A]'
                }`}
              >
                {aiSettings.requireHumanValidationForPublic ? 'Activé' : 'Désactivé'}
              </button>
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0B3D26]">
                  Seuil d&apos;alerte d&apos;obsolescence documentaire
                </p>
                <p className="text-xs text-[#5C6F65] mt-0.5">
                  Toute fiche plus ancienne est signalée comme « Ancienne · À re-vérifier ».
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#0B3D26]">
                {aiSettings.outdatedThresholdDays} jours
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PAIEMENTS & RAPPROCHEMENT */}
      {tab === 'paiements' && <SuperadminPaymentsPanel ctx={ctx} />}

      {/* BASE DE DONNÉES & SCRIPTS SQL */}
      {tab === 'database' && <SuperadminDatabasePanel ctx={ctx} />}
    </div>
  );
}
