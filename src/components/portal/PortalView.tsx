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
      {/* HERO ARCHITECTURAL — BLANC, ORANGE & VERT SOUVERAIN */}
      <section className="relative bg-white border-b border-[#DCE4DF] overflow-hidden">
        <div
          className="absolute inset-0 bg-institutional-grid opacity-70 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -top-36 -left-24 w-[480px] h-[480px] rounded-full bg-[#E05A00]/[0.05] blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-36 -right-20 w-[540px] h-[540px] rounded-full bg-[#0E8A4E]/[0.06] blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Colonne gauche : Message souverain & recherche */}
            <div className="lg:col-span-8">
              <p className="text-xs font-semibold text-[#C24A00] tracking-wide mb-5">
                Portail numérique des services publics · ADS ONEHUB
              </p>
              <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[64px] font-semibold leading-[1.03] tracking-[-0.015em] text-[#0B3D26]">
                L&apos;intelligence au service de l&apos;État et des citoyens.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-[#41544A] leading-relaxed max-w-2xl">
                Un portail souverain qui unifie les démarches administratives en ligne, la
                mémoire documentaire des ministères et une assistance intelligente rigoureusement
                sourcée.
              </p>

              {/* Barre de recherche administrative centrale */}
              <form
                onSubmit={handleSearch}
                className="mt-10 flex flex-col sm:flex-row gap-2.5 max-w-2xl bg-white p-1.5 border border-[#C5D1C9] rounded-sm shadow-[0_12px_36px_-18px_rgba(11,61,38,0.2)]"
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

            {/* Colonne droite : Socle institutionnel mettant en valeur les armoiries */}
            <div className="lg:col-span-4">
              <div className="bg-white border border-[#DCE4DF] shadow-[0_18px_46px_-22px_rgba(11,61,38,0.22)] rounded-sm overflow-hidden">
                <div className="h-[4px] w-full niger-tricolor-rule" aria-hidden="true" />
                <div className="px-7 pt-9 pb-8 flex flex-col items-center text-center">
                  <div className="w-full max-w-[270px] aspect-[16/10] flex items-center justify-center bg-white">
                    <img
                      src="/assets/aistudio/image_6f3b22af.png"
                      alt="Armoiries de la République du Niger"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <p className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#C24A00] mt-4">
                    Fraternité · Travail · Progrès
                  </p>
                  <div className="w-16 h-[1px] bg-[#DCE4DF] my-4" aria-hidden="true" />
                  <p className="font-serif-display text-2xl font-semibold text-[#0B3D26] leading-tight">
                    Guichet numérique unifié
                  </p>
                  <p className="text-xs text-[#41544A] mt-2 leading-relaxed max-w-[28ch]">
                    Dépôt en ligne, contrôle documentaire sécurisé et suivi officiel des dossiers.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('demandes')}
                    className="mt-6 w-full py-3 px-4 bg-[#0B3D26] text-white hover:bg-[#0E8A4E] text-xs font-semibold rounded-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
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

      {/* RUBAN CHIFFRÉ */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 -mt-16 relative z-10">
        <div className="bg-white border border-[#DCE4DF] shadow-[0_12px_34px_-16px_rgba(11,61,38,0.14)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE4DF]">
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
              Fiches de procédures ({outdatedCount} à actualiser)
            </p>
          </div>
          <div className="p-6 sm:p-7">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#0E8A4E]">
              {ministries.length}
            </p>
            <p className="text-xs text-[#41544A] mt-1.5">Espaces ministériels cloisonnés</p>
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

  const badgeTone = (t: GovDocument['docType']) => {
    if (t === 'Décret') return 'bg-[#0B3D26] text-white';
    if (t === 'Arrêté') return 'bg-[#E05A00] text-white';
    if (t === 'Circulaire') return 'bg-[#0E8A4E] text-white';
    return 'bg-[#EEF3F0] text-[#0B3D26] border border-[#C5D1C9]';
  };

  return (
    <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-white border border-[#DCE4DF] rounded-sm overflow-hidden shadow-[0_8px_30px_rgba(11,61,38,0.05)]">
        <div className="h-1 grid grid-cols-3">
          <div className="bg-[#E05A00]" />
          <div className="bg-[#EEF3F0]" />
          <div className="bg-[#0E8A4E]" />
        </div>

        <div className="p-7 sm:p-10 space-y-7">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#DCE4DF]">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#C24A00] inline-flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-[#E05A00]" />
                Journal officiel numérique · Diffusion publique
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
                Actes, Décrets &amp; Arrêtés officiels publiés
              </h2>
              <p className="text-sm text-[#41544A] max-w-2xl">
                Consultez les derniers textes officiels rendus publics par les ministères et
                téléchargez directement leur version PDF certifiée.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPublicActs()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-xs font-semibold rounded-sm transition-colors shrink-0 cursor-pointer"
            >
              <span>Voir tous les textes officiels</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {docs.map((doc) => (
              <article
                key={doc.id}
                className="group bg-[#F7FAF8] border border-[#DCE4DF] hover:border-[#E05A00] rounded-sm p-6 flex flex-col justify-between transition-all hover:bg-white hover:shadow-[0_8px_24px_rgba(11,61,38,0.07)]"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 font-semibold uppercase tracking-wide text-[10px] rounded-sm ${badgeTone(doc.docType)}`}
                    >
                      {doc.docType}
                    </span>
                    <span className="font-mono text-[#C24A00] font-semibold tabular-nums">
                      {doc.uid}
                    </span>
                  </div>
                  <h3
                    onClick={() => onOpenPublicActs(doc.id)}
                    className="font-serif-display text-xl font-semibold text-[#0B3D26] group-hover:text-[#E05A00] transition-colors leading-snug cursor-pointer"
                  >
                    {doc.title}
                  </h3>
                  <p className="text-xs text-[#41544A] leading-relaxed line-clamp-3">
                    {doc.summary}
                  </p>
                  <p className="text-[11px] text-[#5C6F65] pt-1">
                    {doc.ministryName} · Publié le {doc.publishedAt}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#DCE4DF] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPublicActs(doc.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3D26] hover:text-[#E05A00] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Lire
                  </button>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={buildPublicDocumentUrl(doc.id, false)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-[#C5D1C9] hover:border-[#0B3D26] text-[11px] font-semibold text-[#0B3D26] rounded-sm transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Aperçu
                    </a>
                    <a
                      href={buildPublicDocumentUrl(doc.id, true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-[11px] font-semibold rounded-sm transition-colors"
                    >
                      <Download className="w-3 h-3" />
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

