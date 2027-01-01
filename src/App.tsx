import { useEffect, useState } from 'react';
import type {
  ActiveSessionContext,
  AppView,
  ContentReport,
  LanguageCode,
  Ministry,
  Procedure,
  ServiceCategory,
} from './types/domain';
import { fetchMeta, fetchProcedures, setSessionToken } from './lib/api';
import { canAccessView, getDefaultHomeView } from './lib/rbac';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { PortalView } from './components/portal/PortalView';
import { ServicesView } from './components/services/ServicesView';
import { DemandesView } from './components/demandes/DemandesView';
import { AssistantView } from './components/assistant/AssistantView';
import { AdminView } from './components/admin/AdminView';
import { IntelligenceView } from './components/intelligence/IntelligenceView';
import { SuperadminView } from './components/superadmin/SuperadminView';
import { ReportIssueModal, WorkspaceRoleBar } from './components/ui/Shared';
import { RestrictedSpaceGate } from './components/ui/RestrictedSpaceGate';
import { CommandPalette } from './components/ui/CommandPalette';
import { AuthModal } from './components/ui/AuthModal';

export default function App() {
  const [view, setView] = useState<AppView>('portal');
  const [language, setLanguage] = useState<LanguageCode>('fr');
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [aiSettings, setAiSettings] = useState({
    strictGrounding: true,
    requireHumanValidationForPublic: true,
    outdatedThresholdDays: 365,
    activeModel: 'openai/gpt-oss-120b',
    demoWatermarkEnabled: true,
  });

  const [ctx, setCtx] = useState<ActiveSessionContext>({
    userName: 'Citoyen visiteur',
    role: 'citoyen',
    ministryId: 'public',
    clearanceLabel: 'Accès public',
    authenticated: false,
    authMethod: 'workspace_profile',
  });

  // Cross-view handoff states
  const [servicesQuery, setServicesQuery] = useState('');
  const [servicesCategoryId, setServicesCategoryId] = useState('all');
  const [selectedProcedureId, setSelectedProcedureId] = useState<string | null>(null);
  const [servicesInitialTab, setServicesInitialTab] = useState<
    'national' | 'catalogue' | 'favoris' | 'historique' | 'textes' | null
  >(null);
  const [servicesInitialDocId, setServicesInitialDocId] = useState<string | null>(null);
  const [assistantInitialPrompt, setAssistantInitialPrompt] = useState<string | null>(null);
  const [initialAppTypeId, setInitialAppTypeId] = useState<string | null>(null);

  // Report modal, quick search palette & auth modal
  const [reportTarget, setReportTarget] = useState<{
    targetType: ContentReport['targetType'];
    targetId: string;
    targetTitle: string;
  } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialEmail, setAuthModalInitialEmail] = useState('');

  const handleOpenAuth = (email?: string) => {
    setAuthModalInitialEmail(email || '');
    setAuthModalOpen(true);
  };

  const handleLogout = () => {
    setSessionToken(null);
    setCtx({
      userName: 'Citoyen visiteur',
      role: 'citoyen',
      ministryId: 'public',
      clearanceLabel: 'Accès public',
      authenticated: false,
      authMethod: 'workspace_profile',
    });
    if (view === 'admin' || view === 'intelligence' || view === 'superadmin') {
      setView('portal');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    Promise.all([fetchMeta(), fetchProcedures({})])
      .then(([meta, procs]) => {
        setMinistries(meta.ministries);
        setCategories(meta.categories);
        setAiSettings(meta.aiSettings);
        setProcedures(procs.procedures);
      })
      .catch((err) => {
        console.error('Erreur chargement initial ADS GOV360:', err);
      });
  }, []);

  const handleSearchToServices = (query: string, categoryId?: string) => {
    setServicesQuery(query);
    setServicesCategoryId(categoryId || 'all');
    setSelectedProcedureId(null);
    handleNavigate('services');
  };

  const handleOpenProcedure = (procedureId: string) => {
    setSelectedProcedureId(procedureId);
    setServicesInitialTab('catalogue');
    handleNavigate('services');
  };

  const handleOpenPublicActs = (docId?: string) => {
    setSelectedProcedureId(null);
    setServicesInitialTab('textes');
    setServicesInitialDocId(docId || null);
    handleNavigate('services');
  };

  const handleAskAssistant = (prompt: string) => {
    setAssistantInitialPrompt(prompt);
    handleNavigate('assistant');
  };

  const handleStartApplication = (procedureId: string) => {
    setInitialAppTypeId(procedureId);
    handleNavigate('demandes');
  };

  const handleAuthenticated = (nextCtx: ActiveSessionContext) => {
    setCtx(nextCtx);
    // Keep the user on the requested space if now authorized, otherwise route to their role's home space
    if (canAccessView(nextCtx, view) && view !== 'portal') {
      return;
    }
    const home = getDefaultHomeView(nextCtx);
    setView(home);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showRoleBar = ctx.authenticated && view !== 'portal';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] text-[#0F1D16]">
      <Header
        activeView={view}
        ctx={ctx}
        onNavigate={handleNavigate}
        onOpenAuth={() => handleOpenAuth()}
        onLogout={handleLogout}
      />

      {showRoleBar && (
        <WorkspaceRoleBar
          ctx={ctx}
          ministries={ministries}
          onLogout={handleLogout}
        />
      )}

      <main className="flex-1">
        {view === 'portal' && (
          <PortalView
            ctx={ctx}
            ministries={ministries}
            categories={categories}
            procedures={procedures}
            onNavigate={handleNavigate}
            onOpenAuth={() => handleOpenAuth()}
            onSearchToServices={handleSearchToServices}
            onOpenProcedure={handleOpenProcedure}
            onOpenPublicActs={handleOpenPublicActs}
            onAskAssistant={handleAskAssistant}
            onOpenQuickSearch={() => setPaletteOpen(true)}
          />
        )}

        {view === 'services' && (
          <ServicesView
            ctx={ctx}
            categories={categories}
            ministries={ministries}
            procedures={procedures}
            initialQuery={servicesQuery}
            initialCategoryId={servicesCategoryId}
            initialSelectedId={selectedProcedureId}
            initialTab={servicesInitialTab}
            initialDocId={servicesInitialDocId}
            onConsumeInitialTab={() => setServicesInitialTab(null)}
            onConsumeInitialDoc={() => setServicesInitialDocId(null)}
            onClearSelection={() => setSelectedProcedureId(null)}
            onAskAboutProcedure={handleAskAssistant}
            onStartApplication={handleStartApplication}
            onReportProcedure={(proc) =>
              setReportTarget({
                targetType: 'procedure',
                targetId: proc.id,
                targetTitle: proc.title,
              })
            }
          />
        )}

        {view === 'demandes' && (
          <DemandesView
            ctx={ctx}
            initialTypeId={initialAppTypeId}
            onConsumeInitialType={() => setInitialAppTypeId(null)}
          />
        )}

        {view === 'assistant' && (
          <AssistantView
            ctx={ctx}
            language={language}
            onLanguageChange={setLanguage}
            initialPrompt={assistantInitialPrompt}
            onConsumeInitialPrompt={() => setAssistantInitialPrompt(null)}
            onOpenProcedure={handleOpenProcedure}
            onReportAnswer={(title, id) =>
              setReportTarget({
                targetType: 'assistant_answer',
                targetId: id,
                targetTitle: title,
              })
            }
          />
        )}

        {view === 'admin' &&
          (canAccessView(ctx, 'admin') ? (
            <AdminView ctx={ctx} ministries={ministries} categories={categories} />
          ) : (
            <RestrictedSpaceGate
              view="admin"
              ctx={ctx}
              onOpenAuth={() => handleOpenAuth()}
              onReturnHome={() => handleNavigate('portal')}
            />
          ))}

        {view === 'intelligence' &&
          (canAccessView(ctx, 'intelligence') ? (
            <IntelligenceView ctx={ctx} />
          ) : (
            <RestrictedSpaceGate
              view="intelligence"
              ctx={ctx}
              onOpenAuth={() => handleOpenAuth()}
              onReturnHome={() => handleNavigate('portal')}
            />
          ))}

        {view === 'superadmin' &&
          (canAccessView(ctx, 'superadmin') ? (
            <SuperadminView
              ctx={ctx}
              ministries={ministries}
              onMinistryCreated={(m) => setMinistries((prev) => [...prev, m])}
              aiSettings={aiSettings}
              onAiSettingsUpdated={setAiSettings}
              onOpenAuthWithEmail={(email) => handleOpenAuth(email)}
            />
          ) : (
            <RestrictedSpaceGate
              view="superadmin"
              ctx={ctx}
              onOpenAuth={() => handleOpenAuth()}
              onReturnHome={() => handleNavigate('portal')}
            />
          ))}
      </main>

      <Footer
        ctx={ctx}
        onNavigate={handleNavigate}
        onOpenAuth={() => handleOpenAuth()}
        language={language}
        onLanguageChange={setLanguage}
      />

      <ReportIssueModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        ctx={ctx}
        target={reportTarget}
        onSubmitted={() => {
          // reports refreshed dynamically inside Admin / Intelligence views
        }}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        ctx={ctx}
        categories={categories}
        procedures={procedures}
        onNavigate={handleNavigate}
        onOpenProcedure={handleOpenProcedure}
        onSelectCategory={(catId) => handleSearchToServices('', catId)}
        onAskAssistant={handleAskAssistant}
      />

      <AuthModal
        open={authModalOpen}
        initialEmail={authModalInitialEmail}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthModalInitialEmail('');
        }}
        onAuthenticated={(_user, nextCtx) => handleAuthenticated(nextCtx)}
      />
    </div>
  );
}
