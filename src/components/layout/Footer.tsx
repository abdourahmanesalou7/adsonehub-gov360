import type { ActiveSessionContext, AppView, LanguageCode } from '../../types/domain';
import { LANGUAGE_OPTIONS } from '../../i18n/locales';
import { canAccessView } from '../../lib/rbac';
import { Gov360Logo } from '../brand/Gov360Logo';

interface FooterProps {
  ctx: ActiveSessionContext;
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
}

export function Footer({
  ctx,
  onNavigate,
  onOpenAuth,
  language,
  onLanguageChange,
}: FooterProps) {
  const showAdmin = canAccessView(ctx, 'admin');
  const showIntelligence = canAccessView(ctx, 'intelligence');
  const showSuperadmin = canAccessView(ctx, 'superadmin');

  return (
    <footer className="bg-[#0B3D26] text-white mt-24 no-print">
      {/* Liseré tricolore institutionnel Orange / Blanc / Vert */}
      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[#196B46]">
          <div className="md:col-span-5 space-y-4">
            <Gov360Logo variant="light" size="lg" />
            <p className="text-sm text-[#D7E6DC] max-w-md leading-relaxed">
              L&apos;intelligence au service de l&apos;État et des citoyens. Plateforme modulaire
              d&apos;information administrative, d&apos;assistance documentaire sourcée et de
              gouvernance publique.
            </p>
            <p className="text-xs text-[#FFD9BA] tracking-wide font-medium">
              Une solution conçue par ADS ONEHUB
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-[#D7E6DC] font-sans">Services &amp; espaces</h3>
            <ul className="space-y-2.5 text-sm text-white/90">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  ADS GOV360 Services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('demandes')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  ADS GOV360 Demandes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  ADS GOV360 Assistant
                </button>
              </li>
              {showAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hover:text-[#F07218] transition-colors cursor-pointer"
                  >
                    ADS GOV360 Admin
                  </button>
                </li>
              )}
              {showIntelligence && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('intelligence')}
                    className="hover:text-[#F07218] transition-colors cursor-pointer"
                  >
                    ADS GOV360 Intelligence
                  </button>
                </li>
              )}
              {showSuperadmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('superadmin')}
                    className="hover:text-[#F07218] transition-colors cursor-pointer"
                  >
                    Console Superadmin
                  </button>
                </li>
              )}
              {!ctx.authenticated && (
                <li className="pt-2 border-t border-[#196B46]/60">
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs text-[#BDD1C5] hover:text-[#FFD9BA] transition-colors cursor-pointer"
                  >
                    Accès agents &amp; administration
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#D7E6DC] font-sans">
              Langue d&apos;interface &amp; feuille de route
            </h3>
            <select
              aria-label="Choisir la langue"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="w-full max-w-xs bg-[#062819] border border-[#196B46] text-white px-3 py-2 text-xs rounded-sm focus-visible:outline-[#F07218]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.nativeLabel})
                  {opt.status === 'roadmap' ? ' — traduction indicative' : ' — active'}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#BDD1C5] leading-relaxed">
              Les traductions automatiques en langues nationales (Haoussa, Zarma, Kanouri,
              Tamasheq) ne constituent pas des traductions administratives officielles sans
              validation linguistique habilitée.
            </p>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-[#BDD1C5]">
          <p className="leading-relaxed max-w-3xl">
            <strong className="text-white font-medium">ADS GOV360</strong> — Plateforme intégrée
            de services publics numériques, de gestion documentaire et de pilotage institutionnel,
            conçue et éditée par <strong className="text-white font-medium">ADS ONEHUB</strong>.
          </p>
          <p className="whitespace-nowrap shrink-0 text-[#D7E6DC]">
            © {new Date().getFullYear()} ADS ONEHUB
          </p>
        </div>
      </div>
    </footer>
  );
}
