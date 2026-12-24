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
import { submitReport } from '../../lib/api';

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

const ROLE_LABELS: Record<UserRole, string> = {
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
}: {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  onChange: (next: ActiveSessionContext) => void;
}) {
  const needsMinistry =
    ctx.role === 'redacteur' ||
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel';

  const handleRoleChange = (role: UserRole) => {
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
      userName: `${ROLE_LABELS[role]} (Démo)`,
      role,
      ministryId,
      clearanceLabel: clearanceLabels[role],
    });
  };

  return (
    <div className="bg-[#EFEBE1] border-b border-[#E2DCD0] no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#0B1F3A]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#1F6E4A] shrink-0" aria-hidden="true" />
          <span className="font-medium">Simulation RBAC (démonstration)</span>
          <span className="text-[#64748B] hidden md:inline" aria-hidden="true">·</span>
          <span className="text-[#475569] hidden md:inline">
            Habilitation active : {ctx.clearanceLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="gov360-role-select">
            Rôle simulé
          </label>
          <select
            id="gov360-role-select"
            value={ctx.role}
            onChange={(e) => handleRoleChange(e.target.value as UserRole)}
            className="bg-white border border-[#CBD5E1] text-[#0B1F3A] rounded-sm px-2.5 py-1.5 text-xs font-medium min-h-[34px]"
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
                onChange={(e) => onChange({ ...ctx, ministryId: e.target.value })}
                className="bg-white border border-[#CBD5E1] text-[#0B1F3A] rounded-sm px-2.5 py-1.5 text-xs font-medium max-w-[240px] truncate min-h-[34px]"
              >
                {ministries.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.acronym} — {m.name}
                  </option>
                ))}
              </select>
            </>
          )}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="bg-white border border-[#E2DCD0] w-full max-w-lg rounded-sm p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2DCD0]">
          <div>
            <h3
              id="report-modal-title"
              className="font-serif-display text-2xl font-semibold text-[#0B1F3A] flex items-center gap-2"
            >
              <Flag className="w-4 h-4 text-[#B08D57]" aria-hidden="true" />
              Signaler une information
            </h3>
            <p className="text-xs text-[#64748B] mt-1">{target.targetTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="p-2 text-[#475569] hover:text-[#0B1F3A] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#1F6E4A] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#0B1F3A]">
              Signalement enregistré dans la file de vérification.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="report-reason"
                className="block text-xs font-medium text-[#0B1F3A] mb-1.5"
              >
                Motif du signalement
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ContentReport['reason'])}
                className="w-full border border-[#CBD5E1] bg-[#FCFBF8] px-3 py-2 text-sm text-[#0B1F3A] rounded-sm"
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
                className="block text-xs font-medium text-[#0B1F3A] mb-1.5"
              >
                Précisions utiles pour le service de vérification
              </label>
              <textarea
                id="report-comment"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Décrivez l'élément à vérifier ou la référence réglementaire observée..."
                className="w-full border border-[#CBD5E1] bg-[#FCFBF8] px-3 py-2 text-sm text-[#0B1F3A] rounded-sm"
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
                className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0B1F3A] transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold bg-[#0B1F3A] text-[#F8F6F1] rounded-sm hover:bg-[#122B4F] transition-colors disabled:opacity-60"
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
