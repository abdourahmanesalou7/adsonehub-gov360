import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Flag,
  Globe,
  PanelLeft,
  PanelLeftClose,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ChatMessage,
  CitationItem,
  ConversationThread,
  LanguageCode,
  MinistryWebPortalInfo,
} from '../../types/domain';
import { CLASSIFICATION_META, LANGUAGE_OPTIONS } from '../../i18n/locales';
import {
  askAssistant,
  AssistantApiError,
  fetchOfficialMinistryPortals,
} from '../../lib/api';
import { ReliabilityLabel } from '../ui/Shared';

interface AssistantViewProps {
  ctx: ActiveSessionContext;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onOpenProcedure?: (procedureId: string) => void;
  onReportAnswer: (title: string, id: string) => void;
}

const THREADS_KEY = 'gov360_assistant_threads';

const SUGGESTION_CARDS = [
  {
    icon: FileCheck2,
    category: 'Identité & voyage',
    title: 'Renouveler mon passeport',
    prompt: 'Je souhaite renouveler mon passeport. Quelles sont les démarches ?',
    accent: 'text-[#0E8A4E] bg-[#E6F4EC]',
  },
  {
    icon: Building2,
    category: 'Entreprises',
    title: 'Créer une société au Niger',
    prompt: 'Comment créer une entreprise et quelles pièces sont demandées ?',
    accent: 'text-[#C24A00] bg-[#FFF1E6]',
  },
  {
    icon: Scale,
    category: 'Justice & état civil',
    title: 'Casier judiciaire vs nationalité',
    prompt:
      'Compare les pièces demandées pour un casier judiciaire et un certificat de nationalité.',
    accent: 'text-[#0B3D26] bg-[#EEF3F0]',
  },
  {
    icon: Globe,
    category: 'Portails officiels en direct',
    title: 'Concours & arrêtés mfpte.gouv.ne',
    prompt: 'Quels sont les derniers concours de la fonction publique sur mfpte.gouv.ne ?',
    accent: 'text-[#0E8A4E] bg-[#E6F4EC]',
  },
] as const;

const OFFICIAL_URL_REGEX =
  /^https:\/\/([a-z0-9-]+\.)*(gouv\.ne|presidence\.ne|stat-niger\.org|fonap\.ne|ansi\.ne|arcep\.ne|centif\.ne|anp\.ne|nigelec\.ne|uam\.edu\.ne|cnss\.ne)(\/|$)/i;

function getSafeOfficialHref(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return OFFICIAL_URL_REGEX.test(trimmed) ? trimmed : null;
}

function getSourceDomainLabel(c: CitationItem): string {
  if (c.sourceDomain) return c.sourceDomain;
  const safe = getSafeOfficialHref(c.externalUrl);
  if (!safe) return 'gouv.ne';
  try {
    return new URL(safe).hostname.toLowerCase();
  } catch {
    return 'gouv.ne';
  }
}

function createEmptyThread(): ConversationThread {
  return {
    id: `thr-${Date.now()}`,
    title: 'Nouvelle consultation',
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    messages: [],
  };
}

function getDateBucket(updatedAt: string): string {
  const datePart = (updatedAt || '').slice(0, 10);
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const yesterday = new Date(today.getTime() - 86400000);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);
  if (datePart === todayStr) return "Aujourd'hui";
  if (datePart === yesterdayStr) return 'Hier';
  return 'Précédemment';
}

function renderInlineMarkdown(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#0B3D26]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="font-mono text-[13px] bg-[#EEF3F0] text-[#0B3D26] px-1.5 py-0.5 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic text-[#24362D]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

function FormattedAnswer({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { type: 'ul' | 'ol'; content: string }[] = [];

  const flushList = (idx: number) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].type === 'ol';
    if (isOrdered) {
      blocks.push(
        <ol key={`list-${idx}`} className="space-y-1.5 pl-5 list-decimal marker:text-[#C24A00] marker:font-mono marker:text-xs">
          {listItems.map((item, liIdx) => (
            <li key={liIdx} className="text-[15px] leading-[1.7] text-[#1A2B22] pl-1">
              {renderInlineMarkdown(item.content, `li-${idx}-${liIdx}`)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`list-${idx}`} className="space-y-1.5 pl-5 list-disc marker:text-[#0E8A4E]">
          {listItems.map((item, liIdx) => (
            <li key={liIdx} className="text-[15px] leading-[1.7] text-[#1A2B22] pl-1">
              {renderInlineMarkdown(item.content, `ul-${idx}-${liIdx}`)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      flushList(idx);
      blocks.push(
        <h4
          key={`h-${idx}`}
          className="text-[15px] font-semibold text-[#0B3D26] pt-2 tracking-[-0.01em]"
        >
          {renderInlineMarkdown(headingMatch[1], `h-${idx}`)}
        </h4>
      );
      return;
    }

    const bulletMatch = line.match(/^[-•*]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].type !== 'ul') flushList(idx);
      listItems.push({ type: 'ul', content: bulletMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && listItems[0].type !== 'ol') flushList(idx);
      listItems.push({ type: 'ol', content: orderedMatch[1] });
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="text-[15px] leading-[1.75] text-[#14231B]">
        {renderInlineMarkdown(line, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-3">{blocks}</div>;
}

export function AssistantView({
  ctx,
  language,
  onLanguageChange,
  initialPrompt,
  onConsumeInitialPrompt,
  onOpenProcedure,
  onReportAnswer,
}: AssistantViewProps) {
  const [threads, setThreads] = useState<ConversationThread[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(THREADS_KEY) || '[]');
      return Array.isArray(saved) && saved.length > 0 ? saved : [createEmptyThread()];
    } catch {
      return [createEmptyThread()];
    }
  });
  const [activeId, setActiveId] = useState<string>(threads[0]?.id || '');
  const [input, setInput] = useState('');
  const [threadQuery, setThreadQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mode, setMode] = useState<'standard' | 'simplified' | 'compare'>('standard');
  const [loading, setLoading] = useState(false);
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [portals, setPortals] = useState<MinistryWebPortalInfo[]>([]);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeThread = threads.find((t) => t.id === activeId) || threads[0];

  useEffect(() => {
    let active = true;
    fetchOfficialMinistryPortals()
      .then((res) => {
        if (active && Array.isArray(res.portals)) setPortals(res.portals);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify(threads.slice(0, 20)));
    } catch {
      // ignore quota errors
    }
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, loading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      void sendMessage(initialPrompt.trim());
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt]);

  const activeLangMeta = LANGUAGE_OPTIONS.find((l) => l.code === language);

  const groupedThreads = useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    const filtered = q
      ? threads.filter((t) => t.title.toLowerCase().includes(q))
      : threads;
    const groups: Record<string, ConversationThread[]> = {};
    for (const t of filtered) {
      const bucket = getDateBucket(t.updatedAt);
      if (!groups[bucket]) groups[bucket] = [];
      groups[bucket].push(t);
    }
    return ['Aujourd\'hui', 'Hier', 'Précédemment']
      .filter((k) => groups[k]?.length)
      .map((label) => ({ label, items: groups[label] }));
  }, [threads, threadQuery]);

  const startNewThread = () => {
    const t = createEmptyThread();
    setThreads((prev) => [t, ...prev]);
    setActiveId(t.id);
    setInput('');
    setLastFailedPrompt(null);
    setMobileDrawerOpen(false);
    textareaRef.current?.focus();
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      const next = remaining.length > 0 ? remaining : [createEmptyThread()];
      if (activeId === id) {
        setActiveId(next[0].id);
      }
      return next;
    });
  };

  const handleCopyAnswer = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // clipboard blocked
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading || !activeThread) return;

    const userMsg: ChatMessage = {
      id: `m-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const currentHistory = activeThread.messages
      .filter((m) => !m.error)
      .map((m) => ({
        role: m.role,
        text: m.structured?.answer || m.text,
      }));

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title: t.messages.length === 0 ? text.slice(0, 52) : t.title,
              updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!textOverride) setInput('');
    setLastFailedPrompt(null);
    setLoading(true);

    try {
      const structured = await askAssistant(ctx, {
        question: text,
        mode,
        language,
        history: currentHistory,
        includeWebSearch: webSearchEnabled,
      });

      const assistantMsg: ChatMessage = {
        id: `m-a-${Date.now()}`,
        role: 'assistant',
        text: structured.answer,
        timestamp: new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        structured,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...t.messages, assistantMsg] }
            : t
        )
      );
    } catch (err) {
      setLastFailedPrompt(text);
      const suggestedDocuments =
        err instanceof AssistantApiError ? err.suggestedDocuments : undefined;
      const suggestedWebSources =
        err instanceof AssistantApiError ? err.suggestedWebSources : undefined;
      const errMsg: ChatMessage = {
        id: `m-e-${Date.now()}`,
        role: 'assistant',
        text: '',
        timestamp: new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        error:
          err instanceof Error
            ? err.message
            : "Impossible de joindre le service d'assistance IA.",
        suggestedDocuments,
        suggestedWebSources,
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id ? { ...t, messages: [...t.messages, errMsg] } : t
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#F7FAF8]">
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 px-1">
            <img
              src="/assets/aistudio/image_6f3b22af.png"
              alt="République du Niger"
              className="w-6 h-6 object-contain"
            />
            <span className="text-xs font-semibold text-[#0B3D26] tracking-tight">
              GOV360 Assistant
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="lg:hidden p-1.5 text-[#5C6F65] hover:text-[#0B3D26] rounded-md cursor-pointer"
            aria-label="Fermer l'historique"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={startNewThread}
          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-xl hover:bg-[#115235] transition-all shadow-[0_2px_8px_rgba(11,61,38,0.14)] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Nouvelle conversation
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7D8F85] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={threadQuery}
            onChange={(e) => setThreadQuery(e.target.value)}
            placeholder="Rechercher un échange…"
            className="w-full bg-white border border-[#DCE4DF] pl-8 pr-3 py-1.5 text-xs text-[#0B3D26] rounded-lg placeholder:text-[#7D8F85] focus:outline-none focus:border-[#0E8A4E]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
        {groupedThreads.length === 0 ? (
          <p className="text-xs text-[#7D8F85] px-2.5 py-4 text-center">
            Aucune conversation trouvée.
          </p>
        ) : (
          groupedThreads.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#7D8F85]">
                {group.label}
              </p>
              {group.items.map((t) => {
                const active = t.id === activeThread?.id;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-lg transition-colors ${
                      active
                        ? 'bg-white text-[#0B3D26] shadow-[0_1px_2px_rgba(11,61,38,0.06)] ring-1 ring-[#DCE4DF]'
                        : 'text-[#41544A] hover:bg-[#EEF3F0]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(t.id);
                        setMobileDrawerOpen(false);
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <p
                        className={`text-xs truncate ${
                          active ? 'font-semibold text-[#0B3D26]' : 'font-medium'
                        }`}
                      >
                        {t.title}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteThread(t.id)}
                      aria-label="Supprimer cette conversation"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-[#7D8F85] hover:text-[#991B1B] rounded transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      <div className="p-3.5 border-t border-[#DCE4DF] bg-[#F2F6F3]">
        <div className="flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-full bg-[#0B3D26] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#0B3D26] truncate">
              {ctx.clearanceLabel}
            </p>
            <p className="text-[10px] text-[#5C6F65] truncate">
              {ctx.ministryId !== 'all'
                ? `Périmètre ${ctx.ministryId.toUpperCase()} · Sourcé`
                : 'Accès documentaire contrôlé'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const hasMessages = Boolean(activeThread && activeThread.messages.length > 0);

  return (
    <div className="max-w-[1440px] mx-auto px-2 sm:px-4 lg:px-6 py-4 animate-gov-in">
      <div className="relative flex h-[calc(100vh-148px)] min-h-[620px] max-h-[900px] bg-white border border-[#DCE4DF] rounded-2xl overflow-hidden shadow-[0_8px_36px_rgba(11,61,38,0.06)]">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden lg:block shrink-0 border-r border-[#DCE4DF] transition-all duration-200 overflow-hidden ${
            sidebarOpen ? 'w-[272px]' : 'w-0 border-r-0'
          }`}
        >
          <div className="w-[272px] h-full">{renderSidebarContent()}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-[#0B3D26]/30 backdrop-blur-[2px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative w-[280px] max-w-[85vw] h-full shadow-2xl border-r border-[#DCE4DF] z-10">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main ChatGPT-Style Conversation Surface */}
        <section className="flex-1 flex flex-col min-w-0 bg-white relative">
          {/* Top Minimal Bar */}
          <header className="shrink-0 h-14 px-3 sm:px-5 border-b border-[#EEF3F0] flex items-center justify-between gap-3 bg-white/90 backdrop-blur-sm z-10">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 text-[#41544A] hover:bg-[#EEF3F0] rounded-lg cursor-pointer"
                aria-label="Ouvrir l'historique"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="hidden lg:inline-flex p-2 text-[#41544A] hover:bg-[#EEF3F0] rounded-lg transition-colors cursor-pointer"
                title={sidebarOpen ? 'Masquer l’historique' : 'Afficher l’historique'}
                aria-label={sidebarOpen ? 'Masquer l’historique' : 'Afficher l’historique'}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeft className="w-4 h-4" />
                )}
              </button>

              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={startNewThread}
                  className="hidden lg:inline-flex p-2 text-[#41544A] hover:bg-[#EEF3F0] rounded-lg transition-colors cursor-pointer"
                  title="Nouvelle conversation"
                  aria-label="Nouvelle conversation"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}

              <div className="flex items-center gap-2 min-w-0 pl-1">
                <h1 className="text-sm font-semibold text-[#0B3D26] truncate">
                  {hasMessages ? activeThread.title : 'ADS GOV360 Assistant'}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-[#0E8A4E] bg-[#E6F4EC] px-2 py-0.5 rounded-full shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0E8A4E]" />
                  {webSearchEnabled ? 'Sourcé · Web officiel' : 'Sourcé'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:inline-flex bg-[#F2F6F3] p-0.5 rounded-lg border border-[#E4ECE7]">
                {(
                  [
                    { id: 'standard', label: 'Standard' },
                    { id: 'simplified', label: 'Simplifié' },
                    { id: 'compare', label: 'Comparer' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                      mode === opt.id
                        ? 'bg-white text-[#0B3D26] shadow-[0_1px_2px_rgba(11,61,38,0.08)]'
                        : 'text-[#5C6F65] hover:text-[#0B3D26]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Langue de réponse"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                className="bg-[#F7FAF8] border border-[#DCE4DF] px-2.5 py-1.5 text-xs font-medium text-[#0B3D26] rounded-lg focus:outline-none focus:border-[#0E8A4E]"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </header>

          {language !== 'fr' && activeLangMeta && (
            <div className="mx-auto w-full max-w-3xl px-4 pt-3">
              <div className="bg-[#FFFBEB] border border-[#F59E0B]/30 px-3.5 py-2 text-xs text-[#92400E] rounded-xl">
                <strong>Information multilingue :</strong> {activeLangMeta.note}
              </div>
            </div>
          )}

          {/* Scrollable Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 scroll-smooth">
            <div className="max-w-3xl mx-auto py-6 sm:py-8">
              {!hasMessages ? (
                <div className="min-h-[420px] flex flex-col justify-center items-center text-center py-6 space-y-8">
                  <div className="space-y-4">
                    <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F7FAF8] border border-[#DCE4DF] flex items-center justify-center shadow-[0_4px_16px_rgba(11,61,38,0.06)]">
                      <img
                        src="/assets/aistudio/image_6f3b22af.png"
                        alt="République du Niger"
                        className="w-11 h-11 object-contain"
                      />
                    </div>
                    <div className="space-y-2">
                      <h2 className="font-serif-display text-3xl sm:text-5xl font-semibold text-[#0B3D26] tracking-tight">
                        Comment puis-je vous aider ?
                      </h2>
                      <p className="text-sm text-[#5C6F65] max-w-lg mx-auto leading-relaxed">
                        Réponses structurées, adossées aux textes officiels autorisés pour votre
                        profil, avec citations vérifiables.
                      </p>
                    </div>
                  </div>

                  <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                    {SUGGESTION_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.title}
                          type="button"
                          onClick={() => void sendMessage(card.prompt)}
                          className="group p-4 bg-white border border-[#DCE4DF] rounded-2xl hover:border-[#0E8A4E]/60 hover:bg-[#F7FAF8] transition-all shadow-[0_1px_2px_rgba(11,61,38,0.03)] hover:shadow-[0_6px_18px_rgba(11,61,38,0.06)] cursor-pointer text-left"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${card.accent}`}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            <ArrowUpRight className="w-4 h-4 text-[#9AA9A0] group-hover:text-[#E05A00] transition-colors" />
                          </div>
                          <p className="text-[11px] font-medium text-[#7D8F85] mt-3">
                            {card.category}
                          </p>
                          <p className="text-sm font-semibold text-[#0B3D26] mt-0.5">
                            {card.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {portals.length > 0 && (
                    <div className="w-full pt-3 space-y-3 border-t border-[#EEF3F0]">
                      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#5C6F65]">
                        <Globe className="w-3.5 h-3.5 text-[#0E8A4E]" />
                        <span>
                          {portals.length} portails officiels &amp; structures publiques du Niger
                        </span>
                      </div>

                      {(
                        [
                          {
                            key: 'gov',
                            label: 'Présidence & Ministères',
                            items: portals.filter(
                              (p) => p.category === 'presidence' || p.category === 'ministere'
                            ),
                          },
                          {
                            key: 'agencies',
                            label: 'Agences, institutions & services publics',
                            items: portals.filter(
                              (p) => p.category === 'agence' || p.category === 'structure'
                            ),
                          },
                        ] as const
                      )
                        .filter((g) => g.items.length > 0)
                        .map((group) => (
                          <div key={group.key} className="space-y-1.5">
                            <p className="text-[10px] font-medium text-[#7D8F85]">
                              {group.label}
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {group.items.map((portal) => {
                                const safeUrl = getSafeOfficialHref(portal.url);
                                if (!safeUrl) return null;
                                const isDirect = portal.mode === 'direct';
                                return (
                                  <a
                                    key={portal.id}
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`${portal.name}${isDirect ? ' — Accès direct officiel' : ' — Consultation en direct'}`}
                                    className="group inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F7FAF8] hover:bg-white border border-[#DCE4DF] hover:border-[#0E8A4E] rounded-full text-[11px] text-[#0B3D26] transition-all shadow-[0_1px_2px_rgba(11,61,38,0.03)]"
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isDirect ? 'bg-[#E05A00]' : 'bg-[#0E8A4E]'
                                      }`}
                                    />
                                    <span className="font-semibold">{portal.acronym}</span>
                                    <span className="font-mono text-[10px] text-[#5C6F65] group-hover:text-[#0B3D26]">
                                      {portal.domain.replace(/^www\./, '')}
                                    </span>
                                    <ArrowUpRight className="w-3 h-3 text-[#9AA9A0] group-hover:text-[#E05A00]" />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-8 pb-6">
                  {activeThread.messages.map((msg) => {
                    if (msg.role === 'user') {
                      return (
                        <div key={msg.id} className="flex justify-end group">
                          <div className="max-w-[82%] sm:max-w-[75%] space-y-1">
                            <div className="bg-[#0B3D26] text-white px-4.5 py-3 rounded-2xl rounded-tr-sm text-[15px] leading-relaxed shadow-[0_2px_10px_rgba(11,61,38,0.12)]">
                              <p className="whitespace-pre-wrap">{msg.text}</p>
                            </div>
                            <p className="text-[10px] font-mono text-[#9AA9A0] text-right pr-1 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                              {msg.timestamp}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    if (msg.error) {
                      return (
                        <div key={msg.id} className="flex gap-3.5 items-start">
                          <div className="w-8 h-8 rounded-full bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0 mt-0.5">
                            <Flag className="w-3.5 h-3.5" />
                          </div>
                          <div
                            className="flex-1 bg-[#FEF2F2] border border-[#DC2626]/20 p-4 rounded-2xl text-sm text-[#991B1B] space-y-2.5"
                            role="alert"
                          >
                            <p className="font-semibold">
                              Impossible de traiter cette demande
                            </p>
                            <p className="text-xs leading-relaxed text-[#7F1D1D]">
                              {msg.error}
                            </p>
                            {msg.suggestedDocuments && msg.suggestedDocuments.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-[#DC2626]/15 space-y-2">
                                <p className="text-[11px] font-semibold text-[#0B3D26] flex items-center gap-1.5">
                                  <Scale className="w-3.5 h-3.5 text-[#E05A00]" />
                                  Documents officiels publics correspondants (téléchargement direct)
                                </p>
                                <div className="grid grid-cols-1 gap-2">
                                  {msg.suggestedDocuments.map((doc) => (
                                    <div
                                      key={doc.id}
                                      className="bg-white border border-[#DCE4DF] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-[#0B3D26] truncate">
                                          {doc.docType ? `${doc.docType} — ` : ''}
                                          {doc.title}
                                        </p>
                                        <p className="text-[10px] font-mono text-[#5C6F65] mt-0.5">
                                          {doc.uid} · {doc.ministryName}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <a
                                          href={doc.downloadUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7FAF8] border border-[#C5D1C9] hover:border-[#0B3D26] text-[11px] font-semibold text-[#0B3D26] rounded-md"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          Aperçu
                                        </a>
                                        <a
                                          href={`${doc.downloadUrl}?download=1`}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-[11px] font-semibold rounded-md transition-colors"
                                        >
                                          <Download className="w-3 h-3" />
                                          PDF
                                        </a>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {msg.suggestedWebSources && msg.suggestedWebSources.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-[#DC2626]/15 space-y-2">
                                <p className="text-[11px] font-semibold text-[#0B3D26] flex items-center gap-1.5">
                                  <Globe className="w-3.5 h-3.5 text-[#0E8A4E]" />
                                  Publications officielles trouvées en direct sur les sites des ministères
                                </p>
                                <div className="grid grid-cols-1 gap-2">
                                  {msg.suggestedWebSources.map((src) => {
                                    const safeHref = getSafeOfficialHref(src.externalUrl);
                                    const domain = getSourceDomainLabel(src);
                                    return (
                                      <div
                                        key={src.id}
                                        className="bg-white border border-[#0E8A4E]/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                      >
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="px-1.5 py-0.5 bg-[#E6F4EC] text-[#0B3D26] text-[9px] font-bold uppercase tracking-wide rounded">
                                              {domain}
                                            </span>
                                            {(src.publishedDate || src.lastVerifiedAt) && (
                                              <span className="text-[10px] font-mono text-[#5C6F65] tabular-nums">
                                                {src.publishedDate || src.lastVerifiedAt}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-xs font-semibold text-[#0B3D26]">
                                            {src.title}
                                          </p>
                                          {src.excerpt && (
                                            <p className="text-[11px] text-[#41544A] line-clamp-2">
                                              {src.excerpt}
                                            </p>
                                          )}
                                          <p className="text-[10px] text-[#5C6F65]">
                                            {src.ministryName}
                                          </p>
                                        </div>
                                        {safeHref && (
                                          <a
                                            href={safeHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0E8A4E] hover:bg-[#0B3D26] text-white text-[11px] font-semibold rounded-lg transition-colors shrink-0"
                                          >
                                            <span>Consulter</span>
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {lastFailedPrompt && (
                              <button
                                type="button"
                                onClick={() => void sendMessage(lastFailedPrompt)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#991B1B]/25 text-[#991B1B] rounded-lg hover:bg-[#FEE2E2]/40 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Réessayer
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const s = msg.structured!;
                    const liveWebCitations = s.citations.filter(
                      (c) => c.sourceType === 'web_ministry' || c.isLiveWeb
                    );
                    const internalCitations = s.citations.filter(
                      (c) => c.sourceType !== 'web_ministry' && !c.isLiveWeb
                    );
                    const consultedPortals = s.webSourcesConsulted || [];

                    return (
                      <article key={msg.id} className="flex gap-3.5 sm:gap-4 items-start animate-gov-in">
                        <div className="w-8 h-8 rounded-full bg-white border border-[#DCE4DF] flex items-center justify-center shrink-0 mt-0.5 shadow-[0_1px_3px_rgba(11,61,38,0.06)]">
                          <img
                            src="/assets/aistudio/image_6f3b22af.png"
                            alt="ADS GOV360"
                            className="w-5 h-5 object-contain"
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-4">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-xs font-semibold text-[#0B3D26]">
                              ADS GOV360 Assistant
                            </span>
                            <ReliabilityLabel status={s.reliabilityStatus} />
                          </div>

                          {s.languageNote && (
                            <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#F59E0B]/25 px-3.5 py-2 rounded-xl">
                              {s.languageNote}
                            </p>
                          )}

                          <FormattedAnswer text={s.answer} />

                          {s.steps.length > 0 && (
                            <div className="bg-[#F7FAF8] border border-[#E4ECE7] rounded-2xl p-4 sm:p-5 space-y-3">
                              <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#E05A00]" />
                                Étapes recommandées
                              </p>
                              <ol className="space-y-2.5">
                                {s.steps.map((step, i) => (
                                  <li
                                    key={i}
                                    className="flex items-start gap-3 text-[14px] leading-relaxed text-[#1F3128]"
                                  >
                                    <span className="w-5 h-5 rounded-full bg-white border border-[#C5D1C9] text-[#C24A00] font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                      {i + 1}
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}

                          {s.recommendedAdministration && (
                            <div className="border-l-2 border-[#0E8A4E] bg-[#F7FAF8]/70 pl-3.5 pr-3 py-2 rounded-r-lg text-xs text-[#41544A]">
                              <strong className="text-[#0B3D26]">Orientation :</strong>{' '}
                              {s.recommendedAdministration}
                            </div>
                          )}

                          {/* Always-visible premium Sources de l'information panel */}
                          <section
                            aria-label="Sources de l'information"
                            className="rounded-2xl border border-[#D4E0D8] bg-[#F7FAF8] overflow-hidden shadow-[0_2px_12px_rgba(11,61,38,0.04)]"
                          >
                            <div className="h-[2.5px] grid grid-cols-3">
                              <div className="bg-[#E05A00]" />
                              <div className="bg-white" />
                              <div className="bg-[#0E8A4E]" />
                            </div>

                            <div className="p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-md bg-white border border-[#DCE4DF] text-[#0E8A4E] inline-flex items-center justify-center">
                                    <Globe className="w-3.5 h-3.5" />
                                  </span>
                                  <h3 className="text-xs font-semibold text-[#0B3D26] tracking-tight">
                                    Sources de l&apos;information
                                  </h3>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                  {liveWebCitations.length > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#0B3D26] font-semibold">
                                      {liveWebCitations.length} web officiel
                                    </span>
                                  )}
                                  {internalCitations.length > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#DCE4DF] text-[#41544A]">
                                      {internalCitations.length} acte{internalCitations.length > 1 ? 's' : ''} / fiche{internalCitations.length > 1 ? 's' : ''}
                                    </span>
                                  )}
                                  {s.citations.length === 0 && (
                                    <span className="text-[#7D8F85]">Aucune source correspondante</span>
                                  )}
                                </div>
                              </div>

                              {s.citations.length > 0 ? (
                                <div className="grid grid-cols-1 gap-2.5">
                                  {liveWebCitations.map((c) => {
                                    const safeHref = getSafeOfficialHref(c.externalUrl);
                                    const domain = getSourceDomainLabel(c);
                                    return (
                                      <div
                                        key={`web-${c.id}`}
                                        className="bg-white border border-[#0E8A4E]/30 rounded-xl p-3.5 space-y-2 shadow-[0_1px_3px_rgba(11,61,38,0.03)]"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#E6F4EC] text-[#0B3D26] text-[10px] font-semibold rounded-md">
                                              <Globe className="w-3 h-3 text-[#0E8A4E]" />
                                              Portail officiel
                                            </span>
                                            <span className="font-mono text-[10px] font-medium text-[#0E8A4E] bg-[#F7FAF8] border border-[#DCE4DF] px-1.5 py-0.5 rounded">
                                              {domain}
                                            </span>
                                          </div>
                                          {(c.publishedDate || c.lastVerifiedAt) && (
                                            <span className="font-mono text-[10px] text-[#5C6F65] tabular-nums">
                                              Publié le {c.publishedDate || c.lastVerifiedAt}
                                            </span>
                                          )}
                                        </div>

                                        <div className="space-y-1">
                                          <p className="text-[13px] font-semibold text-[#0B3D26] leading-snug">
                                            {c.title}
                                          </p>
                                          <p className="text-[11px] text-[#5C6F65]">
                                            {c.ministryName}
                                          </p>
                                          {c.excerpt && (
                                            <p className="text-xs text-[#41544A] leading-relaxed">
                                              {c.excerpt}
                                            </p>
                                          )}
                                        </div>

                                        {safeHref && (
                                          <div className="pt-0.5">
                                            <a
                                              href={safeHref}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B3D26] hover:bg-[#E05A00] text-white text-[11px] font-semibold rounded-lg transition-colors"
                                            >
                                              <span>Consulter sur {domain}</span>
                                              <ArrowUpRight className="w-3.5 h-3.5" />
                                            </a>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}

                                  {internalCitations.map((c) => {
                                    const isPdf = Boolean(c.downloadable && c.downloadUrl);
                                    return (
                                      <div
                                        key={`${c.sourceType}-${c.id}`}
                                        className={`bg-white border rounded-xl p-3.5 space-y-2 ${
                                          isPdf ? 'border-[#E05A00]/35' : 'border-[#DCE4DF]'
                                        }`}
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            {isPdf ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#FFF1E6] text-[#C24A00] text-[10px] font-semibold rounded-md">
                                                <Scale className="w-3 h-3" />
                                                {c.docType || 'Acte officiel'}
                                              </span>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#EEF3F0] text-[#0B3D26] text-[10px] font-semibold rounded-md">
                                                {c.sourceType === 'procedure' ? 'Fiche procédure' : 'Référentiel'}
                                              </span>
                                            )}
                                            <span className="font-mono text-[10px] text-[#5C6F65]">
                                              {c.uid}
                                            </span>
                                          </div>
                                          <span
                                            className={`text-[10px] font-medium ${
                                              CLASSIFICATION_META[c.classification].color
                                            }`}
                                          >
                                            {CLASSIFICATION_META[c.classification].label}
                                          </span>
                                        </div>

                                        <div className="space-y-1">
                                          <p className="text-[13px] font-semibold text-[#0B3D26] leading-snug">
                                            {c.title}
                                          </p>
                                          <p className="text-[11px] text-[#5C6F65] font-mono tabular-nums">
                                            {c.ministryName}
                                            {c.sourceReference ? ` · ${c.sourceReference}` : ''} · vérif. {c.lastVerifiedAt}
                                          </p>
                                          {c.excerpt && (
                                            <p className="text-xs text-[#41544A] leading-relaxed">
                                              {c.excerpt}
                                            </p>
                                          )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                          {c.sourceType === 'procedure' && onOpenProcedure && (
                                            <button
                                              type="button"
                                              onClick={() => onOpenProcedure(c.id)}
                                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7FAF8] border border-[#C5D1C9] hover:border-[#0E8A4E] text-[#0B3D26] text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                                            >
                                              Ouvrir la fiche complète
                                              <ArrowUpRight className="w-3 h-3" />
                                            </button>
                                          )}
                                          {isPdf && c.downloadUrl && (
                                            <>
                                              <a
                                                href={c.downloadUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7FAF8] border border-[#C5D1C9] hover:border-[#0B3D26] text-[11px] font-semibold text-[#0B3D26] rounded-lg transition-colors"
                                              >
                                                <ExternalLink className="w-3 h-3" />
                                                Aperçu PDF
                                              </a>
                                              <a
                                                href={`${c.downloadUrl}?download=1`}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E05A00] hover:bg-[#C24A00] text-white text-[11px] font-semibold rounded-lg transition-colors"
                                              >
                                                <Download className="w-3 h-3" />
                                                Télécharger PDF
                                              </a>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-xs text-[#5C6F65] bg-white border border-dashed border-[#DCE4DF] rounded-xl px-3.5 py-2.5">
                                  Aucune source officielle vérifiée n&apos;a été trouvée pour cette demande.
                                </p>
                              )}

                              {consultedPortals.length > 0 && (
                                <div className="pt-2.5 border-t border-[#E4ECE7] flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8F85]">
                                    Portails interrogés :
                                  </span>
                                  {consultedPortals.map((p) => {
                                    const safeHref = getSafeOfficialHref(p.url);
                                    const isOk = p.status === 'ok';
                                    const dotColor = isOk ? 'bg-[#0E8A4E]' : 'bg-[#9AA9A0]';
                                    const labelText = `${p.domain}${p.matchedCount > 0 ? ` (${p.matchedCount})` : ''}`;
                                    return safeHref ? (
                                      <a
                                        key={p.id}
                                        href={safeHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`${p.name} — ${isOk ? 'Accessible' : p.status === 'timeout' ? 'Délai dépassé' : 'Indisponible'}`}
                                        className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#41544A] hover:text-[#0B3D26] transition-colors"
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                        <span className="underline decoration-[#DCE4DF] hover:decoration-[#0E8A4E] underline-offset-2">
                                          {labelText}
                                        </span>
                                      </a>
                                    ) : (
                                      <span
                                        key={p.id}
                                        className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#7D8F85]"
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                        {labelText}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </section>

                          {/* Action toolbar under assistant reply */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-[#5C6F65]">
                            <button
                              type="button"
                              onClick={() => void handleCopyAnswer(msg.id, s.answer)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[#F2F6F3] hover:text-[#0B3D26] transition-colors cursor-pointer"
                              title="Copier la réponse"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-[#0E8A4E]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onReportAnswer(`Réponse assistant (${msg.timestamp})`, msg.id)
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[#FEF2F2] hover:text-[#991B1B] transition-colors cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              <span>Signaler</span>
                            </button>

                            <span className="ml-auto font-mono text-[10px] text-[#9AA9A0] tabular-nums">
                              {msg.timestamp}
                            </span>
                          </div>

                          {s.disclaimer && (
                            <p className="text-[11px] text-[#7D8F85] leading-relaxed">
                              {s.disclaimer}
                            </p>
                          )}

                          {s.followUpSuggestions.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {s.followUpSuggestions.map((sug) => (
                                <button
                                  key={sug}
                                  type="button"
                                  onClick={() => void sendMessage(sug)}
                                  className="text-xs text-[#0B3D26] bg-white border border-[#DCE4DF] hover:border-[#E05A00] hover:bg-[#FFF9F4] px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                                >
                                  {sug}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}

                  {loading && (
                    <div className="flex gap-3.5 sm:gap-4 items-start">
                      <div className="w-8 h-8 rounded-full bg-white border border-[#DCE4DF] flex items-center justify-center shrink-0 mt-0.5">
                        <img
                          src="/assets/aistudio/image_6f3b22af.png"
                          alt="ADS GOV360"
                          className="w-5 h-5 object-contain animate-pulse"
                        />
                      </div>
                      <div className="flex-1 space-y-2.5 pt-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5C6F65]">
                          <span>
                            {webSearchEnabled
                              ? 'Consultation des portails officiels du Niger & synthèse sourcée'
                              : 'Analyse des textes autorisés'}
                          </span>
                          <span className="inline-flex gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#E05A00] animate-bounce [animation-delay:-0.2s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0E8A4E] animate-bounce [animation-delay:-0.1s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0B3D26] animate-bounce" />
                          </span>
                        </div>
                        {webSearchEnabled && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {['interieur.gouv.ne', 'mfpte.gouv.ne', 'stat-niger.org', 'ansi.ne'].map((d) => (
                              <span
                                key={d}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7FAF8] border border-[#DCE4DF] font-mono text-[10px] text-[#41544A] animate-pulse"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0E8A4E]" />
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="space-y-2 animate-pulse max-w-xl">
                          <div className="h-3 bg-[#EEF3F0] rounded-full w-4/5" />
                          <div className="h-3 bg-[#EEF3F0] rounded-full w-full" />
                          <div className="h-3 bg-[#EEF3F0] rounded-full w-3/5" />
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
              )}
            </div>
          </div>

          {/* Floating ChatGPT-Style Composer */}
          <div className="shrink-0 bg-gradient-to-t from-white via-white to-white/80 px-4 sm:px-6 pt-2 pb-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="max-w-3xl mx-auto"
            >
              {/* Mobile mode selector */}
              <div className="sm:hidden flex items-center justify-center gap-1 mb-2">
                {(
                  [
                    { id: 'standard', label: 'Standard' },
                    { id: 'simplified', label: 'Simplifié' },
                    { id: 'compare', label: 'Comparer' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-full cursor-pointer ${
                      mode === opt.id
                        ? 'bg-[#0B3D26] text-white'
                        : 'bg-[#F2F6F3] text-[#5C6F65]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-[#CBD7D0] bg-white shadow-[0_6px_26px_rgba(11,61,38,0.08)] focus-within:border-[#0E8A4E] focus-within:shadow-[0_8px_32px_rgba(11,61,38,0.12)] transition-all px-4 pt-3 pb-2.5">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Posez votre question administrative (passeport, casier judiciaire, NIF, création d’entreprise)…"
                  disabled={loading}
                  className="w-full resize-none bg-transparent text-[15px] text-[#0B3D26] placeholder:text-[#7D8F85] leading-relaxed focus:outline-none max-h-40 disabled:opacity-60"
                />

                <div className="flex items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#7D8F85]">
                    <button
                      type="button"
                      onClick={() => setWebSearchEnabled((v) => !v)}
                      aria-pressed={webSearchEnabled}
                      title="Consulter en direct les ministères, agences et structures publiques vérifiés du Niger"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                        webSearchEnabled
                          ? 'bg-[#E6F4EC] border-[#0E8A4E]/40 text-[#0B3D26]'
                          : 'bg-[#F7FAF8] border-[#DCE4DF] text-[#5C6F65] hover:border-[#C5D1C9]'
                      }`}
                    >
                      <Globe
                        className={`w-3 h-3 ${
                          webSearchEnabled ? 'text-[#0E8A4E]' : 'text-[#7D8F85]'
                        }`}
                      />
                      <span>Portails officiels du Niger</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          webSearchEnabled ? 'bg-[#0E8A4E]' : 'bg-[#9AA9A0]'
                        }`}
                      />
                    </button>
                    <span className="hidden sm:inline font-mono">
                      Entrée : envoyer · Maj+Entrée : ligne
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Envoyer la question"
                    className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-all cursor-pointer ${
                      input.trim() && !loading
                        ? 'bg-[#0B3D26] text-white hover:bg-[#115235] shadow-[0_2px_8px_rgba(11,61,38,0.2)]'
                        : 'bg-[#E4ECE7] text-[#9AA9A0] cursor-not-allowed'
                    }`}
                  >
                    <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#7D8F85] text-center mt-2">
                ADS GOV360 s&apos;appuie uniquement sur les sources autorisées. Ne saisissez
                jamais de données personnelles sensibles.
              </p>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
