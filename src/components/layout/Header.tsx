import { useState } from 'react';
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
  const navItems = getAllowedViews(ctx);
  const isSuperadmin = canAccessSuperadmin(ctx);

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#DCE4DF] shadow-[0_1px_2px_rgba(11,61,38,0.04)]">
      {/* Liseré tricolore institutionnel Orange / Blanc / Vert */}
      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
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
          className="hidden md:flex items-center gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#0B3D26] font-semibold'
                    : 'text-[#41544A] font-medium hover:text-[#E05A00]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#E05A00]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3 : Notifications & compte / connexion sécurisée */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <NotificationsDrawer ctx={ctx} onNavigate={handleSelect} />

          {isSuperadmin && (
            <button
              type="button"
              onClick={() =>
                handleSelect(activeView === 'superadmin' ? 'portal' : 'superadmin')
              }
              className={`px-3.5 py-2 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeView === 'superadmin'
                  ? 'bg-[#E05A00] text-white hover:bg-[#C24A00]'
                  : 'bg-[#0B3D26] text-white hover:bg-[#0E8A4E]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Superadmin
            </button>
          )}

          {ctx.authenticated ? (
            <div className="flex items-center gap-2 pl-2 border-l border-[#DCE4DF]">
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
                className="p-2 text-[#5C6F65] hover:text-[#991B1B] hover:bg-[#FEE2E2]/40 rounded-sm transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 bg-[#0B3D26] text-white hover:bg-[#E05A00] transition-colors cursor-pointer"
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
        <div className="md:hidden border-t border-[#DCE4DF] bg-white">
          <nav className="px-4 py-3 flex flex-col divide-y divide-[#EEF3F0]">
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
                      : 'text-[#41544A] font-medium'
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
