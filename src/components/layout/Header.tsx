import { useEffect, useState } from 'react';
import { LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import type { ActiveSessionContext, AppView } from '../../types/domain';
import { canAccessSuperadmin, getAllowedViews } from '../../lib/rbac';
import { ROLE_LABELS } from '../ui/Shared';
import { Gov360Logo } from '../brand/Gov360Logo';
import { NotificationsDrawer } from '../ui/NotificationsDrawer';

interface HeaderProps {
  activeView: AppView;
  ctx: ActiveSessionContext;
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Header({
  activeView,
  ctx,
  onNavigate,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navItems = getAllowedViews(ctx);
  const isSuperadmin = canAccessSuperadmin(ctx);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ease-institutional ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-[#C2CCC5]/80 shadow-[0_6px_22px_-16px_rgba(6,38,24,0.22)]'
          : 'bg-white border-b border-[#DCE2DE]'
      }`}
    >
      {/* Liseré tricolore institutionnel Orange / Blanc / Vert */}
      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-8">
        {/* Zone 1 : Emblème & marque seule */}
        <button
          type="button"
          onClick={() => handleSelect('portal')}
          className="cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-[#E05A00]"
          aria-label="ADS GOV360 — Retour à l'accueil"
        >
          <Gov360Logo variant="dark" size="md" />
        </button>

        {/* Zone 2 : Navigation adaptée strictement au profil authentifié */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-8"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-2 text-[13.5px] tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#0B3D26] font-semibold'
                    : 'text-[#3E5248] font-medium hover:text-[#0B3D26]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-[19px] h-[2px] transition-all duration-200 ease-institutional ${
                    isActive
                      ? 'bg-[#E05A00] opacity-100 scale-x-100'
                      : 'bg-[#0E8A4E]/40 opacity-0 scale-x-50'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3 : Notifications & compte / connexion sécurisée */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <NotificationsDrawer ctx={ctx} onNavigate={handleSelect} />

          {isSuperadmin && (
            <button
              type="button"
              onClick={() =>
                handleSelect(activeView === 'superadmin' ? 'portal' : 'superadmin')
              }
              className={`px-4 py-2 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeView === 'superadmin'
                  ? 'gov-btn-accent'
                  : 'gov-btn-primary'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Superadmin
            </button>
          )}

          {ctx.authenticated ? (
            <div className="flex items-center gap-2 pl-2.5 border-l border-[#DCE2DE]">
              {!isSuperadmin && (
                <div className="flex items-center gap-1.5 text-xs text-[#0B3D26] max-w-[160px]">
                  <User className="w-3.5 h-3.5 text-[#0E8A4E] shrink-0" aria-hidden="true" />
                  <span
                    className="font-medium truncate"
                    title={`${ctx.userName} · ${ROLE_LABELS[ctx.role]}`}
                  >
                    {ctx.userName}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={onLogout}
                title="Se déconnecter"
                aria-label="Se déconnecter"
                className="p-2 text-[#5A6E63] hover:text-[#991B1B] hover:bg-[#FEE2E2]/40 rounded-sm transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="gov-btn-primary px-5 py-2.5 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          )}
        </div>

        {/* Bouton menu mobile */}
        <button
          type="button"
          className="md:hidden p-2 text-[#0B3D26] min-w-[44px] min-h-[44px] flex items-center justify-center"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Ouvrir le menu de navigation"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Menu mobile */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#DCE2DE] bg-white">
          <nav className="px-4 py-3 flex flex-col divide-y divide-[#ECF0ED]">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`py-3 text-left text-sm min-h-[44px] ${
                    isActive
                      ? 'text-[#0B3D26] font-semibold'
                      : 'text-[#3E5248] font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {isSuperadmin && (
              <button
                type="button"
                onClick={() => handleSelect('superadmin')}
                className="py-3 text-left text-sm font-semibold text-[#C24A00] min-h-[44px]"
              >
                Console Superadmin
              </button>
            )}
            {ctx.authenticated ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="py-3 text-left text-sm font-semibold text-[#991B1B] min-h-[44px]"
              >
                Déconnexion ({ctx.userName})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
                className="py-3 text-left text-sm font-semibold text-[#0B3D26] min-h-[44px]"
              >
                Connexion
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
