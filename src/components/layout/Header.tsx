import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView } from '../../types/domain';
import { Gov360Logo } from '../brand/Gov360Logo';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'portal', label: 'Accueil' },
  { id: 'services', label: 'Services' },
  { id: 'demandes', label: 'Demandes' },
  { id: 'assistant', label: 'Assistant' },
  { id: 'admin', label: 'Admin' },
  { id: 'intelligence', label: 'Intelligence' },
];

export function Header({ activeView, onNavigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FCFBF8]/95 backdrop-blur-sm border-b border-[#E2DCD0] shadow-[0_1px_2px_rgba(11,31,58,0.03)]">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1 : Marque seule */}
        <button
          type="button"
          onClick={() => handleSelect('portal')}
          className="cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-[#B08D57]"
          aria-label="ADS GOV360 — Retour à l'accueil"
        >
          <Gov360Logo variant="dark" size="md" />
        </button>

        {/* Zone 2 : 5 liens texte concis */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#0B1F3A] font-semibold'
                    : 'text-[#475569] font-medium hover:text-[#0B1F3A]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#B08D57]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3 : 1 action principale */}
        <div className="hidden md:flex items-center shrink-0">
          <button
            type="button"
            onClick={() =>
              handleSelect(activeView === 'superadmin' ? 'portal' : 'superadmin')
            }
            className={`px-4 py-2 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeView === 'superadmin'
                ? 'bg-[#B08D57] text-[#071527] hover:bg-[#93713E] hover:text-white'
                : 'bg-[#0B1F3A] text-[#F8F6F1] hover:bg-[#122B4F]'
            }`}
          >
            Superadmin
          </button>
        </div>

        {/* Bouton menu mobile */}
        <button
          type="button"
          className="md:hidden p-2 text-[#0B1F3A] min-w-[44px] min-h-[44px] flex items-center justify-center"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Ouvrir le menu de navigation"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Menu mobile */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2DCD0] bg-[#FCFBF8]">
          <nav className="px-4 py-3 flex flex-col divide-y divide-[#EFEBE1]">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`py-3 text-left text-sm min-h-[44px] ${
                    isActive
                      ? 'text-[#0B1F3A] font-semibold'
                      : 'text-[#475569] font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleSelect('superadmin')}
              className="py-3 text-left text-sm font-semibold text-[#B08D57] min-h-[44px]"
            >
              Superadmin
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
