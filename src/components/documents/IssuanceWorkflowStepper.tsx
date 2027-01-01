import {
  CheckCircle2,
  Clock,
  FileSignature,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { IssuanceWorkflowStepState, MinisterSignatureRecord } from '../../types/domain';

interface IssuanceWorkflowStepperProps {
  steps: IssuanceWorkflowStepState[];
  ministerSignature?: MinisterSignatureRecord;
  title?: string;
}

function getStepVisual(status: IssuanceWorkflowStepState['status'], requiresSig?: boolean) {
  switch (status) {
    case 'signe':
      return {
        node: 'bg-[#052014] border-[#052014] text-[#E5D7BC]',
        label: 'text-[#052014]',
        badge: 'text-[#0E6F40]',
        statusText: 'Signé numériquement',
        Icon: FileSignature,
      };
    case 'valide':
      return {
        node: 'bg-[#0E6F40] border-[#0E6F40] text-white',
        label: 'text-[#052014]',
        badge: 'text-[#0E6F40]',
        statusText: 'Validé',
        Icon: CheckCircle2,
      };
    case 'en_cours':
      return {
        node: 'bg-[#E05A00] border-[#E05A00] text-white ring-4 ring-[#E05A00]/15',
        label: 'text-[#052014]',
        badge: 'text-[#B84600]',
        statusText: requiresSig ? 'En attente de signature' : 'En cours',
        Icon: requiresSig ? FileSignature : Clock,
      };
    case 'rejete':
      return {
        node: 'bg-[#991B1B] border-[#991B1B] text-white',
        label: 'text-[#991B1B]',
        badge: 'text-[#991B1B]',
        statusText: 'Rejeté',
        Icon: XCircle,
      };
    case 'renvoye':
      return {
        node: 'bg-[#B45309] border-[#B45309] text-white',
        label: 'text-[#92400E]',
        badge: 'text-[#92400E]',
        statusText: 'Complément requis',
        Icon: RotateCcw,
      };
    default:
      return {
        node: 'bg-white border-[#C2CCC5] text-[#7D8F85]',
        label: 'text-[#5B6F65]',
        badge: 'text-[#7D8F85]',
        statusText: 'En attente',
        Icon: requiresSig ? FileSignature : Clock,
      };
  }
}

export function IssuanceWorkflowStepper({
  steps,
  ministerSignature,
  title = 'Circuit officiel de validation avant délivrance',
}: IssuanceWorkflowStepperProps) {
  if (!steps || steps.length === 0) return null;

  const completedCount = steps.filter((s) => s.status === 'valide' || s.status === 'signe').length;
  const pct = Math.round((completedCount / steps.length) * 100);

  return (
    <section className="bg-white border border-[#DCE2DE] rounded-sm overflow-hidden shadow-[var(--shadow-subtle)]">
      <div className="h-[2px] w-full niger-tricolor-rule" aria-hidden="true" />
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
              Traçabilité interministérielle
            </p>
            <h3 className="font-serif-display text-xl font-semibold text-[#052014] leading-tight">
              {title}
            </h3>
          </div>
          <div className="text-right">
            <p className="font-mono text-xs font-semibold tabular-nums text-[#052014]">
              {completedCount}/{steps.length} étape{steps.length > 1 ? 's' : ''}
            </p>
            <p className="text-[11px] text-[#5B6F65] tabular-nums">{pct}% complété</p>
          </div>
        </div>

        {/* Thin sovereign progress track */}
        <div className="h-1.5 w-full bg-[#ECF0ED] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#0E6F40] transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Vertical Timeline Steps (clean, legible across mobile & desktop) */}
        <ol className="space-y-0">
          {steps.map((step, index) => {
            const v = getStepVisual(step.status, step.requiresMinisterSignature);
            const Icon = v.Icon;
            const isLast = index === steps.length - 1;
            return (
              <li key={step.id} className="relative flex items-start gap-4 pb-5 last:pb-0">
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[15px] top-8 bottom-0 w-[1.5px] ${
                      step.status === 'valide' || step.status === 'signe'
                        ? 'bg-[#0E6F40]/50'
                        : 'bg-[#DCE2DE]'
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${v.node}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0 pt-0.5 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className={`text-sm font-semibold leading-snug ${v.label}`}>
                      <span className="font-mono text-[11px] text-[#7D8F85] mr-1.5 tabular-nums">
                        {step.order}.
                      </span>
                      {step.label}
                      <span className="ml-2 font-mono text-[10px] font-semibold tracking-[0.06em] uppercase text-[#B84600]">
                        {step.ministryAcronym}
                      </span>
                    </p>
                    <span className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${v.badge}`}>
                      {v.statusText}
                    </span>
                  </div>
                  <p className="text-xs text-[#4F6359]">{step.serviceName}</p>
                  {step.roleDescription && (
                    <p className="text-[11px] text-[#6B7E74] leading-relaxed">
                      {step.roleDescription}
                    </p>
                  )}
                  {(step.completedAt || step.actorName || step.note) && (
                    <p className="text-[11px] font-mono text-[#5B6F65] pt-0.5">
                      {step.completedAt ? `${step.completedAt}` : ''}
                      {step.actorName ? ` · ${step.actorName}` : ''}
                      {step.note ? ` — ${step.note}` : ''}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {/* Official Minister Digital Signature Seal Card */}
        {ministerSignature && (
          <div className="mt-2 pt-4 border-t border-[#DCE2DE] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8FAF9] border rounded-sm p-4">
            <div className="space-y-1 min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0E6F40]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Acte signé numériquement par le Ministre
              </p>
              <p className="font-serif-display text-lg font-semibold text-[#052014] leading-tight">
                {ministerSignature.ministerName}
              </p>
              <p className="text-xs text-[#3F5349]">{ministerSignature.ministerTitle}</p>
              <p className="text-[10px] font-mono text-[#5B6F65] tabular-nums">
                Signé le {ministerSignature.signedAt} · Empreinte{' '}
                {ministerSignature.signatureHash.slice(0, 14).toUpperCase()}
              </p>
            </div>
            {ministerSignature.signatureDataUrl && (
              <div className="bg-white border border-[#E5D7BC] rounded-sm px-4 py-2 shrink-0 flex items-center justify-center">
                <img
                  src={ministerSignature.signatureDataUrl}
                  alt={`Signature de ${ministerSignature.ministerName}`}
                  className="h-12 max-w-[160px] object-contain"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
