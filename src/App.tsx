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
    ministryId: 'min-int',
    clearanceLabel: 'Accès public',
  });

  // Cross-view handoff states
  const [servicesQuery, setServicesQuery] = useState('');
  const [servicesCategoryId, setServicesCategoryId] = useState('all');
  const [selectedProcedureId, setSelectedProcedureId] = useState<string | null>(null);
  const [servicesInitialTab, setServicesInitialTab] = useState<
    'catalogue' | 'favoris' | 'historique' | 'textes' | null
  >(null);
  const [servicesInitialDocId, setServicesInitialDocId] = useState<string | null>(null);
  const [assistantInitialPrompt, setAssistantInitialPrompt] = useState<string | null>(null);
  const [initialAppTypeId, setInitialAppTypeId] = useState<string | null>(null);

  // Report modal & quick search palette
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
      ministryId: 'min-int',
      clearanceLabel: 'Accès public',
      authenticated: false,
      authMethod: 'workspace_profile',
    });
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
    setView('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProcedure = (procedureId: string) => {
    setSelectedProcedureId(procedureId);
    setServicesInitialTab('catalogue');
    setView('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPublicActs = (docId?: string) => {
    setSelectedProcedureId(null);
    setServicesInitialTab('textes');
    setServicesInitialDocId(docId || null);
    setView('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAskAssistant = (prompt: string) => {
    setAssistantInitialPrompt(prompt);
    setView('assistant');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartApplication = (procedureId: string) => {
    setInitialAppTypeId(procedureId);
    setView('demandes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showRoleBar = view !== 'portal';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] text-[#0F1D16]">
      <Header activeView={view} ctx={ctx} onNavigate={setView} />

      {showRoleBar && (
        <WorkspaceRoleBar
          ctx={ctx}
          ministries={ministries}
          onChange={setCtx}
          onOpenAuth={() => handleOpenAuth()}
          onLogout={handleLogout}
        />
      )}

      <main className="flex-1">
        {view === 'portal' && (
          <PortalView
            ministries={ministries}
            categories={categories}
            procedures={procedures}
            onNavigate={setView}
            onSearchToServices={handleSearchToServices}
            onOpenProcedure={handleOpenProcedure}
            onOpenPublicActs={handleOpenPublicActs}
            onAskAssistant={handleAskAssistant}
            onOpenQuickSearch={() => setPaletteOpen(true)}
          />
        )}

        {view === 'services' && (
          <ServicesView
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

        {view === 'admin' && (
          <AdminView ctx={ctx} ministries={ministries} categories={categories} />
        )}

        {view === 'intelligence' && <IntelligenceView ctx={ctx} />}

        {view === 'superadmin' && (
          <SuperadminView
            ctx={ctx}
            ministries={ministries}
            onMinistryCreated={(m) => setMinistries((prev) => [...prev, m])}
            aiSettings={aiSettings}
            onAiSettingsUpdated={setAiSettings}
            onOpenAuthWithEmail={(email) => handleOpenAuth(email)}
          />
        )}
      </main>

      <Footer
        onNavigate={setView}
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
        categories={categories}
        procedures={procedures}
        onNavigate={(next) => {
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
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
        onAuthenticated={(_user, nextCtx) => setCtx(nextCtx)}
      />
    </div>
  );
}
