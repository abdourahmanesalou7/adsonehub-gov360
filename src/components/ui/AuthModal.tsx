import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { ActiveSessionContext, AuthStatusResponse, PlatformUser } from '../../types/domain';
import {
  bootstrapSuperadmin,
  fetchAuthStatus,
  loginAccount,
  registerCitizen,
} from '../../lib/api';

interface AuthModalProps {
  open: boolean;
  initialEmail?: string;
  onClose: () => void;
  onAuthenticated: (user: PlatformUser, nextCtx: ActiveSessionContext) => void;
}

function clearanceForRole(role: PlatformUser['role']): string {
  switch (role) {
    case 'citoyen':
      return 'Accès public';
    case 'redacteur':
      return 'Interne (ministère)';
    case 'validateur':
      return 'Confidentiel (ministère)';
    case 'admin_ministeriel':
      return 'Accès restreint (ministère)';
    case 'decideur':
      return 'Transverse stratégique';
    case 'superadmin':
      return 'Supervision globale';
  }
}

export function AuthModal({ open, initialEmail = '', onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setMode('login');
    if (initialEmail) {
      setEmail(initialEmail);
    }
    fetchAuthStatus()
      .then((res) => {
        setStatus(res);
      })
      .catch(() => {
        // Keep default login form if status check fails momentarily
      });
  }, [open, initialEmail]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const canBootstrap = Boolean(status && !status.superadminClaimed && !status.envPasscodeConfigured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if ((mode === 'register' || mode === 'bootstrap') && password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      let res: { token: string; expiresAt: string; user: PlatformUser };
      if (mode === 'login') {
        res = await loginAccount({ email: email.trim(), password });
      } else if (mode === 'register') {
        res = await registerCitizen({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
      } else {
        res = await bootstrapSuperadmin({
          password,
          fullName: fullName.trim() || undefined,
          email: email.trim() || undefined,
        });
      }

      onAuthenticated(res.user, {
        userId: res.user.id,
        userEmail: res.user.email,
        userName: res.user.fullName,
        role: res.user.role,
        ministryId: res.user.ministryId,
        clearanceLabel: clearanceForRole(res.user.role),
        authenticated: true,
        authMethod: 'session_token',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentification impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Authentification sécurisée ADS GOV360"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#DCE2DE] w-full max-w-md rounded-sm shadow-[var(--shadow-elevated)] overflow-hidden animate-gov-in">
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-sm bg-white border border-[#E5D7BC] p-1.5 flex items-center justify-center shrink-0 shadow-[var(--shadow-subtle)]">
                <img
                  src="/assets/aistudio/image_6f3b22af.png"
                  alt="République du Niger"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B84600] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  ADS GOV360 · Accès sécurisé
                </p>
                <h2 className="font-serif-display text-[26px] font-semibold text-[#052014] leading-tight">
                  {mode === 'login'
                    ? 'Connexion au compte'
                    : mode === 'register'
                    ? 'Compte citoyen'
                    : 'Activer Superadmin'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 text-[#5B6F65] hover:text-[#052014] hover:bg-[#ECF0ED] rounded-sm transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 font-semibold rounded-sm cursor-pointer transition-all ${
                mode === 'login' ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]' : 'text-[#3F5349]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 font-semibold rounded-sm cursor-pointer transition-all ${
                mode === 'register' ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]' : 'text-[#3F5349]'
              }`}
            >
              Inscription
            </button>
            {canBootstrap && (
              <button
                type="button"
                onClick={() => {
                  setMode('bootstrap');
                  setError(null);
                }}
                className={`flex-1 py-2 font-semibold rounded-sm cursor-pointer transition-all ${
                  mode === 'bootstrap' ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]' : 'text-[#B84600]'
                }`}
              >
                Activer Admin
              </button>
            )}
          </div>

          {mode === 'login' && canBootstrap && (
            <div className="bg-[#FFF8F1] border border-[#E05A00]/25 px-3.5 py-2.5 text-[11px] text-[#7A3200] rounded-sm flex items-start justify-between gap-2">
              <span className="leading-relaxed">
                Première installation : le mot de passe du compte{' '}
                <strong>Superadministrateur</strong> n&apos;est pas encore défini.
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode('bootstrap');
                  setError(null);
                }}
                className="shrink-0 font-semibold text-[#C24A00] underline cursor-pointer"
              >
                Activer
              </button>
            </div>
          )}

          {mode === 'bootstrap' && (
            <div className="bg-[#E6F4EC]/75 border border-[#0E8A4E]/25 px-3.5 py-2.5 text-[11px] text-[#0B3D26] rounded-sm leading-relaxed">
              Définissez le mot de passe initial du compte <strong>Superadministrateur</strong>. Ce
              formulaire se verrouille automatiquement après validation et vous pourrez ensuite
              activer les mots de passe des autres rôles dans <strong>Comptes</strong>.
            </div>
          )}

          {error && (
            <div className="bg-[#FEF2F2] border border-[#DC2626]/25 text-[#991B1B] px-3.5 py-2.5 text-xs rounded-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {(mode === 'register' || mode === 'bootstrap') && (
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Nom complet {mode === 'bootstrap' ? '(optionnel)' : '*'}
                </label>
                <input
                  type="text"
                  required={mode === 'register'}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Aminatou Moussa"
                  autoComplete="name"
                  className="w-full border border-[#C5D1C9] px-3 py-2.5 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
              </div>
            )}

            {mode !== 'bootstrap' && (
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom.nom@gov.ne"
                  autoComplete="email"
                  className="w-full border border-[#C5D1C9] px-3 py-2.5 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                Mot de passe *{mode !== 'login' ? ' (min. 8 caractères, lettres & chiffres)' : ''}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full border border-[#C5D1C9] pl-3 pr-10 py-2.5 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {(mode === 'register' || mode === 'bootstrap') && (
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Confirmer le mot de passe *
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className="w-full border border-[#C5D1C9] px-3 py-2.5 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {mode === 'login' ? (
                <Lock className="w-3.5 h-3.5" />
              ) : mode === 'register' ? (
                <UserPlus className="w-3.5 h-3.5" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              <span>
                {busy
                  ? 'Vérification en cours…'
                  : mode === 'login'
                  ? 'Se connecter'
                  : mode === 'register'
                  ? 'Créer mon compte'
                  : 'Activer et ouvrir la session'}
              </span>
            </button>
          </form>

          <p className="text-[11px] text-[#5C6F65] leading-relaxed border-t border-[#EEF3F0] pt-3">
            Tous les rôles (citoyen, rédacteur, validateur, admin ministériel, décideur et
            superadministrateur) se connectent ici avec leur adresse e-mail et leur mot de passe
            chiffré (scrypt).
          </p>
        </div>
      </div>
    </div>
  );
}
