import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import {
  REACTION_CATEGORIES,
  REACTION_EMOJI_CATALOG,
  REACTION_EMOJIS,
  type ReactionCategoryId,
} from '../data/catalog';

interface ReactionPickerProps {
  open: boolean;
  align?: 'left' | 'right';
  selectedEmojis?: string[];
  triggerId?: string;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export const ReactionPicker: React.FC<ReactionPickerProps> = ({
  open,
  align = 'left',
  selectedEmojis = [],
  triggerId,
  onSelect,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ReactionCategoryId>('all');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Reset state whenever popover closes
  useEffect(() => {
    if (!open) {
      setExpanded(false);
      setSearch('');
      setCategory('all');
    }
  }, [open]);

  // Autofocus search when expanded drawer opens
  useEffect(() => {
    if (open && expanded) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open, expanded]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (triggerId && target?.closest?.(`[data-reaction-trigger="${triggerId}"]`)) {
        return;
      }
      if (rootRef.current && !rootRef.current.contains(target)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return REACTION_EMOJI_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.emoji.includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [search, category]);

  if (!open) return null;

  const selectedSet = new Set(selectedEmojis);

  const pickEmoji = (emoji: string) => {
    onSelect(emoji);
    onClose();
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Message reaction picker"
      className={`absolute bottom-full mb-2 z-40 max-w-[calc(100vw-2rem)] ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      {!expanded ? (
        <div className="flex items-center gap-1 px-1.5 py-1.5 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-700 shadow-2xl">
          {REACTION_EMOJIS.map((em) => {
            const isSelected = selectedSet.has(em);
            return (
              <button
                key={em}
                type="button"
                onClick={() => pickEmoji(em)}
                aria-pressed={isSelected}
                title={`React with ${em}`}
                className={`w-8 h-8 rounded-xl text-base flex items-center justify-center transition-transform active:scale-90 hover:scale-110 ${
                  isSelected
                    ? 'bg-red-50 dark:bg-red-950/50 ring-1 ring-red-500'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {em}
              </button>
            );
          })}
          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="More emojis"
            aria-label="Browse all reaction emojis"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="w-[296px] sm:w-[320px] rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
          {/* Quick reactions header strip */}
          <div className="px-2.5 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 overflow-x-auto aurix-scroll">
              {REACTION_EMOJIS.slice(0, 6).map((em) => {
                const isSelected = selectedSet.has(em);
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => pickEmoji(em)}
                    aria-pressed={isSelected}
                    title={`React with ${em}`}
                    className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center shrink-0 transition-transform hover:scale-110 ${
                      isSelected
                        ? 'bg-red-50 dark:bg-red-950/50 ring-1 ring-red-500'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reaction picker"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Search bar */}
          <div className="px-2.5 pt-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search emojis (e.g. fire, heart, world)..."
                aria-label="Search reaction emojis"
                className="w-full h-8 pl-8 pr-7 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs focus:bg-white dark:focus:bg-[#0B111C] focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear emoji search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Category filter tabs */}
          <div className="px-2.5 pt-2 flex items-center gap-1 overflow-x-auto aurix-scroll">
            {REACTION_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Emoji Grid */}
          <div className="p-2.5 max-h-52 overflow-y-auto aurix-scroll">
            {filteredCatalog.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No emojis matched &ldquo;{search.trim()}&rdquo;
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {filteredCatalog.map((item) => {
                  const isSelected = selectedSet.has(item.emoji);
                  return (
                    <button
                      key={item.emoji}
                      type="button"
                      onClick={() => pickEmoji(item.emoji)}
                      title={item.label}
                      aria-label={item.label}
                      aria-pressed={isSelected}
                      className={`h-9 rounded-xl text-lg flex items-center justify-center transition-transform active:scale-90 hover:scale-110 ${
                        isSelected
                          ? 'bg-red-50 dark:bg-red-950/50 ring-1 ring-red-500'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.emoji}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
