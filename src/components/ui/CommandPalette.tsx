import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Database,
  FileText,
  Layers,
  LineChart,
  MessageSquareText,
  Search,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  AppView,
  Procedure,
  ServiceCategory,
} from '../../types/domain';
import { canAccessView } from '../../lib/rbac';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  ctx: ActiveSessionContext;
  categories: ServiceCategory[];
  procedures: Procedure[];
  onNavigate: (view: AppView) => void;
  onOpenProcedure: (procedureId: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onAskAssistant: (prompt: string) => void;
}

interface PaletteItem {
  id: string;
  group: 'Navigation' | 'Démarches' | 'Domaines';
  title: string;
  subtitle: string;
  icon: typeof Search;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  ctx,
  categories,
  procedures,
  onNavigate,
  onOpenProcedure,
  onSelectCategory,
  onAskAssistant,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const navItems: PaletteItem[] = [
      {
        id: 'nav-portal',
        group: 'Navigation',
        title: 'Accueil & Portail citoyen',
        subtitle: 'Vue principale ADS GOV360',
        icon: ArrowRight,
        action: () => onNavigate('portal'),
      },
      {
        id: 'nav-services',
        group: 'Navigation',
        title: 'Catalogue des services',
        subtitle: '15 domaines administratifs et checklists',
        icon: BookOpen,
        action: () => onNavigate('services'),
      },
      {
        id: 'nav-demandes',
        group: 'Navigation',
        title: 'Déposer ou suivre une demande',
        subtitle: 'Passeport, casier judiciaire, nationalité, acte de naissance',
        icon: ClipboardList,
        action: () => onNavigate('demandes'),
      },
      {
        id: 'nav-assistant',
        group: 'Navigation',
        title: 'Assistant IA sourcé',
        subtitle: 'Poser une question administrative en langage naturel',
        icon: MessageSquareText,
        action: () => onNavigate('assistant'),
      },
      ...(canAccessView(ctx, 'admin')
        ? [
            {
              id: 'nav-admin',
              group: 'Navigation' as const,
              title: 'Espace Admin & instruction des dossiers',
              subtitle: 'Revue des pièces justificatives et gestion documentaire',
              icon: Layers,
              action: () => onNavigate('admin'),
            },
          ]
        : []),
      ...(canAccessView(ctx, 'intelligence')
        ? [
            {
              id: 'nav-intelligence',
              group: 'Navigation' as const,
              title: 'Intelligence & pilotage',
              subtitle: 'Indicateurs, obsolescence et gouvernance',
              icon: LineChart,
              action: () => onNavigate('intelligence'),
            },
          ]
        : []),
      ...(canAccessView(ctx, 'superadmin')
        ? [
            {
              id: 'nav-superadmin',
              group: 'Navigation' as const,
              title: 'Superadmin & supervision centrale',
              subtitle: 'Ministères, comptes, permissions, sécurité et journaux d’audit',
              icon: Database,
              action: () => onNavigate('superadmin'),
            },
          ]
        : []),
    ];

    const procItems: PaletteItem[] = procedures.map((p) => ({
      id: `proc-${p.id}`,
      group: 'Démarches',
      title: p.title,
      subtitle: `${p.code} · ${p.ministryName}`,
      icon: FileText,
      action: () => onOpenProcedure(p.id),
    }));

    const catItems: PaletteItem[] = categories.map((c) => ({
      id: `cat-${c.id}`,
      group: 'Domaines',
      title: c.label,
      subtitle: c.description,
      icon: BookOpen,
      action: () => onSelectCategory(c.id),
    }));

    return [...navItems, ...procItems, ...catItems];
  }, [categories, procedures, onNavigate, onOpenProcedure, onSelectCategory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    return allItems
      .filter((item) =>
        `${item.title} ${item.subtitle} ${item.group}`.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const executeItem = (item: PaletteItem) => {
    item.action();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIndex]) {
        executeItem(filtered[activeIndex]);
      } else if (query.trim()) {
        onAskAssistant(query.trim());
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#062819]/60 backdrop-blur-[2px] pt-[12vh] px-4 animate-gov-in no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche et navigation rapide"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#DCE4DF] w-full max-w-2xl rounded-sm shadow-[0_24px_64px_-20px_rgba(6,40,25,0.45)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />

        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#DCE4DF]">
          <Search className="w-4 h-4 text-[#E05A00] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Aller vers un module, une démarche ou poser une question…"
            className="flex-1 text-sm text-[#0F1D16] placeholder:text-[#5C6F65] bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche rapide"
            className="p-1 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto divide-y divide-[#EEF3F0]">
          {filtered.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-[#5C6F65]">
                Aucun résultat exact pour « {query} ».
              </p>
              <button
                type="button"
                onClick={() => {
                  onAskAssistant(query.trim());
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#E05A00] text-white text-xs font-semibold rounded-sm hover:bg-[#C24A00] cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Poser la question à l&apos;Assistant IA
              </button>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#F7FAF8]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#E05A00]' : 'text-[#0E8A4E]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0B3D26] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#5C6F65] truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-[#5C6F65] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#DCE4DF] bg-[#F7FAF8] flex items-center justify-between text-[11px] text-[#5C6F65]">
          <span>↑↓ naviguer · Entrée ouvrir · Échap fermer</span>
          <span className="font-mono text-[#0B3D26]">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
