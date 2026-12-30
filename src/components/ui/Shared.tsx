import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ContentReport,
  Ministry,
  ReliabilityStatus,
  UserRole,
} from '../../types/domain';
import { RELIABILITY_META } from '../../i18n/locales';
import { setSessionToken, submitReport } from '../../lib/api';

export function ReliabilityLabel({
  status,
  compact = false,
}: {
  status: ReliabilityStatus;
  compact?: boolean;
}) {
  const meta = RELIABILITY_META[status];
  const Icon =
    status === 'official_verified'
      ? CheckCircle2
      : status === 'outdated'
      ? Clock
      : status === 'unavailable'
      ? AlertTriangle
      : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass} ${
        compact ? '' : `px-2.5 py-1 rounded-sm ${meta.surfaceClass}`
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}

export const ROLE_LABELS: Record<UserRole, string> = {
  citoyen: 'Citoyen (public)',
  redacteur: 'Agent rédacteur',
  validateur: 'Chef de service validateur',
  admin_ministeriel: 'Admin ministériel',
  decideur: 'Responsable décisionnel',
  superadmin: 'Superadministrateur',
};

export function WorkspaceRoleBar({
  ctx,
  ministries,
  onChange,
  onOpenAuth,
  onLogout,
}: {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  onChange: (next: ActiveSessionContext) => void;
  onOpenAuth?: () => void;
  onLogout?: () => void;
}) {
  const needsMinistry =
    ctx.role === 'redacteur' ||
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel';

  const handleRoleChange = (role: UserRole) => {
    // Crucial: drop any previous Bearer token so the backend immediately honors the selected role
    setSessionToken(null);

    const ministryId =
      role === 'superadmin' || role === 'decideur'
        ? 'all'
        : ctx.ministryId === 'all'
        ? 'min-int'
        : ctx.ministryId;

    const clearanceLabels: Record<UserRole, string> = {
      citoyen: 'Accès public',
      redacteur: 'Interne (ministère)',
      validateur: 'Confidentiel (ministère)',
      admin_ministeriel: 'Accès restreint (ministère)',
      decideur: 'Transverse stratégique',
      superadmin: 'Supervision globale',
    };

    onChange({
      userName: ROLE_LABELS[role],
      role,
      ministryId,
      clearanceLabel: clearanceLabels[role],
      authenticated: false,
      authMethod: 'workspace_profile',
    });
  };

  const handleMinistryChange = (ministryId: string) => {
    setSessionToken(null);
    onChange({
      ...ctx,
      ministryId,
      authenticated: false,
      authMethod: 'workspace_profile',
    });
  };

  return (
    <div className="bg-[#EEF3F0] border-b border-[#DCE4DF] no-print">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#0B3D26]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0E8A4E] shrink-0" aria-hidden="true" />
          <span className="font-semibold">Espace d&apos;habilitation</span>
          <span className="text-[#7D8F85]" aria-hidden="true">·</span>
          <span className="text-[#41544A]">{ctx.clearanceLabel}</span>
          {ctx.authenticated ? (
            <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#E6F4EC] text-[#0B3D26] border border-[#0E8A4E]/30 rounded-sm">
              Session vérifiée
            </span>
          ) : (
            <span className="px-2 py-0.5 text-[10px] font-medium bg-white text-[#5C6F65] border border-[#C5D1C9] rounded-sm">
              Sélection libre
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="gov360-role-select">
            Habilitation active
          </label>
          <select
            id="gov360-role-select"
            value={ctx.role}
            onChange={(e) => handleRoleChange(e.target.value as UserRole)}
            className="bg-white border border-[#C5D1C9] text-[#0B3D26] rounded-sm px-2.5 py-1.5 text-xs font-medium min-h-[34px] hover:border-[#E05A00] transition-colors cursor-pointer"
          >
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>

          {needsMinistry && (
            <>
              <label className="sr-only" htmlFor="gov360-ministry-select">
                Ministère actif
              </label>
              <select
                id="gov360-ministry-select"
                value={ctx.ministryId === 'all' ? 'min-int' : ctx.ministryId}
                onChange={(e) => handleMinistryChange(e.target.value)}
                className="bg-white border border-[#C5D1C9] text-[#0B3D26] rounded-sm px-2.5 py-1.5 text-xs font-medium max-w-[260px] truncate min-h-[34px] hover:border-[#E05A00] transition-colors cursor-pointer"
              >
                {ministries.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.acronym} — {m.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {ctx.authenticated ? (
            <div className="inline-flex items-center gap-1.5 pl-2 border-l border-[#C5D1C9]">
              <span
                className="text-[11px] font-semibold text-[#0B3D26] max-w-[180px] truncate"
                title={ctx.userEmail || ctx.userName}
              >
                {ctx.userName}
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] bg-white border border-[#991B1B]/25 rounded-sm hover:bg-[#FEE2E2]/40 cursor-pointer"
                >
                  Déconnexion
                </button>
              )}
            </div>
          ) : (
            onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-1.5 text-[11px] font-semibold bg-[#0B3D26] text-white rounded-sm hover:bg-[#E05A00] transition-colors cursor-pointer"
              >
                Connexion sécurisée
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  tone = 'primary',
  requireReason = false,
  reasonLabel = 'Motif (obligatoire)',
  reasonPlaceholder = 'Précisez le motif de cette décision…',
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'approve';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  const handleConfirm = () => {
    if (requireReason && !reason.trim()) {
      setErr('Veuillez renseigner un motif avant de confirmer.');
      return;
    }
    setErr(null);
    onConfirm(reason.trim() || undefined);
    setReason('');
  };

  const confirmClass =
    tone === 'danger'
      ? 'bg-[#991B1B] hover:bg-[#7F1D1D] text-white'
      : tone === 'approve'
      ? 'bg-[#0E8A4E] hover:bg-[#0A6F3E] text-white'
      : 'bg-[#0B3D26] hover:bg-[#115235] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/60 backdrop-blur-[2px] p-4 animate-gov-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[#DCE4DF] w-full max-w-md rounded-sm p-6 shadow-[0_8px_28px_-12px_rgba(11,61,38,0.2)]">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EEF3F0]">
          <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
            {title}
          </h3>
          <button
            type="button"
            onClick={() => {
              setReason('');
              setErr(null);
              onCancel();
            }}
            aria-label="Fermer"
            className="p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#41544A] leading-relaxed mt-4">{description}</p>

        {requireReason && (
          <div className="mt-4">
            <label className="block text-xs font-medium text-[#0B3D26] mb-1.5">
              {reasonLabel}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="w-full border border-[#C5D1C9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0B3D26] rounded-sm"
            />
            {err && <p className="text-xs text-[#991B1B] mt-1">{err}</p>}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#EEF3F0]">
          <button
            type="button"
            onClick={() => {
              setReason('');
              setErr(null);
              onCancel();
            }}
            className="px-4 py-2 text-xs font-medium text-[#41544A] hover:text-[#0B3D26] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className={`px-5 py-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer disabled:opacity-60 ${confirmClass}`}
          >
            {busy ? 'Traitement…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReportIssueModal({
  open,
  onClose,
  ctx,
  target,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  ctx: ActiveSessionContext;
  target: {
    targetType: ContentReport['targetType'];
    targetId: string;
    targetTitle: string;
  } | null;
  onSubmitted: () => void;
}) {
  const [reason, setReason] = useState<ContentReport['reason']>('obsolete');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!open || !target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      setError('Veuillez préciser votre signalement.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitReport(ctx, {
        ...target,
        reason,
        comment: comment.trim(),
      });
      setDone(true);
      onSubmitted();
      setTimeout(() => {
        setDone(false);
        setComment('');
        onClose();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/60 backdrop-blur-[2px] p-4 animate-gov-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="bg-white border border-[#DCE4DF] w-full max-w-lg rounded-sm p-6 shadow-[0_8px_28px_-12px_rgba(11,61,38,0.2)]">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DCE4DF]">
          <div>
            <h3
              id="report-modal-title"
              className="font-serif-display text-2xl font-semibold text-[#0B3D26] flex items-center gap-2"
            >
              <Flag className="w-4 h-4 text-[#E05A00]" aria-hidden="true" />
              Signaler une information
            </h3>
            <p className="text-xs text-[#5C6F65] mt-1">{target.targetTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="p-2 text-[#41544A] hover:text-[#0B3D26] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#0E8A4E] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#0B3D26]">
              Signalement enregistré dans la file de vérification.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="report-reason"
                className="block text-xs font-medium text-[#0B3D26] mb-1.5"
              >
                Motif du signalement
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ContentReport['reason'])}
                className="w-full border border-[#C5D1C9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0B3D26] rounded-sm"
              >
                <option value="obsolete">Information ancienne ou obsolète</option>
                <option value="incorrect">Erreur ou contradiction constatée</option>
                <option value="missing_info">Pièce, tarif ou contact manquant</option>
                <option value="other">Autre observation</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="report-comment"
                className="block text-xs font-medium text-[#0B3D26] mb-1.5"
              >
                Précisions utiles pour le service de vérification
              </label>
              <textarea
                id="report-comment"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Décrivez l'élément à vérifier ou la référence réglementaire observée..."
                className="w-full border border-[#C5D1C9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0B3D26] rounded-sm"
              />
            </div>

            {error && (
              <p className="text-xs text-[#991B1B]" role="alert">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#41544A] hover:text-[#0B3D26] transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold bg-[#0B3D26] text-white rounded-sm hover:bg-[#115235] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Envoi…' : 'Transmettre le signalement'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
