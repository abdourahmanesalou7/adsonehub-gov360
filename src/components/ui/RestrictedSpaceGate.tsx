import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import type { ActiveSessionContext, AppView } from '../../types/domain';
import { getSpaceLabel } from '../../lib/rbac';
import { ROLE_LABELS } from './Shared';

interface RestrictedSpaceGateProps {
  view: AppView;
  ctx: ActiveSessionContext;
  onOpenAuth: () => void;
  onReturnHome: () => void;
}

export function RestrictedSpaceGate({
  view,
  ctx,
  onOpenAuth,
  onReturnHome,
}: RestrictedSpaceGateProps) {
  const info = getSpaceLabel(view);

  return (
    <section className="max-w-[680px] mx-auto px-4 sm:px-6 py-20 animate-gov-in">
      <div className="bg-white border border-[#DCE4DF] shadow-[0_2px_14px_rgba(11,61,38,0.05)] overflow-hidden">
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
        <div className="p-8 sm:p-10 space-y-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-sm bg-[#EEF3F0] border border-[#DCE4DF] flex items-center justify-center text-[#0B3D26]">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C24A00]">
              Accès réservé · Contrôle d&apos;habilitation
            </p>
            <h1 className="font-serif-display text-3xl font-semibold text-[#0B3D26]">
              {info.title}
            </h1>
            <p className="text-sm text-[#41544A] leading-relaxed max-w-lg mx-auto">
              {info.subtitle}
            </p>
          </div>

          <div className="bg-[#F7FAF8] border border-[#DCE4DF] p-4 text-left text-xs space-y-1.5">
            <p className="font-semibold text-[#0B3D26] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0E8A4E] shrink-0" aria-hidden="true" />
              Profils autorisés
            </p>
            <p className="text-[#41544A]">{info.requiredProfiles}</p>
            {ctx.authenticated && (
              <p className="pt-1 text-[#991B1B] font-medium">
                Votre compte actuel ({ROLE_LABELS[ctx.role]}) ne dispose pas des droits requis pour ouvrir cet espace.
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-xs font-semibold rounded-sm transition-colors cursor-pointer"
            >
              {ctx.authenticated ? 'Changer de compte autorisé' : 'Connexion sécurisée'}
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="w-full sm:w-auto px-5 py-2.5 bg-white hover:bg-[#EEF3F0] text-[#0B3D26] border border-[#C5D1C9] text-xs font-semibold rounded-sm transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Retour à l&apos;accueil
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
