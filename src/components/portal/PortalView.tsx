import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSearch,
  HelpCircle,
  Layers,
  LineChart,
  MessageSquareText,
  Search,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import type {
  AppView,
  Ministry,
  Procedure,
  ServiceCategory,
} from '../../types/domain';
import { ReliabilityLabel } from '../ui/Shared';

interface PortalViewProps {
  ministries: Ministry[];
  categories: ServiceCategory[];
  procedures: Procedure[];
  onNavigate: (view: AppView) => void;
  onSearchToServices: (query: string, categoryId?: string) => void;
  onOpenProcedure: (procedureId: string) => void;
  onAskAssistant: (prompt: string) => void;
  onOpenQuickSearch: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'ADS GOV360 est-il un portail officiel de l’État du Niger ?',
    a: 'Non. ADS GOV360 est une plateforme technologique indépendante conçue et éditée par ADS ONEHUB. Elle a vocation à accompagner la modernisation numérique administrative, mais toute adoption ou interconnexion officielle requiert une validation formelle des autorités compétentes.',
  },
  {
    q: 'Les coûts et délais affichés dans cette version sont-ils officiels ?',
    a: 'Dans cet environnement de démonstration, toutes les fiches portent explicitement la mention « Donnée de démonstration · À valider ». Aucun tarif ou délai non vérifié n’est présenté comme officiel.',
  },
  {
    q: 'Comment l’assistant IA évite-t-il les informations inventées ?',
    a: 'L’assistant fonctionne selon une architecture RAG : il interroge d’abord le corpus documentaire autorisé selon votre rôle, qualifie systématiquement la fiabilité (validée, ancienne, démonstration ou indisponible), cite ses sources et refuse de spéculer lorsque la donnée manque.',
  },
  {
    q: 'Un ministère peut-il lire les documents confidentiels d’un autre ministère ?',
    a: 'Non. Chaque ministère dispose d’un espace logique cloisonné. Le contrôle d’accès par rôle et par classification (Public, Interne, Confidentiel, Accès restreint) est appliqué côté serveur avant l’affichage et avant toute injection dans l’assistant IA.',
  },
  {
    q: 'Comment les langues nationales sont-elles prises en charge ?',
    a: 'Le français est la langue initiale de référence. L’architecture est prête pour Haoussa, Zarma, Kanouri et Tamasheq ; toute restitution automatique non validée par un traducteur habilité porte explicitement la mention « traduction indicative — non officielle ».',
  },
];

const RELIABILITY_CHARTER = [
  {
    icon: CheckCircle2,
    title: 'Officielle validée',
    tone: 'text-[#0E8A4E]',
    desc: 'Issue d’un texte officiel approuvé humainement par l’administration propriétaire.',
  },
  {
    icon: HelpCircle,
    title: 'Démonstration / à valider',
    tone: 'text-[#41544A]',
    desc: 'Gabarit préparatoire ADS ONEHUB. Tarifs et délais non confirmés officiellement.',
  },
  {
    icon: Clock,
    title: 'Ancienne / à re-vérifier',
    tone: 'text-[#C24A00]',
    desc: 'Date de vérification ancienne : à confirmer auprès du service compétent.',
  },
  {
    icon: AlertTriangle,
    title: 'Information indisponible',
    tone: 'text-[#991B1B]',
    desc: 'Aucune source autorisée suffisante : l’assistant refuse de spéculer.',
  },
];

export function PortalView({
  ministries,
  categories,
  procedures,
  onNavigate,
  onSearchToServices,
  onOpenProcedure,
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
      subtitle: 'Priorité citoyenne',
      description:
        'Catalogue structuré des démarches couvrant 15 domaines clés, fiches normalisées, checklists interactives et signalements.',
      icon: BookOpen,
      target: 'services',
      cta: 'Explorer le catalogue',
    },
    {
      index: '02',
      title: 'ADS GOV360 Assistant',
      subtitle: 'Architecture RAG sourcée',
      description:
        'Questions-réponses en langage naturel avec références systématiques, qualification de fiabilité et explications simplifiées.',
      icon: MessageSquareText,
      target: 'assistant',
      cta: "Interroger l'assistant",
    },
    {
      index: '03',
      title: 'ADS GOV360 Admin',
      subtitle: 'Espaces ministériels isolés',
      description:
        'Gestion documentaire sécurisée, importation, classement assisté par IA, 4 niveaux de confidentialité et validation humaine.',
      icon: Layers,
      target: 'admin',
      cta: "Ouvrir l'espace admin",
    },
    {
      index: '04',
      title: 'ADS GOV360 Intelligence',
      subtitle: 'Pilotage & mémoire',
      description:
        'Indicateurs stratégiques filtrés par période, détection d’obsolescence, requêtes sans réponse et rapports imprimables.',
      icon: LineChart,
      target: 'intelligence',
      cta: 'Consulter les analyses',
    },
  ];

  const featuredProcedures = procedures.slice(0, 4);
  const outdatedCount = procedures.filter((p) => p.reliabilityStatus === 'outdated').length;

  return (
    <div className="space-y-24 pb-10 animate-gov-in">
      {/* HERO ARCHITECTURAL — BLANC, ORANGE & VERT SOUVERAIN */}
      <section className="relative bg-white border-b border-[#DCE4DF] overflow-hidden">
        <div
          className="absolute inset-0 bg-institutional-grid opacity-70 pointer-events-none"
          aria-hidden="true"
        />
        {/* Halo subtil très discret orange & vert dans les coins supérieurs */}
        <div
          className="absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full bg-[#E05A00]/[0.05] blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 -right-20 w-[520px] h-[520px] rounded-full bg-[#0E8A4E]/[0.06] blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Colonne gauche : Message souverain & recherche */}
            <div className="lg:col-span-8">
              <p className="text-xs font-medium text-[#C24A00] tracking-wide mb-5">
                Une solution conçue par ADS ONEHUB · Environnement de démonstration
              </p>
              <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[60px] font-semibold leading-[1.05] tracking-tight text-[#0B3D26]">
                L&apos;intelligence au service de l&apos;État et des citoyens.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-[#41544A] leading-relaxed max-w-2xl">
                ADS GOV360 unifie l&apos;information administrative, la mémoire documentaire des
                ministères et une assistance IA rigoureusement sourcée pour accompagner la
                transformation numérique de l&apos;administration publique.
              </p>

              {/* Barre de recherche administrative centrale */}
              <form
                onSubmit={handleSearch}
                className="mt-9 flex flex-col sm:flex-row gap-2.5 max-w-2xl bg-white p-1.5 border border-[#C5D1C9] rounded-sm shadow-[0_8px_28px_-14px_rgba(11,61,38,0.16)]"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#5C6F65] absolute left-4 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher une démarche : passeport, acte de naissance, NIF, entreprise…"
                    className="w-full bg-white text-[#0F1D16] placeholder:text-[#5C6F65] pl-11 pr-4 py-3 text-sm rounded-sm min-h-[48px] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-7 py-3 bg-[#E05A00] text-white hover:bg-[#C24A00] text-sm font-semibold rounded-sm transition-colors whitespace-nowrap shrink-0 min-h-[48px] cursor-pointer"
                >
                  Rechercher
                </button>
              </form>

              {/* Accès rapides */}
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#41544A]">
                <span className="text-[#5C6F65]">Accès direct :</span>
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
                <span aria-hidden="true" className="text-[#C5D1C9]">·</span>
                <button
                  type="button"
                  onClick={() => onSearchToServices('', 'cat-entreprises')}
                  className="underline decoration-[#0E8A4E]/60 underline-offset-4 hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Créer une entreprise
                </button>
                <span aria-hidden="true" className="text-[#C5D1C9]">·</span>
                <button
                  type="button"
                  onClick={() => onSearchToServices('', 'cat-justice')}
                  className="underline decoration-[#E05A00]/60 underline-offset-4 hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Casier judiciaire
                </button>
                <span aria-hidden="true" className="text-[#C5D1C9]">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('demandes')}
                  className="underline decoration-[#0E8A4E]/60 underline-offset-4 hover:text-[#0B3D26] font-semibold text-[#0B3D26] transition-colors cursor-pointer"
                >
                  Déposer une demande
                </button>
                <span aria-hidden="true" className="text-[#C5D1C9]">·</span>
                <button
                  type="button"
                  onClick={onOpenQuickSearch}
                  className="inline-flex items-center gap-1.5 text-[#5C6F65] hover:text-[#0B3D26] transition-colors cursor-pointer"
                >
                  <span>Navigation rapide</span>
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-[#F7FAF8] border border-[#DCE4DF] rounded-sm text-[#0B3D26]">
                    Ctrl+K
                  </kbd>
                </button>
              </div>
            </div>

            {/* Colonne droite : Socle institutionnel mettant en valeur l'emblème fourni */}
            <div className="lg:col-span-4">
              <div className="bg-white border border-[#DCE4DF] shadow-[0_14px_38px_-18px_rgba(11,61,38,0.18)] rounded-sm overflow-hidden">
                <div className="h-[4px] w-full niger-tricolor-rule" aria-hidden="true" />
                <div className="px-7 pt-8 pb-7 flex flex-col items-center text-center">
                  <div className="w-full max-w-[260px] aspect-[16/10] flex items-center justify-center bg-white">
                    <img
                      src="/assets/aistudio/image_6f3b22af.png"
                      alt="Armoiries de la République du Niger"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="w-16 h-[1px] bg-[#DCE4DF] my-5" aria-hidden="true" />
                  <p className="font-serif-display text-2xl font-semibold text-[#0B3D26] leading-tight">
                    Modernisation publique
                  </p>
                  <p className="text-xs text-[#41544A] mt-2 leading-relaxed max-w-[26ch]">
                    Guichet numérique unifié, pièces vérifiées et traçabilité ministérielle.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('demandes')}
                    className="mt-6 w-full py-2.5 px-4 bg-[#0B3D26] text-white hover:bg-[#0E8A4E] text-xs font-semibold rounded-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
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

      {/* RUBAN CHIFFRÉ (DONNÉES RÉELLES DU STORE) */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 -mt-16 relative z-10">
        <div className="bg-white border border-[#DCE4DF] shadow-[0_10px_30px_-14px_rgba(11,61,38,0.12)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE4DF]">
          <div className="p-6 sm:p-7">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#E05A00]">
              {categories.length}
            </p>
            <p className="text-xs text-[#41544A] mt-1.5">Domaines administratifs structurés</p>
          </div>
          <div className="p-6 sm:p-7">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#0B3D26]">
              {procedures.length}
            </p>
            <p className="text-xs text-[#41544A] mt-1.5">
              Fiches gabarits ({outdatedCount} signalée{outdatedCount > 1 ? 's' : ''} à re-vérifier)
            </p>
          </div>
          <div className="p-6 sm:p-7">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#0E8A4E]">
              {ministries.length}
            </p>
            <p className="text-xs text-[#41544A] mt-1.5">Espaces ministériels isolés</p>
          </div>
          <div className="p-6 sm:p-7">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#0B3D26]">
              4
            </p>
            <p className="text-xs text-[#41544A] mt-1.5">
              Niveaux de classification documentaire
            </p>
          </div>
        </div>
      </section>

      {/* PARCOURS CITOYEN EN 4 ÉTAPES */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#DCE4DF]">
          <div>
            <p className="text-xs font-medium text-[#0E8A4E] mb-2">
              Dématérialisation maîtrisée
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
              desc: 'Sélectionnez votre démarche (passeport, casier, nationalité, acte civil) et vérifiez les conditions d’éligibilité.',
              accent: 'text-[#C24A00]',
            },
            {
              num: '02',
              title: 'Dépôt & pré-analyse',
              desc: 'Téléversez vos justificatifs (PDF ou photo). Le système vérifie format, lisibilité, intégrité et concordance.',
              accent: 'text-[#0E8A4E]',
            },
            {
              num: '03',
              title: 'Validation humaine',
              desc: 'Un agent habilité examine chaque pièce face au rapport indicatif et statue de manière souveraine et tracée.',
              accent: 'text-[#0B3D26]',
            },
            {
              num: '04',
              title: 'Quittance & suivi',
              desc: 'Suivez l’avancement par référence unique et imprimez votre récépissé aux couleurs institutionnelles.',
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
        <div className="bg-[#0B3D26] text-white grid grid-cols-1 lg:grid-cols-12 border border-[#0B3D26] overflow-hidden shadow-[0_14px_34px_-18px_rgba(11,61,38,0.35)]">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-medium text-[#FFD9BA] mb-2">
                ADS GOV360 Assistant · Intelligence sourcée
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold leading-tight text-white">
                Une réponse claire, adossée à des sources identifiées
              </h2>
              <p className="text-sm text-[#D7E6DC] mt-4 leading-relaxed max-w-xl">
                Posez votre question en langage naturel : l&apos;assistant analyse uniquement les
                documents autorisés pour votre profil, indique explicitement le niveau de
                fiabilité et refuse d&apos;inventer un tarif ou un délai non vérifié.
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
            Chaque brique répond à un rôle distinct — usager, agent ministériel, validateur
            ou décideur — avec une gouvernance unifiée.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-[#DCE4DF] border border-[#DCE4DF] mt-8">
          {modules.map((mod) => {
            const Icon = mod.icon;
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
                <button
                  type="button"
                  onClick={() => onNavigate(mod.target)}
                  className="mt-8 inline-flex items-center gap-2 text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors cursor-pointer"
                >
                  <span>{mod.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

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
                  Charte de transparence &amp; fiabilité
                </p>
                <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
                  Une information qualifiée, traçable et honnête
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
                      côté serveur avant l&apos;affichage et avant le moteur IA.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <Building2 className="w-5 h-5 text-[#0B3D26] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#0B3D26] font-sans">
                      Validation humaine avant toute publication
                    </h3>
                    <p className="text-sm text-[#41544A] mt-1 leading-relaxed">
                      L&apos;intelligence artificielle assiste le classement et la synthèse sans
                      jamais se substituer aux autorités compétentes.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[260px] overflow-hidden border border-[#DCE4DF] bg-[#EEF3F0]">
              <img
                src="/src/assets/images/portal_digital_governance_1798138776772.jpg"
                alt="Bureau institutionnel épuré évoquant la gouvernance documentaire et la rigueur administrative"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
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
            Administrations modélisées
          </h2>
          <p className="text-xs text-[#5C6F65] mt-3 mb-5">
            Référentiel de démonstration — contacts officiels à rattacher après convention.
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
