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
    <footer className="bg-[#052014] text-white mt-24 no-print">
      {/* Liseré tricolore institutionnel Orange / Blanc / Vert */}
      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-white/12">
          <div className="md:col-span-5 space-y-5">
            <Gov360Logo variant="light" size="lg" />
            <p className="font-serif-display text-xl italic text-[#E7EFEA] max-w-md leading-snug">
              « L&apos;intelligence au service de l&apos;État et des citoyens. »
            </p>
            <p className="text-[13px] text-[#C2D4C9] max-w-md leading-relaxed">
              Plateforme souveraine d&apos;information administrative, de démarches en ligne,
              d&apos;assistance documentaire sourcée et de gouvernance publique.
            </p>
            <div className="pt-1 flex items-center gap-3 text-[11px] tracking-[0.14em] uppercase text-[#E5D7BC]">
              <span>Fraternité</span>
              <span aria-hidden="true">·</span>
              <span>Travail</span>
              <span aria-hidden="true">·</span>
              <span>Progrès</span>
            </div>
          </div>

          <div className="md:col-span-3 space-y-4">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.12em] uppercase text-[#E5D7BC]">
              Services &amp; espaces
            </h3>
            <ul className="space-y-3 text-sm text-[#E7EFEA]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  Catalogue des services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('demandes')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  Démarches &amp; demandes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="hover:text-[#F07218] transition-colors cursor-pointer"
                >
                  Assistant officiel
                </button>
              </li>
              {showAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hover:text-[#F07218] transition-colors cursor-pointer"
                  >
                    Administration ministérielle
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
                    Intelligence décisionnelle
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
                <li className="pt-3 border-t border-white/12">
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs text-[#C2D4C9] hover:text-[#FFD9BA] transition-colors cursor-pointer"
                  >
                    Accès agents &amp; administration →
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.12em] uppercase text-[#E5D7BC]">
              Langue d&apos;interface
            </h3>
            <select
              aria-label="Choisir la langue"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="w-full max-w-xs bg-[#0B3D26]/60 border border-white/20 text-white px-3.5 py-2.5 text-xs rounded-sm focus-visible:outline-[#F07218] hover:border-[#E5D7BC]/60 transition-colors cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#052014] text-white">
                  {opt.label} ({opt.nativeLabel})
                  {opt.status === 'roadmap' ? ' — indicative' : ' — active'}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#AEBFB5] leading-relaxed">
              Les traductions automatiques en langues nationales (Haoussa, Zarma, Kanouri,
              Tamasheq) ont une portée indicative jusqu&apos;à validation linguistique habilitée.
            </p>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-[#AEBFB5]">
          <p className="leading-relaxed max-w-3xl">
            <strong className="text-white font-medium">ADS GOV360</strong> — Plateforme nationale
            numérique de services publics, de gestion documentaire et de pilotage institutionnel,
            éditée par <strong className="text-white font-medium">ADS ONEHUB</strong>.
          </p>
          <p className="whitespace-nowrap shrink-0 text-[#D7E4DC]">
            © {new Date().getFullYear()} ADS ONEHUB
          </p>
        </div>
      </div>
    </footer>
  );
}
