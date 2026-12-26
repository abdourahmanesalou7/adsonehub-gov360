import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { ActiveSessionContext, AuthStatusResponse, PlatformUser } from '../../types/domain';
import {
  bootstrapSuperadmin,
  fetchAuthStatus,
  loginAccount,
  registerCitizen,
} from '../../lib/api';

interface AuthModalProps {
  open: boolean;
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

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPassword('');
    setConfirmPassword('');
    fetchAuthStatus()
      .then((res) => {
        setStatus(res);
        if (!res.superadminClaimed && !res.envPasscodeConfigured) {
          setMode('bootstrap');
        } else {
          setMode('login');
        }
      })
      .catch(() => {
        // Keep default login form if status check fails momentarily
      });
  }, [open]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Authentification sécurisée ADS GOV360"
    >
      <div className="bg-white border border-[#DCE4DF] w-full max-w-md rounded-sm shadow-2xl overflow-hidden animate-gov-in">
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-[#C24A00] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Session chiffrée en mémoire
              </p>
              <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] mt-0.5">
                {mode === 'login'
                  ? 'Connexion sécurisée'
                  : mode === 'register'
                  ? 'Créer un compte citoyen'
                  : 'Activer le compte Superadmin'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-1 bg-[#EEF3F0] p-1 rounded-sm text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 font-semibold rounded-sm cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0B3D26] shadow-xs' : 'text-[#41544A]'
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
              className={`flex-1 py-1.5 font-semibold rounded-sm cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#0B3D26] shadow-xs' : 'text-[#41544A]'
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
                className={`flex-1 py-1.5 font-semibold rounded-sm cursor-pointer ${
                  mode === 'bootstrap' ? 'bg-white text-[#0B3D26] shadow-xs' : 'text-[#C24A00]'
                }`}
              >
                Activer Admin
              </button>
            )}
          </div>

          {mode === 'bootstrap' && (
            <div className="bg-[#E6F4EC]/70 border border-[#0E8A4E]/25 px-3.5 py-2.5 text-[11px] text-[#0B3D26] leading-relaxed">
              Première configuration : définissez le mot de passe du compte{' '}
              <strong>Superadministrateur</strong>. Ce formulaire se verrouille automatiquement dès
              sa validation.
            </div>
          )}

          {error && (
            <div className="bg-[#FEE2E2] border border-[#DC2626]/25 text-[#991B1B] px-3 py-2 text-xs rounded-sm">
              {error}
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
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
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
                  placeholder="prenom.nom@gouv.ne"
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                Mot de passe * (min. 8 caractères, lettres &amp; chiffres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
              />
            </div>

            {(mode === 'register' || mode === 'bootstrap') && (
              <div>
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Confirmer le mot de passe *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm focus:border-[#0B3D26] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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
            Les mots de passe sont protégés par hachage sécurisé côté serveur (scrypt) et le jeton
            de session reste strictement en mémoire vive pendant votre navigation.
          </p>
        </div>
      </div>
    </div>
  );
}
