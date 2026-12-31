import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  FileSearch,
  HelpCircle,
  Layers,
  LineChart,
  MessageSquareText,
  Scale,
  Search,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  AppView,
  GovDocument,
  Ministry,
  Procedure,
  ServiceCategory,
} from '../../types/domain';
import { buildPublicDocumentUrl, fetchPublicDocuments } from '../../lib/api';
import { canAccessView } from '../../lib/rbac';
import { ReliabilityLabel } from '../ui/Shared';

interface PortalViewProps {
  ctx: ActiveSessionContext;
  ministries: Ministry[];
  categories: ServiceCategory[];
  procedures: Procedure[];
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
  onSearchToServices: (query: string, categoryId?: string) => void;
  onOpenProcedure: (procedureId: string) => void;
  onOpenPublicActs: (docId?: string) => void;
  onAskAssistant: (prompt: string) => void;
  onOpenQuickSearch: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Quelles démarches peuvent être initiées en ligne sur ADS GOV360 ?',
    a: 'Le guichet numérique centralise la pré-demande de passeport biométrique, le renouvellement de passeport, l’extrait de casier judiciaire (Bulletin n°3), le certificat de nationalité, l’extrait d’acte de naissance ainsi que la création d’entreprise.',
  },
  {
    q: 'Comment sont vérifiés les coûts et délais affichés ?',
    a: 'Chaque fiche administrative mentionne sa source de référence, sa date de dernière mise à jour et son statut de vérification afin de garantir une information claire, à jour et traçable auprès du service compétent.',
  },
  {
    q: 'Comment l’assistant IA garantit-il la fiabilité de ses réponses ?',
    a: 'L’assistant s’appuie sur une architecture documentaire sourcée : il interroge exclusivement les textes autorisés selon votre profil d’habilitation, cite systématiquement ses références et signale explicitement toute information absente.',
  },
  {
    q: 'Comment la confidentialité interministérielle est-elle assurée ?',
    a: 'Chaque ministère dispose d’un espace logique cloisonné. Le contrôle d’accès par rôle et par classification (Public, Interne, Confidentiel, Accès restreint) est appliqué côté serveur avant tout affichage ou consultation.',
  },
  {
    q: 'Comment les langues nationales sont-elles intégrées ?',
    a: 'Le français est la langue principale de référence. L’architecture multilingue prépare le déploiement progressif du Haoussa, du Zarma, du Kanouri et du Tamasheq pour renforcer l’accessibilité des services publics.',
  },
];

const RELIABILITY_CHARTER = [
  {
    icon: CheckCircle2,
    title: 'Source vérifiée',
    tone: 'text-[#0E8A4E]',
    desc: 'Texte de référence contrôlé et publié par l’administration propriétaire.',
  },
  {
    icon: HelpCircle,
    title: 'À confirmer',
    tone: 'text-[#41544A]',
    desc: 'Fiche structurée en attente de confirmation définitive par le service.',
  },
  {
    icon: Clock,
    title: 'À actualiser',
    tone: 'text-[#C24A00]',
    desc: 'Vérification ancienne : confirmer auprès de la direction compétente.',
  },
  {
    icon: AlertTriangle,
    title: 'Information indisponible',
    tone: 'text-[#991B1B]',
    desc: 'Absence de source autorisée suffisante : aucune spéculation n’est émise.',
  },
];

export function PortalView({
  ctx,
  ministries,
  categories,
  procedures,
  onNavigate,
  onOpenAuth,
  onSearchToServices,
  onOpenProcedure,
  onOpenPublicActs,
  onAskAssistant,
  onOpenQuickSearch,
}: PortalViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchToServices(searchQuery.trim());
  };

  const modules: {
    index: string;
    title: string;
    subtitle: string;
    description: string;
    icon: typeof BookOpen;
    target: AppView;
    cta: string;
  }[] = [
    {
      index: '01',
      title: 'ADS GOV360 Services',
      subtitle: 'Guichet citoyen',
      description:
        'Répertoire complet couvrant 15 domaines clés, fiches normalisées, listes de pièces interactives et suivi des signalements.',
      icon: BookOpen,
      target: 'services',
      cta: 'Explorer le catalogue',
    },
    {
      index: '02',
      title: 'ADS GOV360 Assistant',
      subtitle: 'Intelligence sourcée',
      description:
        'Réponses en langage naturel adossées aux textes autorisés, citations systématiques et qualification claire du niveau de fiabilité.',
      icon: MessageSquareText,
      target: 'assistant',
      cta: "Interroger l'assistant",
    },
    {
      index: '03',
      title: 'ADS GOV360 Admin',
      subtitle: 'Espaces ministériels isolés',
      description:
        'Instruction des dossiers, contrôle des pièces justificatives, gestion documentaire sécurisée et circuit d’approbation.',
      icon: Layers,
      target: 'admin',
      cta: "Ouvrir l'espace admin",
    },
    {
      index: '04',
      title: 'ADS GOV360 Intelligence',
      subtitle: 'Pilotage & mémoire',
      description:
        'Tableaux de bord stratégiques, suivi des délais de mise à jour, analyse des demandes citoyennes et rapports imprimables.',
      icon: LineChart,
      target: 'intelligence',
      cta: 'Consulter les analyses',
    },
  ];

  const featuredProcedures = procedures.slice(0, 4);
  const outdatedCount = procedures.filter((p) => p.reliabilityStatus === 'outdated').length;

  return (
    <div className="space-y-24 pb-12 animate-gov-in">
      {/* HERO ARCHITECTURAL — SOUVERAINETÉ, LUMIÈRE & CLARTÉ */}
      <section className="relative bg-white border-b border-[#DCE2DE] overflow-hidden">
        <img
          src="/src/assets/images/hero_civic_architecture_1798138775458.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.42] pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(102deg, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.93) 48%, rgba(245,247,245,0.72) 78%, rgba(245,247,245,0.58) 100%)',
          }}
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-white/60 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-24 md:pt-20 md:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Colonne gauche : Message souverain & recherche unifiée */}
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-3 mb-6">
                <span className="gov-masthead-accent" aria-hidden="true" />
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A33D00]">
                  Portail national des services publics · ADS ONEHUB
                </p>
              </div>
              <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[66px] font-semibold leading-[1.02] tracking-[-0.02em] text-[#052014] max-w-3xl">
                L&apos;intelligence au service de l&apos;État et des citoyens.
              </h1>
              <p className="mt-6 text-base sm:text-[17px] text-[#35483F] leading-relaxed max-w-2xl">
                Un portail souverain réunissant les démarches administratives en ligne, le Journal
                officiel numérique et une assistance documentaire rigoureusement sourcée.
              </p>

              {/* Barre de recherche administrative centrale */}
              <form
                onSubmit={handleSearch}
                className="mt-9 flex flex-col sm:flex-row gap-2 max-w-2xl bg-white p-1.5 border border-[#C2CCC5] rounded-sm shadow-[0_20px_50px_-24px_rgba(5,32,20,0.3)]"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#5A6E63] absolute left-4 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher une démarche : passeport, acte de naissance, NIF, entreprise…"
                    className="w-full bg-white text-[#0E1C15] placeholder:text-[#5A6E63] pl-11 pr-4 py-3 text-sm rounded-sm min-h-[48px] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="gov-btn-accent px-7 py-3 text-sm font-semibold rounded-sm whitespace-nowrap shrink-0 min-h-[48px] cursor-pointer"
                >
                  Rechercher
                </button>
              </form>

              {/* Accès directs sobres */}
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#3E5248]">
                <span className="text-[#5A6E63] font-medium">Accès direct :</span>
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(
                      'Je souhaite renouveler mon passeport. Quelles sont les démarches ?'
                    )
                  }
                  className="underline decoration-[#E05A00]/60 underline-offset-4 hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Renouveler un passeport
                </button>
                <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                <button
                  type="button"
                  onClick={() => onSearchToServices('', 'cat-entreprises')}
                  className="underline decoration-[#0E8A4E]/60 underline-offset-4 hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Créer une entreprise
                </button>
                <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                <button
                  type="button"
                  onClick={() => onSearchToServices('', 'cat-justice')}
                  className="underline decoration-[#E05A00]/60 underline-offset-4 hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Casier judiciaire
                </button>
                <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('demandes')}
                  className="underline decoration-[#0E8A4E]/70 underline-offset-4 hover:text-[#052014] font-semibold text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Déposer une demande
                </button>
                <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                <button
                  type="button"
                  onClick={onOpenQuickSearch}
                  className="inline-flex items-center gap-1.5 text-[#5A6E63] hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  <span>Recherche rapide</span>
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-[#DCE2DE] rounded-sm text-[#0B3D26]">
                    Ctrl+K
                  </kbd>
                </button>
              </div>
            </div>

            {/* Colonne droite : Socle cérémonial des armoiries */}
            <div className="lg:col-span-4">
              <div className="bg-white/95 backdrop-blur-md border border-[#DCE2DE] shadow-[0_28px_70px_-28px_rgba(5,32,20,0.3)] rounded-sm overflow-hidden">
                <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
                <div className="px-7 pt-9 pb-8 flex flex-col items-center text-center">
                  <div className="w-full max-w-[260px] aspect-[16/10] flex items-center justify-center">
                    <img
                      src="/assets/aistudio/image_6f3b22af.png"
                      alt="Armoiries de la République du Niger"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(6,38,24,0.08)]"
                    />
                  </div>
                  <p className="text-[10.5px] font-semibold tracking-[0.2em] uppercase text-[#A33D00] mt-4">
                    Fraternité · Travail · Progrès
                  </p>
                  <div className="w-16 h-[1px] bg-[#E5D7BC] my-4" aria-hidden="true" />
                  <p className="font-serif-display text-[26px] font-semibold text-[#052014] leading-tight">
                    Guichet numérique unifié
                  </p>
                  <p className="text-xs text-[#3E5248] mt-2 leading-relaxed max-w-[28ch]">
                    Dépôt dématérialisé, contrôle documentaire sécurisé et suivi officiel des dossiers.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('demandes')}
                    className="gov-btn-primary mt-6 w-full py-3 px-4 text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Effectuer une démarche</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RUBAN CHIFFRÉ SOUVERAIN */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 -mt-14 relative z-10">
        <div className="bg-white border border-[#DCE2DE] shadow-[0_18px_46px_-22px_rgba(6,38,24,0.18)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E6ECE8]">
          {[
            { value: categories.length, label: 'Domaines administratifs structurés', tone: 'text-[#C84C00]' },
            { value: procedures.length, label: `Fiches de procédures (${outdatedCount} à actualiser)`, tone: 'text-[#0B3D26]' },
            { value: ministries.length, label: 'Espaces ministériels cloisonnés', tone: 'text-[#0E6F40]' },
            { value: 4, label: 'Niveaux de classification documentaire', tone: 'text-[#052014]' },
          ].map((kpi) => (
            <div key={kpi.label} className="px-6 py-6 sm:px-8 sm:py-7">
              <p className={`font-serif-display tabular-nums text-4xl sm:text-[42px] font-semibold leading-none ${kpi.tone}`}>
                {kpi.value}
              </p>
              <p className="text-xs text-[#4C6055] mt-2 leading-snug">{kpi.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PARCOURS CITOYEN EN 4 ÉTAPES */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#DCE4DF]">
          <div>
            <p className="text-xs font-medium text-[#0E8A4E] mb-2">
              Dématérialisation souveraine
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
              Un parcours citoyen en quatre temps
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('demandes')}
            className="text-xs font-semibold text-[#C24A00] hover:text-[#0B3D26] transition-colors inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
          >
            Démarrer une demande en ligne
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mt-8">
          {[
            {
              num: '01',
              title: 'Choix & critères',
              desc: 'Sélectionnez votre démarche (passeport, casier, nationalité, acte civil) et complétez vos conditions d’éligibilité.',
              accent: 'text-[#C24A00]',
            },
            {
              num: '02',
              title: 'Dépôt & pré-contrôle',
              desc: 'Téléversez vos justificatifs (PDF ou image). Format, lisibilité, intégrité et concordance sont vérifiés automatiquement.',
              accent: 'text-[#0E8A4E]',
            },
            {
              num: '03',
              title: 'Instruction ministérielle',
              desc: 'Le service compétent examine chaque pièce et prononce la décision d’approbation de manière sécurisée et tracée.',
              accent: 'text-[#0B3D26]',
            },
            {
              num: '04',
              title: 'Quittance & suivi',
              desc: 'Suivez votre dossier en temps réel par référence unique et imprimez votre récépissé institutionnel.',
              accent: 'text-[#C24A00]',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="flex flex-col space-y-2.5 pt-4 border-t border-[#DCE4DF]"
            >
              <span className={`font-mono tabular-nums text-xs font-semibold ${step.accent}`}>
                Étape {step.num}
              </span>
              <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                {step.title}
              </h3>
              <p className="text-xs text-[#41544A] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ACCÈS DIRECT AUX 15 DOMAINES DE SERVICES */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-7 border-b border-[#DCE4DF]">
          <div>
            <p className="text-xs font-medium text-[#C24A00] mb-2">
              Répertoire citoyen
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
              Les 15 domaines de services publics
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
          >
            Ouvrir le catalogue complet
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-px bg-[#DCE4DF] border border-[#DCE4DF] mt-8">
          {categories.map((cat) => {
            const count = procedures.filter((p) => p.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSearchToServices('', cat.id)}
                className="bg-white hover:bg-[#F7FAF8] p-5 text-left transition-colors flex flex-col justify-between group cursor-pointer min-h-[118px]"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0B3D26] group-hover:text-[#E05A00] transition-colors">
                      {cat.label}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#5C6F65]">
                      {count}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6F65] mt-2 leading-relaxed line-clamp-2">
                    {cat.description}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[#0E8A4E] opacity-0 group-hover:opacity-100 transition-opacity mt-3">
                  Consulter →
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* MISE EN AVANT DE L'ASSISTANT IA */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#0B3D26] text-white grid grid-cols-1 lg:grid-cols-12 border border-[#0B3D26] overflow-hidden shadow-[0_18px_40px_-20px_rgba(11,61,38,0.4)]">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-medium text-[#FFD9BA] mb-2">
                ADS GOV360 Assistant · Information sourcée
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold leading-tight text-white">
                Une réponse claire, adossée à des sources identifiées
              </h2>
              <p className="text-sm text-[#D7E6DC] mt-4 leading-relaxed max-w-xl">
                Posez votre question en langage naturel : l&apos;assistant analyse uniquement les
                textes autorisés pour votre profil d&apos;habilitation, qualifie la fiabilité de
                la source et cite systématiquement ses références.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#E05A00] text-white hover:bg-[#F07218] text-xs font-semibold rounded-sm transition-colors cursor-pointer"
              >
                <MessageSquareText className="w-4 h-4" />
                Ouvrir l&apos;assistant IA
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#062819]/75 border-t lg:border-t-0 lg:border-l border-[#196B46] p-8 sm:p-10 flex flex-col justify-center space-y-3">
            <p className="text-xs font-medium text-[#FFD9BA] mb-1">
              Lancer une consultation en un clic :
            </p>
            {[
              'Je souhaite renouveler mon passeport. Quelles sont les démarches ?',
              'Quelles pièces préparer pour créer une entreprise ?',
              'Comment demander un extrait de casier judiciaire ?',
              'Compare le certificat de nationalité et le casier judiciaire.',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onAskAssistant(prompt)}
                className="text-left px-4 py-3 text-xs text-white bg-[#0B3D26]/70 hover:bg-[#115235] border border-[#196B46] hover:border-[#F07218] rounded-sm transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="leading-snug">{prompt}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F07218] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* LES 4 MODULES INTERCONNECTÉS */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-7 border-b border-[#DCE4DF]">
          <div>
            <p className="text-xs font-medium text-[#C24A00] mb-2">
              Architecture fonctionnelle
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
              Quatre modules interconnectés
            </h2>
          </div>
          <p className="text-sm text-[#41544A] max-w-md">
            Chaque brique répond à un rôle distinct — usager, agent instructeur, validateur
            ou décideur — dans un cadre de gouvernance unifié.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF] mt-8">
          {modules.map((mod) => {
            const Icon = mod.icon;
            const allowed = canAccessView(ctx, mod.target);
            const isRestricted = mod.target === 'admin' || mod.target === 'intelligence';
            return (
              <article
                key={mod.index}
                className="bg-white p-7 flex flex-col justify-between hover:bg-[#F7FAF8] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#5C6F65] mb-6">
                    <span className="font-mono tabular-nums text-[#C24A00]">{mod.index}</span>
                    <Icon className="w-4 h-4 text-[#0E8A4E]" aria-hidden="true" />
                  </div>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26] leading-snug">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#C24A00] mt-1">{mod.subtitle}</p>
                  <p className="text-sm text-[#41544A] leading-relaxed mt-4">
                    {mod.description}
                  </p>
                </div>
                {allowed ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(mod.target)}
                    className="mt-8 inline-flex items-center gap-2 text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors cursor-pointer"
                  >
                    <span>{mod.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : isRestricted ? (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="mt-8 inline-flex items-center gap-2 text-xs font-medium text-[#5C6F65] hover:text-[#0B3D26] transition-colors cursor-pointer"
                  >
                    <span>Accès réservé aux profils habilités</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

      {/* ACTES & TEXTES OFFICIELS PUBLIÉS */}
      <PortalPublicActsStrip onOpenPublicActs={onOpenPublicActs} />

      {/* FICHES PRIORITAIRES & ILLUSTRATION */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col">
            <div className="relative overflow-hidden bg-[#EEF3F0] border border-[#DCE4DF] flex-1 min-h-[300px]">
              <img
                src="/src/assets/images/portal_citizen_services_1798138775697.jpg"
                alt="Cour architecturale lumineuse évoquant des services publics accessibles et accueillants"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#062819]/85 via-[#0B3D26]/30 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-7 text-white">
                <p className="text-xs text-[#FFD9BA] mb-1">
                  ADS GOV360 Services · Priorité n°1
                </p>
                <p className="font-serif-display text-2xl font-semibold leading-snug">
                  Simplifier l&apos;accès aux démarches essentielles
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#DCE4DF]">
                <h2 className="font-serif-display text-3xl font-semibold text-[#0B3D26]">
                  Fiches prioritaires du catalogue
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] whitespace-nowrap cursor-pointer"
                >
                  Tout voir →
                </button>
              </div>

              <div className="divide-y divide-[#DCE4DF]">
                {featuredProcedures.map((proc) => (
                  <button
                    key={proc.id}
                    type="button"
                    onClick={() => onOpenProcedure(proc.id)}
                    className="w-full text-left py-5 group flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <p className="text-base font-semibold text-[#0B3D26] group-hover:text-[#E05A00] transition-colors">
                        {proc.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6F65]">
                        <span className="font-mono tabular-nums">{proc.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proc.ministryName}</span>
                        <span aria-hidden="true">·</span>
                        <span>Vérif. {proc.lastVerifiedAt}</span>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <ReliabilityLabel status={proc.reliabilityStatus} compact />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TRANSPARENCE & FIABILITÉ */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#DCE4DF] p-7 sm:p-10 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 space-y-6">
              <div>
                <p className="text-xs font-medium text-[#0E8A4E] mb-2">
                  Charte de transparence &amp; gouvernance
                </p>
                <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
                  Une information qualifiée, traçable et sécurisée
                </h2>
              </div>

              <div className="space-y-5 pt-2">
                <div className="flex items-start gap-3.5">
                  <FileSearch className="w-5 h-5 text-[#E05A00] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#0B3D26] font-sans">
                      Sources systématiquement référencées
                    </h3>
                    <p className="text-sm text-[#41544A] mt-1 leading-relaxed">
                      Chaque réponse cite ses sources, leur date de mise à jour et leur niveau
                      de fiabilité. En l&apos;absence de source, la plateforme le déclare.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <ShieldCheck className="w-5 h-5 text-[#0E8A4E] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#0B3D26] font-sans">
                      Cloisonnement strict entre ministères
                    </h3>
                    <p className="text-sm text-[#41544A] mt-1 leading-relaxed">
                      Les documents internes, confidentiels et à accès restreint sont protégés
                      côté serveur avant tout affichage et avant le moteur d&apos;assistance.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <Building2 className="w-5 h-5 text-[#0B3D26] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#0B3D26] font-sans">
                      Circuit d&apos;approbation ministériel
                    </h3>
                    <p className="text-sm text-[#41544A] mt-1 leading-relaxed">
                      Les outils d&apos;analyse accélèrent le classement et la synthèse tout en
                      réservant chaque décision finale aux autorités compétentes.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col gap-2">
              <div className="relative flex-1 min-h-[300px] overflow-hidden border border-[#DCE2DE] bg-[#ECF0ED] shadow-[var(--shadow-card)]">
                <img
                  src="/src/assets/images/ministerial_council_hall_1798715490814.jpg"
                  alt="Salle contemporaine du conseil interministériel illustrant la gouvernance publique"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#052014]/55 via-transparent to-transparent pointer-events-none" />
                <p className="absolute bottom-4 left-5 right-5 text-[11px] font-medium tracking-[0.06em] text-white/95">
                  Coordination interministérielle &amp; décision publique tracée
                </p>
              </div>
              <p className="font-serif-display text-xs italic text-[#5A6E63]">
                Fig. 2 — Architecture institutionnelle au service de la transparence administrative.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t border-[#EEF3F0]">
            {RELIABILITY_CHARTER.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-2">
                  <div className={`inline-flex items-center gap-2 text-xs font-semibold ${item.tone}`}>
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-xs text-[#41544A] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ANNUAIRE & FAQ */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5">
          <h2 className="font-serif-display text-3xl font-semibold text-[#0B3D26] pb-4 border-b border-[#DCE4DF]">
            Ministères &amp; institutions
          </h2>
          <p className="text-xs text-[#5C6F65] mt-3 mb-5">
            Répertoire des départements ministériels intégrés au portail.
          </p>
          <ul className="divide-y divide-[#DCE4DF]">
            {ministries.slice(0, 6).map((m) => (
              <li key={m.id} className="py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-[#0B3D26]">{m.name}</span>
                  <span className="font-mono text-xs text-[#C24A00] shrink-0">
                    {m.acronym}
                  </span>
                </div>
                <p className="text-xs text-[#5C6F65] mt-0.5">{m.sector}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7">
          <h2 className="font-serif-display text-3xl font-semibold text-[#0B3D26] pb-4 border-b border-[#DCE4DF]">
            Questions fréquentes
          </h2>
          <div className="divide-y divide-[#DCE4DF] mt-2">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#E05A00]' : 'text-[#5C6F65]'
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-[#41544A] leading-relaxed max-w-prose">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

function PortalPublicActsStrip({
  onOpenPublicActs,
}: {
  onOpenPublicActs: (docId?: string) => void;
}) {
  const [docs, setDocs] = useState<(GovDocument & { downloadUrl: string })[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchPublicDocuments()
      .then((res) => {
        if (!cancelled) setDocs(res.documents.slice(0, 3));
      })
      .catch(() => {
        if (!cancelled) setDocs([]);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded || docs.length === 0) return null;

  const docTypeTone = (t: GovDocument['docType']) => {
    if (t === 'Décret') return 'text-[#0B3D26]';
    if (t === 'Arrêté') return 'text-[#C24A00]';
    if (t === 'Circulaire') return 'text-[#0E6F40]';
    return 'text-[#3E5248]';
  };

  return (
    <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-white border border-[#DCE2DE] shadow-[var(--shadow-card)] overflow-hidden">
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

        <div className="p-7 sm:p-11 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 pb-7 border-b border-[#DCE2DE]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A33D00]">
                <Scale className="w-3.5 h-3.5 text-[#E05A00]" aria-hidden="true" />
                <span>Journal officiel numérique</span>
                <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                <span className="text-[#0E6F40]">Diffusion publique</span>
              </div>
              <h2 className="font-serif-display text-3xl sm:text-[40px] font-semibold text-[#052014] leading-[1.08]">
                Actes, Décrets &amp; Arrêtés officiels publiés
              </h2>
              <p className="text-sm text-[#3E5248] max-w-2xl leading-relaxed">
                Consultez les derniers textes officiels rendus publics par les ministères et
                téléchargez directement leur version PDF certifiée.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPublicActs()}
              className="gov-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-sm shrink-0 cursor-pointer"
            >
              <span>Voir tous les textes officiels</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DCE2DE]">
            {docs.map((doc, idx) => (
              <article
                key={doc.id}
                className={`group flex flex-col justify-between py-6 md:py-2 ${
                  idx === 0 ? 'md:pr-8' : idx === 1 ? 'md:px-8' : 'md:pl-8'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`font-semibold uppercase tracking-[0.1em] ${docTypeTone(doc.docType)}`}>
                      {doc.docType}
                    </span>
                    <span aria-hidden="true" className="text-[#C2CCC5]">·</span>
                    <span className="font-mono text-[#5A6E63] tabular-nums">
                      {doc.uid}
                    </span>
                  </div>
                  <h3
                    onClick={() => onOpenPublicActs(doc.id)}
                    className="font-serif-display text-[23px] font-semibold text-[#052014] group-hover:text-[#C84C00] transition-colors leading-snug cursor-pointer"
                  >
                    {doc.title}
                  </h3>
                  <p className="text-[13px] text-[#3E5248] leading-relaxed line-clamp-3">
                    {doc.summary}
                  </p>
                  <p className="text-[11px] text-[#5A6E63] pt-1">
                    {doc.ministryName} · Publié le {doc.publishedAt}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[#ECF0ED] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPublicActs(doc.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3D26] hover:text-[#C84C00] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    Lire le texte
                  </button>
                  <div className="flex items-center gap-2">
                    <a
                      href={buildPublicDocumentUrl(doc.id, false)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#C2CCC5] hover:border-[#0B3D26] text-[11px] font-semibold text-[#0B3D26] rounded-sm transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      Aperçu
                    </a>
                    <a
                      href={buildPublicDocumentUrl(doc.id, true)}
                      className="gov-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-sm"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      PDF
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

