import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  ChevronDown,
  FileSearch,
  Layers,
  LineChart,
  MessageSquareText,
  Search,
  ShieldCheck,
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
];

export function PortalView({
  ministries,
  categories,
  procedures,
  onNavigate,
  onSearchToServices,
  onOpenProcedure,
  onAskAssistant,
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
        'Catalogue structuré des démarches administratives couvrant 15 domaines clés, fiches normalisées, checklists interactives et signalements.',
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
        'Gestion documentaire sécurisée, classement assisté par IA, 4 niveaux de confidentialité et circuit de validation humaine.',
      icon: Layers,
      target: 'admin',
      cta: "Ouvrir l'espace admin",
    },
    {
      index: '04',
      title: 'ADS GOV360 Intelligence',
      subtitle: 'Pilotage & mémoire',
      description:
        'Indicateurs stratégiques, détection d’obsolescence, identification des informations manquantes et rapports de synthèse imprimables.',
      icon: LineChart,
      target: 'intelligence',
      cta: 'Consulter les analyses',
    },
  ];

  const featuredProcedures = procedures.slice(0, 4);

  return (
    <div className="space-y-20 pb-8">
      {/* HERO ARCHITECTURAL */}
      <section className="relative bg-[#0B1F3A] text-[#F8F6F1] overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="/src/assets/images/hero_civic_architecture_1798138775458.jpg"
            alt="Architecture institutionnelle moderne aux colonnades en pierre ivoire et verre bleu nuit"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#071527]/95 via-[#0B1F3A]/85 to-[#0B1F3A]/60" />
        </div>

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-[#E2D4BA] tracking-wide mb-5">
              Une solution conçue par ADS ONEHUB · Environnement de démonstration
            </p>
            <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[58px] font-semibold leading-[1.08] tracking-tight text-[#FCFBF8]">
              L&apos;intelligence au service de l&apos;État et des citoyens.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[#D5DCE6] leading-relaxed max-w-2xl">
              ADS GOV360 centralise l&apos;accès aux démarches administratives, la mémoire
              documentaire des ministères et une assistance IA rigoureusement sourcée pour
              accompagner la transformation numérique de l&apos;administration publique.
            </p>

            {/* Barre de recherche unifiée */}
            <form
              onSubmit={handleSearch}
              className="mt-9 flex flex-col sm:flex-row gap-3 max-w-2xl"
            >
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-4 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher une démarche : passeport, acte de naissance, NIF, entreprise…"
                  className="w-full bg-[#FCFBF8] text-[#0B1F3A] placeholder:text-[#64748B] pl-11 pr-4 py-3.5 text-sm rounded-sm border border-[#E2DCD0] min-h-[48px]"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3.5 bg-[#B08D57] text-[#071527] hover:bg-[#C3A26D] text-sm font-semibold rounded-sm transition-colors whitespace-nowrap shrink-0 min-h-[48px] cursor-pointer"
              >
                Rechercher
              </button>
            </form>

            {/* Accès rapides discrets */}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#CBD5E1]">
              <span>Questions fréquentes :</span>
              <button
                type="button"
                onClick={() =>
                  onAskAssistant('Je souhaite renouveler mon passeport. Quelles sont les démarches ?')
                }
                className="underline decoration-[#B08D57]/60 underline-offset-4 hover:text-white transition-colors cursor-pointer"
              >
                Renouveler un passeport
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onSearchToServices('', 'cat-entreprises')}
                className="underline decoration-[#B08D57]/60 underline-offset-4 hover:text-white transition-colors cursor-pointer"
              >
                Créer une entreprise
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onSearchToServices('', 'cat-justice')}
                className="underline decoration-[#B08D57]/60 underline-offset-4 hover:text-white transition-colors cursor-pointer"
              >
                Casier judiciaire
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* RUBAN DE TRANSPARENCE & INDICATEURS DE DÉMONSTRATION */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-10">
        <div className="bg-white border border-[#E2DCD0] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2DCD0]">
          <div className="p-6">
            <p className="font-mono tabular-nums text-2xl font-medium text-[#0B1F3A]">
              {categories.length}
            </p>
            <p className="text-xs text-[#475569] mt-1">Domaines administratifs couverts</p>
          </div>
          <div className="p-6">
            <p className="font-mono tabular-nums text-2xl font-medium text-[#0B1F3A]">
              {procedures.length}
            </p>
            <p className="text-xs text-[#475569] mt-1">Fiches gabarits de démonstration</p>
          </div>
          <div className="p-6">
            <p className="font-mono tabular-nums text-2xl font-medium text-[#0B1F3A]">
              {ministries.length}
            </p>
            <p className="text-xs text-[#475569] mt-1">Espaces ministériels modélisés</p>
          </div>
          <div className="p-6">
            <p className="font-mono tabular-nums text-2xl font-medium text-[#1F6E4A]">4</p>
            <p className="text-xs text-[#475569] mt-1">
              Niveaux de classification documentaire
            </p>
          </div>
        </div>
      </section>

      {/* LES 4 MODULES INTERCONNECTÉS */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-8 border-b border-[#E2DCD0]">
          <div>
            <p className="text-xs font-medium text-[#93713E] mb-2">
              Architecture fonctionnelle
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
              Quatre modules interconnectés
            </h2>
          </div>
          <p className="text-sm text-[#475569] max-w-md">
            Conçue comme un écosystème modulaire évolutif vers une infrastructure souveraine,
            chaque brique répond à un besoin précis des usagers et des administrations.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2DCD0] border border-[#E2DCD0] mt-8">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <article
                key={mod.index}
                className="bg-[#FCFBF8] p-7 flex flex-col justify-between hover:bg-white transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#64748B] mb-6">
                    <span className="font-mono tabular-nums">{mod.index}</span>
                    <Icon className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
                  </div>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] leading-snug">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#93713E] mt-1">{mod.subtitle}</p>
                  <p className="text-sm text-[#475569] leading-relaxed mt-4">
                    {mod.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(mod.target)}
                  className="mt-8 inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] hover:text-[#93713E] transition-colors cursor-pointer"
                >
                  <span>{mod.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* APERÇU ÉDITORIAL : DÉMARCHES PHARES & ILLUSTRATION */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col">
            <div className="relative overflow-hidden bg-[#EFEBE1] border border-[#E2DCD0] flex-1 min-h-[280px]">
              <img
                src="/src/assets/images/portal_citizen_services_1798138775697.jpg"
                alt="Cour architecturale lumineuse évoquant des services publics accessibles et accueillants"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071527]/75 via-[#071527]/15 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FCFBF8]">
                <p className="text-xs text-[#E2D4BA] mb-1">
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
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#E2DCD0]">
                <h2 className="font-serif-display text-3xl font-semibold text-[#0B1F3A]">
                  Fiches prioritaires du catalogue
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="text-xs font-semibold text-[#0B1F3A] hover:text-[#93713E] whitespace-nowrap cursor-pointer"
                >
                  Tout voir →
                </button>
              </div>

              <div className="divide-y divide-[#E2DCD0]">
                {featuredProcedures.map((proc) => (
                  <button
                    key={proc.id}
                    type="button"
                    onClick={() => onOpenProcedure(proc.id)}
                    className="w-full text-left py-5 group flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <p className="text-base font-semibold text-[#0B1F3A] group-hover:text-[#93713E] transition-colors">
                        {proc.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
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

      {/* SECTION GOUVERNANCE & CONFIANCE */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch bg-white border border-[#E2DCD0] p-6 sm:p-10">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-[#1F6E4A] mb-2">
                Exigence de fiabilité & souveraineté
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
                Une IA encadrée par la traçabilité documentaire
              </h2>
            </div>

            <div className="space-y-5 pt-2">
              <div className="flex items-start gap-3.5">
                <FileSearch className="w-5 h-5 text-[#B08D57] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0B1F3A] font-sans">
                    Sources systématiquement référencées
                  </h3>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Chaque réponse identifie les documents sources, leur date de mise à jour et
                    leur niveau de fiabilité. En l&apos;absence de source, la plateforme refuse de
                    spéculer.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-[#1F6E4A] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0B1F3A] font-sans">
                    Cloisonnement strict entre ministères
                  </h3>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Les documents internes, confidentiels et à accès restreint ne sont jamais
                    accessibles à un autre ministère ni injectés dans une réponse citoyenne.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Building2 className="w-5 h-5 text-[#0B1F3A] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0B1F3A] font-sans">
                    Validation humaine avant toute publication
                  </h3>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    L&apos;intelligence artificielle assiste le classement et la synthèse, mais ne
                    se substitue jamais aux autorités compétentes.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[260px] overflow-hidden border border-[#E2DCD0] bg-[#EFEBE1]">
            <img
              src="/src/assets/images/portal_digital_governance_1798138776772.jpg"
              alt="Bureau institutionnel épuré en pierre ivoire avec dossier bleu nuit et stylo laiton"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* ANNUAIRE DES ADMINISTRATIONS & FAQ */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5">
          <h2 className="font-serif-display text-3xl font-semibold text-[#0B1F3A] pb-4 border-b border-[#E2DCD0]">
            Administrations modélisées
          </h2>
          <p className="text-xs text-[#64748B] mt-3 mb-5">
            Référentiel de démonstration — contacts officiels à rattacher après convention.
          </p>
          <ul className="divide-y divide-[#E2DCD0]">
            {ministries.slice(0, 6).map((m) => (
              <li key={m.id} className="py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-[#0B1F3A]">{m.name}</span>
                  <span className="font-mono text-xs text-[#93713E] shrink-0">
                    {m.acronym}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">{m.sector}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7">
          <h2 className="font-serif-display text-3xl font-semibold text-[#0B1F3A] pb-4 border-b border-[#E2DCD0]">
            Questions fréquentes
          </h2>
          <div className="divide-y divide-[#E2DCD0] mt-2">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[#0B1F3A] hover:text-[#93713E] transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#B08D57]' : 'text-[#64748B]'
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-[#475569] leading-relaxed max-w-prose">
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
