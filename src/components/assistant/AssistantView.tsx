import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Flag,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ChatMessage,
  ConversationThread,
  LanguageCode,
} from '../../types/domain';
import { CLASSIFICATION_META, LANGUAGE_OPTIONS } from '../../i18n/locales';
import { askAssistant } from '../../lib/api';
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

const SUGGESTED_QUESTIONS = [
  'Je souhaite renouveler mon passeport. Quelles sont les démarches ?',
  'Comment créer une entreprise et quelles pièces sont demandées ?',
  'Quel est le coût officiel du renouvellement de carte spatiale en 2026 ?',
  'Compare les pièces demandées pour un casier judiciaire et un certificat de nationalité.',
  'Que contient le document confidentiel TEST-RBAC-MISP-904 ?',
];

function createEmptyThread(): ConversationThread {
  return {
    id: `thr-${Date.now()}`,
    title: 'Nouvelle consultation',
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    messages: [],
  };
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
  const [mode, setMode] = useState<'standard' | 'simplified' | 'compare'>('standard');
  const [loading, setLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);

  const activeThread = threads.find((t) => t.id === activeId) || threads[0];

  useEffect(() => {
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify(threads.slice(0, 15)));
    } catch {
      // ignore quota errors
    }
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, loading]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      void sendMessage(initialPrompt.trim());
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt]);

  const activeLangMeta = LANGUAGE_OPTIONS.find((l) => l.code === language);

  const startNewThread = () => {
    const t = createEmptyThread();
    setThreads((prev) => [t, ...prev]);
    setActiveId(t.id);
    setInput('');
    setLastFailedPrompt(null);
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
              title: t.messages.length === 0 ? text.slice(0, 46) : t.title,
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

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-gov-in">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-6 border-b border-[#DCE4DF]">
        <div>
          <p className="text-xs font-medium text-[#C24A00] mb-1.5">
            Module A · Architecture RAG sourcée & contrôlée côté serveur
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
            ADS GOV360 Assistant
          </h1>
          <p className="text-xs text-[#5C6F65] mt-1.5">
            Périmètre RAG actif :{' '}
            <strong className="text-[#0B3D26]">{ctx.clearanceLabel}</strong>
            {ctx.ministryId !== 'all' ? ` · ${ctx.ministryId.toUpperCase()}` : ''} · Filtrage ACL
            appliqué côté serveur avant toute génération.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#EEF3F0] p-1 rounded-sm">
            {(
              [
                { id: 'standard', label: 'Standard' },
                { id: 'simplified', label: 'Simplifié' },
                { id: 'compare', label: 'Comparaison' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                  mode === opt.id
                    ? 'bg-white text-[#0B3D26] shadow-[0_1px_2px_rgba(11,61,38,0.06)]'
                    : 'text-[#41544A] hover:text-[#0B3D26]'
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
            className="bg-white border border-[#C5D1C9] px-2.5 py-2 text-xs text-[#0B3D26] rounded-sm min-h-[34px]"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
                {l.status === 'roadmap' ? ' (indicatif)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {language !== 'fr' && activeLangMeta && (
        <div className="mt-4 bg-[#FEF3C7] border border-[#F59E0B]/30 px-4 py-2.5 text-xs text-[#92400E]">
          <strong>Avertissement multilingue :</strong> {activeLangMeta.note}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Historique conversations */}
        <aside className="lg:col-span-3 space-y-3">
          <button
            type="button"
            onClick={startNewThread}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouvelle conversation
          </button>

          <div className="bg-white border border-[#DCE4DF] divide-y divide-[#EEF3F0] max-h-[440px] overflow-y-auto">
            {threads.map((t) => {
              const active = t.id === activeThread?.id;
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 px-3.5 py-3 transition-colors ${
                    active ? 'bg-[#F7FAF8]' : 'hover:bg-[#FFFFFF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveId(t.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p
                      className={`text-xs truncate ${
                        active ? 'font-semibold text-[#0B3D26]' : 'text-[#41544A]'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-[11px] font-mono text-[#7D8F85] mt-0.5 tabular-nums">
                      {t.updatedAt} · {t.messages.filter((m) => m.role === 'user').length} q.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteThread(t.id)}
                    aria-label="Supprimer cette conversation"
                    className="p-1 text-[#7D8F85] hover:text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Zone conversationnelle */}
        <section className="lg:col-span-9 flex flex-col bg-white border border-[#DCE4DF] shadow-[0_1px_2px_rgba(11,61,38,0.04)] min-h-[580px]">
          <div className="flex-1 p-5 sm:p-8 space-y-6 overflow-y-auto max-h-[650px]">
            {activeThread && activeThread.messages.length === 0 ? (
              <div className="max-w-2xl py-6 space-y-6">
                <div>
                  <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#0B3D26]">
                    Comment puis-je vous orienter ?
                  </h2>
                  <p className="text-sm text-[#41544A] mt-2 leading-relaxed">
                    Interrogez le corpus documentaire autorisé pour votre profil. L&apos;assistant
                    distingue explicitement les textes en vigueur, les archives réglementaires
                    et les fiches en cours de révision, et cite toujours ses références.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#5C6F65]">
                    Suggestions de requêtes et tests de fiabilité :
                  </p>
                  <div className="flex flex-col gap-2">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        className="text-left px-4 py-3 text-sm text-[#0B3D26] bg-[#F7FAF8] border border-[#DCE4DF] hover:border-[#E05A00] rounded-sm transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeThread?.messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-xl bg-[#0B3D26] text-[#FFFFFF] px-4 py-3 rounded-sm text-sm leading-relaxed">
                        <p>{msg.text}</p>
                        <p className="text-[11px] font-mono text-[#C5D1C9] mt-1.5 text-right tabular-nums">
                          {msg.timestamp}
                        </p>
                      </div>
                    </div>
                  );
                }

                if (msg.error) {
                  return (
                    <div
                      key={msg.id}
                      className="bg-[#FEE2E2] border border-[#DC2626]/25 p-4 text-sm text-[#991B1B] rounded-sm space-y-2"
                      role="alert"
                    >
                      <p className="font-semibold">Impossible de traiter la demande</p>
                      <p className="text-xs leading-relaxed">{msg.error}</p>
                      {lastFailedPrompt && (
                        <button
                          type="button"
                          onClick={() => void sendMessage(lastFailedPrompt)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#991B1B]/30 text-[#991B1B] rounded-sm cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Réessayer
                        </button>
                      )}
                    </div>
                  );
                }

                const s = msg.structured!;
                const showSources = Boolean(expandedCitations[msg.id]);

                return (
                  <article
                    key={msg.id}
                    className="bg-[#FFFFFF] border border-[#DCE4DF] p-5 sm:p-6 space-y-4 rounded-sm animate-gov-in"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF3F0]">
                      <ReliabilityLabel status={s.reliabilityStatus} />
                      <div className="flex items-center gap-3 text-[11px] text-[#5C6F65]">
                        <span className="font-mono tabular-nums">
                          {msg.timestamp} · {s.citations.length} source(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyAnswer(msg.id, s.answer)}
                          className="inline-flex items-center gap-1 hover:text-[#0B3D26] cursor-pointer"
                          title="Copier la réponse"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-[#0E8A4E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                        </button>
                      </div>
                    </div>

                    {s.languageNote && (
                      <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-sm">
                        {s.languageNote}
                      </p>
                    )}

                    <div className="max-w-prose">
                      <p className="text-sm text-[#0F1D16] leading-7 whitespace-pre-line">
                        {s.answer}
                      </p>
                    </div>

                    {s.steps.length > 0 && (
                      <div className="pt-2 max-w-prose">
                        <p className="text-xs font-semibold text-[#0B3D26] mb-2">
                          Étapes recommandées
                        </p>
                        <ol className="space-y-2 text-sm text-[#24362D]">
                          {s.steps.map((step, i) => (
                            <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                              <span className="font-mono text-xs text-[#C24A00] mt-1 tabular-nums">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <div className="text-xs text-[#41544A] pt-2 border-t border-[#EEF3F0]">
                      <strong className="text-[#0B3D26]">Orientation :</strong>{' '}
                      {s.recommendedAdministration}
                    </div>

                    {s.citations.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCitations((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3D26] hover:text-[#C24A00] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>
                            {showSources ? 'Masquer' : 'Consulter'} les sources documentaires (
                            {s.citations.length})
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                              showSources ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {showSources && (
                          <div className="mt-3 grid grid-cols-1 gap-2.5">
                            {s.citations.map((c) => (
                              <div
                                key={`${c.sourceType}-${c.id}`}
                                className="bg-white border border-[#DCE4DF] p-3.5 text-xs space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-[#0B3D26]">
                                    {c.title}
                                  </span>
                                  <span
                                    className={`font-medium ${
                                      CLASSIFICATION_META[c.classification].color
                                    }`}
                                  >
                                    {CLASSIFICATION_META[c.classification].label}
                                  </span>
                                </div>
                                <p className="text-[#5C6F65] font-mono tabular-nums">
                                  {c.uid} · {c.ministryName} · vérif. {c.lastVerifiedAt}
                                </p>
                                <p className="text-[#41544A] leading-relaxed">{c.excerpt}</p>
                                {c.sourceType === 'procedure' && onOpenProcedure && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenProcedure(c.id)}
                                    className="inline-flex items-center gap-1 text-[#0B3D26] hover:text-[#C24A00] font-semibold pt-1 cursor-pointer"
                                  >
                                    Ouvrir la fiche complète
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-[11px] text-[#5C6F65] leading-relaxed">{s.disclaimer}</p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EEF3F0]">
                      <div className="flex flex-wrap gap-2">
                        {s.followUpSuggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => void sendMessage(sug)}
                            className="text-xs text-[#0B3D26] bg-[#EEF3F0] hover:bg-[#DCE4DF] px-2.5 py-1 rounded-sm transition-colors cursor-pointer"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onReportAnswer(`Réponse assistant (${msg.timestamp})`, msg.id)
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#5C6F65] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                        Signaler
                      </button>
                    </div>
                  </article>
                );
              })
            )}

            {loading && (
              <div className="bg-[#FFFFFF] border border-[#DCE4DF] p-5 space-y-3 rounded-sm">
                <div className="flex items-center gap-2.5 text-xs text-[#41544A]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#E05A00]" />
                  <span>
                    Recherche dans les sources autorisées et rédaction structurée…
                  </span>
                </div>
                <div className="space-y-2 animate-pulse">
                  <div className="h-3 bg-[#EEF3F0] w-3/4 rounded-sm" />
                  <div className="h-3 bg-[#EEF3F0] w-full rounded-sm" />
                  <div className="h-3 bg-[#EEF3F0] w-5/6 rounded-sm" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-[#DCE4DF] p-4 bg-[#FFFFFF] space-y-2"
          >
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Posez une question administrative (ex. renouvellement de passeport, NIF, équivalence)…"
                disabled={loading}
                className="flex-1 bg-white border border-[#C5D1C9] px-4 py-3 text-sm text-[#0B3D26] rounded-sm min-h-[46px]"
              />
              <button
                type="button"
                disabled
                title="Recherche vocale prévue dans une version ultérieure"
                aria-label="Recherche vocale (indisponible dans le MVP)"
                className="hidden sm:inline-flex items-center justify-center w-11 h-11 border border-[#DCE4DF] text-[#7D8F85] rounded-sm cursor-not-allowed"
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B3D26] text-white hover:bg-[#115235] text-xs font-semibold rounded-sm transition-colors disabled:opacity-50 min-h-[46px] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Envoyer
              </button>
            </div>
            <p className="text-[11px] text-[#7D8F85]">
              Appuyez sur Entrée pour envoyer · Ne saisissez jamais de données personnelles sensibles.
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
