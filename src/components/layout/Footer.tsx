import type { AppView, LanguageCode } from '../../types/domain';
import { LANGUAGE_OPTIONS } from '../../i18n/locales';
import { Gov360Logo } from '../brand/Gov360Logo';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
}

export function Footer({ onNavigate, language, onLanguageChange }: FooterProps) {
  return (
    <footer className="bg-[#0B1F3A] text-[#F8F6F1] border-t border-[#1C3D6B] mt-20 no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[#1C3D6B]">
          <div className="md:col-span-5 space-y-4">
            <Gov360Logo variant="light" size="md" />
            <p className="text-sm text-[#CBD5E1] max-w-md leading-relaxed">
              L&apos;intelligence au service de l&apos;État et des citoyens. Plateforme modulaire
              d&apos;information administrative, d&apos;assistance documentaire sourcée et de
              gouvernance publique.
            </p>
            <p className="text-xs text-[#B08D57] tracking-wide">
              Une solution conçue par ADS ONEHUB
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-[#CBD5E1] font-sans">Modules</h3>
            <ul className="space-y-2.5 text-sm text-[#E2E8F0]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="hover:text-[#B08D57] transition-colors cursor-pointer"
                >
                  ADS GOV360 Services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="hover:text-[#B08D57] transition-colors cursor-pointer"
                >
                  ADS GOV360 Assistant
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hover:text-[#B08D57] transition-colors cursor-pointer"
                >
                  ADS GOV360 Admin
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('intelligence')}
                  className="hover:text-[#B08D57] transition-colors cursor-pointer"
                >
                  ADS GOV360 Intelligence
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#CBD5E1] font-sans">
              Langue d&apos;interface & feuille de route
            </h3>
            <select
              aria-label="Choisir la langue"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="w-full max-w-xs bg-[#122B4F] border border-[#1C3D6B] text-[#F8F6F1] px-3 py-2 text-xs rounded-sm"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.nativeLabel})
                  {opt.status === 'roadmap' ? ' — traduction indicative' : ' — active'}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Les traductions automatiques en langues nationales (Haoussa, Zarma, Kanouri,
              Tamasheq) ne constituent pas des traductions administratives officielles sans
              validation linguistique habilitée.
            </p>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-[#94A3B8]">
          <p className="leading-relaxed max-w-3xl">
            <strong className="text-[#E2E8F0] font-medium">Avis d&apos;indépendance :</strong>{' '}
            ADS GOV360 est une solution indépendante développée par ADS ONEHUB. Elle n&apos;est
            ni officiellement adoptée, ni agréée, ni connectée à l&apos;État du Niger sans
            validation formelle. Les fiches présentées constituent un environnement de
            démonstration.
          </p>
          <p className="whitespace-nowrap shrink-0 text-[#CBD5E1]">
            © {new Date().getFullYear()} ADS ONEHUB
          </p>
        </div>
      </div>
    </footer>
  );
}
