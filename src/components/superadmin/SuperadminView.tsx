import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  FileSignature,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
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
  changeAccountPassword,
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
import { SuperadminSignatoriesPanel } from './SuperadminSignatoriesPanel';
import { SuperadminCatalogPanel } from './SuperadminCatalogPanel';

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
  onOpenAuthWithEmail?: (email: string) => void;
}

type SuperTab =
  | 'audit'
  | 'catalogue'
  | 'paiements'
  | 'ministeres'
  | 'signataires'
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
  onOpenAuthWithEmail,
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
  const [uPassMode, setUPassMode] = useState<'auto' | 'manual'>('auto');
  const [uPassword, setUPassword] = useState('');
  const [uShowPass, setUShowPass] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);

  // One-time revealed credentials card (never persisted in browser storage)
  const [revealedCred, setRevealedCred] = useState<{
    fullName: string;
    email: string;
    role: UserRole;
    password: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Password reset modal for existing user
  const [pwdTarget, setPwdTarget] = useState<PlatformUser | null>(null);
  const [pwdMode, setPwdMode] = useState<'auto' | 'manual'>('auto');
  const [pwdValue, setPwdValue] = useState('');
  const [pwdShow, setPwdShow] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const canViewAudit = ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel';
  const canManageUsers = ctx.role === 'superadmin' || ctx.role === 'admin_ministeriel';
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
    setCreatingUser(true);
    try {
      const res = await createAdminUser(ctx, {
        fullName: uName.trim(),
        email: uEmail.trim(),
        role: uRole,
        ministryId: isSuperadmin ? uMin : ctx.ministryId,
        ...(uPassMode === 'auto'
          ? { generateTempPassword: true }
          : { password: uPassword }),
      });
      setUsers((prev) => [res.user, ...prev]);
      const issuedPassword = res.temporaryPassword || (uPassMode === 'manual' ? uPassword : '');
      if (issuedPassword) {
        setRevealedCred({
          fullName: res.user.fullName,
          email: res.user.email,
          role: res.user.role,
          password: issuedPassword,
        });
      }
      setUName('');
      setUEmail('');
      setUPassword('');
      setUShowPass(false);
      setShowAddUser(false);
      setStatusMsg(
        `Compte « ${res.user.email} » créé${issuedPassword ? ' avec mot de passe activé.' : '.'}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création refusée.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdTarget) return;
    setPwdError(null);
    setPwdBusy(true);
    try {
      const res = await changeAccountPassword(ctx, {
        userId: pwdTarget.id,
        ...(pwdMode === 'auto'
          ? { generateTempPassword: true }
          : { newPassword: pwdValue }),
      });
      setUsers((prev) => prev.map((x) => (x.id === res.user.id ? res.user : x)));
      const issued = res.temporaryPassword || (pwdMode === 'manual' ? pwdValue : '');
      if (issued) {
        setRevealedCred({
          fullName: res.user.fullName,
          email: res.user.email,
          role: res.user.role,
          password: issued,
        });
      }
      setStatusMsg(`Mot de passe activé pour « ${res.user.email} ».`);
      setPwdTarget(null);
      setPwdValue('');
      setPwdShow(false);
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Impossible de mettre à jour le mot de passe.');
    } finally {
      setPwdBusy(false);
    }
  };

  const getMinistryLabel = (id: string) => {
    if (id === 'all') return 'Transverse';
    const found = ministries.find((m) => m.id === id);
    return found ? `${found.acronym}` : id;
  };

  const canManageTargetUser = (u: PlatformUser) => {
    if (isSuperadmin) return true;
    return (
      ctx.role === 'admin_ministeriel' &&
      u.ministryId === ctx.ministryId &&
      u.role !== 'superadmin' &&
      u.role !== 'decideur'
    );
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
    { id: 'catalogue', label: 'Catalogue (49)', icon: Layers },
    { id: 'paiements', label: 'Paiements & Rapprochement', icon: Wallet },
    { id: 'ministeres', label: `Ministères (${ministries.length})`, icon: Building2 },
    { id: 'signataires', label: 'Ministres & Signatures', icon: FileSignature },
    { id: 'utilisateurs', label: 'Comptes', icon: Users },
    { id: 'rbac', label: 'Matrice RBAC', icon: ShieldCheck },
    { id: 'sources', label: 'Sources', icon: Database },
    { id: 'database', label: 'Base & SQL', icon: HardDrive },
    { id: 'supervision', label: 'Modules', icon: Activity },
    { id: 'ia', label: 'Paramètres IA', icon: Settings },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-gov-in">
      <div className="pb-7 border-b border-[#DCE2DE] space-y-2.5">
        <div className="gov-masthead-accent mb-3" aria-hidden="true" />
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
          Gouvernance globale &amp; supervision
        </p>
        <h1 className="font-serif-display text-3xl sm:text-[42px] font-semibold text-[#052014] leading-[1.08] tracking-[-0.015em]">
          Console Superadministrateur
        </h1>
        <p className="text-sm text-[#3F5349] leading-relaxed max-w-3xl">
          Gestion des ministères, comptes utilisateurs, permissions RBAC, registre unifié des
          sources documentaires et paramètres d&apos;encadrement de l&apos;IA.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm">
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap transition-all ${
                active
                  ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                  : 'text-[#3F5349] hover:text-[#052014]'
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
          {revealedCred && (
            <div className="bg-[#0B3D26] text-white rounded-sm overflow-hidden shadow-lg border border-[#0B3D26]">
              <div className="h-1 grid grid-cols-3">
                <div className="bg-[#E05A00]" />
                <div className="bg-white" />
                <div className="bg-[#0E8A4E]" />
              </div>
              <div className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFD9BA] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#F07218]" />
                    Identifiants de connexion prêts (affichés une seule fois)
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {revealedCred.fullName} · {ROLE_LABELS[revealedCred.role]}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono bg-white/10 border border-white/15 px-3 py-2 rounded-sm">
                    <span>
                      <span className="text-[#DCE9E2]">E-mail :</span>{' '}
                      <strong className="text-white">{revealedCred.email}</strong>
                    </span>
                    <span className="text-white/40">|</span>
                    <span>
                      <span className="text-[#DCE9E2]">Mot de passe :</span>{' '}
                      <strong className="text-[#FFD9BA] select-all">{revealedCred.password}</strong>
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard
                        .writeText(`E-mail: ${revealedCred.email}\nMot de passe: ${revealedCred.password}`)
                        .catch(() => {});
                      setCopiedCred(true);
                      setTimeout(() => setCopiedCred(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-[#0B3D26] hover:bg-[#EEF3F0] text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    {copiedCred ? <Check className="w-3.5 h-3.5 text-[#0E8A4E]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCred ? 'Copié' : 'Copier'}
                  </button>
                  {onOpenAuthWithEmail && (
                    <button
                      type="button"
                      onClick={() => onOpenAuthWithEmail(revealedCred.email)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#E05A00] hover:bg-[#F07218] text-white text-xs font-semibold rounded-sm cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Se connecter avec ce compte
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Fermer"
                    onClick={() => setRevealedCred(null)}
                    className="p-2 text-white/70 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {users.some((u) => !u.hasPassword) && (
            <div className="bg-[#FFF8F1] border border-[#E05A00]/30 px-4 py-3 rounded-sm flex items-start gap-2.5 text-xs text-[#7A3200]">
              <AlertTriangle className="w-4 h-4 text-[#E05A00] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>
                  {users.filter((u) => !u.hasPassword).length} compte(s) sans mot de passe activé.
                </strong>{' '}
                Pour vous connecter avec un rôle, cliquez sur <strong>« Mot de passe »</strong> sur
                sa ligne afin de définir ou générer un mot de passe sécurisé.
              </p>
            </div>
          )}

          {canManageUsers && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#5C6F65]">
                Périmètre géré :{' '}
                <strong className="text-[#0B3D26]">
                  {isSuperadmin ? 'Tous les ministères (Superadmin)' : getMinistryLabel(ctx.ministryId)}
                </strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setUMin(isSuperadmin ? ministries[0]?.id || 'min-int' : ctx.ministryId);
                  setShowAddUser((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-xs font-semibold rounded-sm transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nouveau compte agent
              </button>
            </div>
          )}

          {showAddUser && canManageUsers && (
            <form
              onSubmit={handleAddUser}
              className="bg-white border border-[#DCE4DF] p-5 space-y-4 rounded-sm shadow-[0_4px_16px_rgba(11,61,38,0.04)]"
            >
              <div className="flex items-center justify-between border-b border-[#EEF3F0] pb-3">
                <h3 className="text-sm font-semibold text-[#0B3D26]">
                  Créer et activer un nouveau compte
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="text-xs text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                >
                  Fermer
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#41544A] mb-1">
                    Nom complet *
                  </label>
                  <input
                    required
                    placeholder="Ex. Abdoulkader Djibo"
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#41544A] mb-1">
                    Adresse e-mail *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="prenom.nom@gov.ne"
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#41544A] mb-1">
                    Rôle
                  </label>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                  >
                    <option value="redacteur">Agent rédacteur</option>
                    <option value="validateur">Chef de service validateur</option>
                    <option value="admin_ministeriel">Admin ministériel</option>
                    {isSuperadmin && <option value="decideur">Responsable décisionnel</option>}
                    {isSuperadmin && <option value="superadmin">Superadministrateur</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#41544A] mb-1">
                    Ministère
                  </label>
                  {isSuperadmin && uRole !== 'decideur' && uRole !== 'superadmin' ? (
                    <select
                      value={uMin}
                      onChange={(e) => setUMin(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-2.5 py-2 text-xs rounded-sm bg-white"
                    >
                      {ministries.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.acronym} — {m.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="border border-[#DCE4DF] bg-[#F7FAF8] px-2.5 py-2 text-xs text-[#41544A] rounded-sm">
                      {uRole === 'decideur' || uRole === 'superadmin'
                        ? 'Transverse (État)'
                        : getMinistryLabel(ctx.ministryId)}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-[#F7FAF8] border border-[#DCE4DF] p-3.5 rounded-sm space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold text-[#0B3D26] inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#E05A00]" />
                    Mot de passe initial :
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="uPassMode"
                      checked={uPassMode === 'auto'}
                      onChange={() => setUPassMode('auto')}
                    />
                    <span>Générer un mot de passe temporaire sécurisé</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="uPassMode"
                      checked={uPassMode === 'manual'}
                      onChange={() => setUPassMode('manual')}
                    />
                    <span>Définir manuellement</span>
                  </label>
                </div>

                {uPassMode === 'manual' && (
                  <div className="max-w-sm relative">
                    <input
                      type={uShowPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={uPassword}
                      onChange={(e) => setUPassword(e.target.value)}
                      placeholder="Min. 8 caractères (lettres & chiffres)"
                      className="w-full bg-white border border-[#C5D1C9] pl-3 pr-9 py-2 text-xs rounded-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setUShowPass((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                    >
                      {uShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="px-4 py-2 border border-[#C5D1C9] text-[#41544A] text-xs font-semibold rounded-sm cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-5 py-2 bg-[#0E8A4E] hover:bg-[#0B3D26] text-white text-xs font-semibold rounded-sm disabled:opacity-60 cursor-pointer"
                >
                  {creatingUser ? 'Création…' : 'Créer & activer le compte'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#DCE4DF] overflow-x-auto rounded-sm">
            <table className="w-full text-left border-collapse min-w-[780px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE4DF] bg-[#F7FAF8] text-[11px] font-semibold text-[#5C6F65]">
                  <th className="py-3 px-4">Utilisateur</th>
                  <th className="py-3 px-4">Rôle</th>
                  <th className="py-3 px-4">Périmètre</th>
                  <th className="py-3 px-4">Mot de passe</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0]">
                {users.map((u) => {
                  const editable = canManageTargetUser(u);
                  return (
                    <tr key={u.id} className="hover:bg-[#FAFCFB] transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0B3D26]">{u.fullName}</p>
                        <p className="font-mono text-[11px] text-[#5C6F65]">{u.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        {editable ? (
                          <select
                            aria-label={`Rôle de ${u.fullName}`}
                            value={u.role}
                            onChange={async (e) => {
                              try {
                                const res = await updateAdminUser(ctx, u.id, {
                                  role: e.target.value as UserRole,
                                });
                                setUsers((prev) =>
                                  prev.map((x) => (x.id === u.id ? res.user : x))
                                );
                                setStatusMsg(
                                  `Rôle de « ${res.user.fullName} » mis à jour : ${ROLE_LABELS[res.user.role]}.`
                                );
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Impossible de modifier le rôle.'
                                );
                              }
                            }}
                            className="bg-white border border-[#DCE4DF] hover:border-[#0B3D26] rounded-sm px-2 py-1 text-xs text-[#0B3D26] cursor-pointer"
                          >
                            <option value="redacteur">Agent rédacteur</option>
                            <option value="validateur">Chef de service validateur</option>
                            <option value="admin_ministeriel">Admin ministériel</option>
                            {isSuperadmin && <option value="decideur">Responsable décisionnel</option>}
                            {isSuperadmin && <option value="superadmin">Superadministrateur</option>}
                          </select>
                        ) : (
                          ROLE_LABELS[u.role]
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#41544A]">
                        {getMinistryLabel(u.ministryId)}
                      </td>
                      <td className="py-3 px-4">
                        {u.hasPassword ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/25 rounded-sm">
                            <ShieldCheck className="w-3 h-3 text-[#0E8A4E]" />
                            Activé
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#FFF3E8] text-[#B84500] border border-[#E05A00]/25 rounded-sm">
                            <KeyRound className="w-3 h-3 text-[#E05A00]" />
                            Non défini
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 font-medium ${
                          u.active ? 'text-[#0E8A4E]' : 'text-[#991B1B]'
                        }`}
                      >
                        {u.active ? 'Actif' : 'Suspendu'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {editable ? (
                          <div className="inline-flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setPwdTarget(u);
                                setPwdMode('auto');
                                setPwdValue('');
                                setPwdShow(false);
                                setPwdError(null);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-sm border transition-colors cursor-pointer ${
                                u.hasPassword
                                  ? 'bg-white border-[#C5D1C9] text-[#0B3D26] hover:border-[#E05A00] hover:text-[#C24A00]'
                                  : 'bg-[#E05A00] border-[#E05A00] text-white hover:bg-[#C24A00]'
                              }`}
                            >
                              <KeyRound className="w-3 h-3" />
                              Mot de passe
                            </button>
                            {u.hasPassword && onOpenAuthWithEmail && (
                              <button
                                type="button"
                                onClick={() => onOpenAuthWithEmail(u.email)}
                                title="Se connecter avec ce compte"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#F7FAF8] border border-[#DCE4DF] text-[#0B3D26] hover:border-[#0B3D26] rounded-sm cursor-pointer"
                              >
                                <LogIn className="w-3 h-3" />
                                Connexion
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await updateAdminUser(ctx, u.id, {
                                    active: !u.active,
                                  });
                                  setUsers((prev) =>
                                    prev.map((x) => (x.id === u.id ? res.user : x))
                                  );
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : 'Action refusée.'
                                  );
                                }
                              }}
                              className="text-[#41544A] hover:text-[#991B1B] font-medium cursor-pointer"
                            >
                              {u.active ? 'Suspendre' : 'Réactiver'}
                            </button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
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

      {/* CATALOGUE NATIONAL & FORMULAIRES */}
      {tab === 'catalogue' && <SuperadminCatalogPanel ctx={ctx} ministries={ministries} />}

      {/* PAIEMENTS & RAPPROCHEMENT */}
      {tab === 'paiements' && <SuperadminPaymentsPanel ctx={ctx} />}

      {/* MINISTRES, SIGNATURES NUMÉRIQUES & CIRCUITS MULTI-ÉTAPES */}
      {tab === 'signataires' && <SuperadminSignatoriesPanel ctx={ctx} ministries={ministries} />}

      {/* BASE DE DONNÉES & SCRIPTS SQL */}
      {tab === 'database' && <SuperadminDatabasePanel ctx={ctx} />}

      {/* PASSWORD PROVISIONING / RESET MODAL */}
      {pwdTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/70 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPwdTarget(null);
          }}
        >
          <div className="bg-white border border-[#DCE4DF] w-full max-w-md rounded-sm shadow-2xl overflow-hidden animate-gov-in">
            <div className="h-[3px] w-full grid grid-cols-3">
              <div className="bg-[#E05A00]" />
              <div className="bg-white" />
              <div className="bg-[#0E8A4E]" />
            </div>
            <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#C24A00] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    Activation des identifiants
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                    {pwdTarget.hasPassword ? 'Réinitialiser le mot de passe' : 'Définir le mot de passe'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPwdTarget(null)}
                  className="p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#F7FAF8] border border-[#DCE4DF] p-3 rounded-sm text-xs space-y-0.5">
                <p className="font-semibold text-[#0B3D26]">{pwdTarget.fullName}</p>
                <p className="font-mono text-[#5C6F65]">{pwdTarget.email}</p>
                <p className="text-[11px] text-[#0E8A4E]">
                  {ROLE_LABELS[pwdTarget.role]} · {getMinistryLabel(pwdTarget.ministryId)}
                </p>
              </div>

              {pwdError && (
                <div className="bg-[#FEF2F2] border border-[#DC2626]/25 text-[#991B1B] px-3 py-2 text-xs rounded-sm">
                  {pwdError}
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <label className="flex items-start gap-2.5 p-3 border border-[#DCE4DF] rounded-sm cursor-pointer hover:border-[#0B3D26]">
                  <input
                    type="radio"
                    name="pwdMode"
                    checked={pwdMode === 'auto'}
                    onChange={() => setPwdMode('auto')}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="font-semibold text-[#0B3D26] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#E05A00]" />
                      Générer un mot de passe temporaire sécurisé
                    </p>
                    <p className="text-[11px] text-[#5C6F65] mt-0.5">
                      Créé aléatoirement côté serveur et affiché une seule fois pour copie.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 border border-[#DCE4DF] rounded-sm cursor-pointer hover:border-[#0B3D26]">
                  <input
                    type="radio"
                    name="pwdMode"
                    checked={pwdMode === 'manual'}
                    onChange={() => setPwdMode('manual')}
                    className="mt-0.5"
                  />
                  <div className="flex-1">
                    <p className="font-semibold text-[#0B3D26]">Définir un mot de passe personnalisé</p>
                    <p className="text-[11px] text-[#5C6F65] mt-0.5">
                      Minimum 8 caractères combinant lettres et chiffres.
                    </p>
                  </div>
                </label>
              </div>

              {pwdMode === 'manual' && (
                <div className="relative">
                  <input
                    type={pwdShow ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={pwdValue}
                    onChange={(e) => setPwdValue(e.target.value)}
                    placeholder="Saisir le nouveau mot de passe…"
                    className="w-full border border-[#C5D1C9] pl-3 pr-10 py-2.5 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setPwdShow((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                  >
                    {pwdShow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdTarget(null)}
                  className="px-4 py-2 border border-[#C5D1C9] text-[#41544A] text-xs font-semibold rounded-sm cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="px-5 py-2 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-xs font-semibold rounded-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {pwdBusy ? 'Activation…' : 'Activer ce mot de passe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
