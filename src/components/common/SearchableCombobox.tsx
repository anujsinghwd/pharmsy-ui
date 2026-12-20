import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';

export interface SearchableOption {
  id: string;
  title: string;
  subtitle?: string;
  code?: string;
  badge?: string;
  badgeTone?: 'teal' | 'amber' | 'slate';
  keywords?: string;
}

interface SearchableComboboxProps {
  options: SearchableOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyText?: string;
  minMenuWidth?: number;
  maxVisibleRows?: number;
  size?: 'sm' | 'md';
  hasError?: boolean;
  onCreateNew?: (query: string) => void;
  createNewLabel?: string;
  onSearchChange?: (query: string) => void;
  isLoading?: boolean;
  limitHint?: string;
  selectedOption?: SearchableOption | null;
}

interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

const BADGE_CLASSES: Record<NonNullable<SearchableOption['badgeTone']>, string> = {
  teal: 'border border-teal-200 bg-teal-50 text-teal-800',
  amber: 'border border-amber-200 bg-amber-50 text-amber-800',
  slate: 'border border-slate-200 bg-slate-100 text-slate-700',
};

export function SearchableCombobox({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText = 'No matching records found.',
  minMenuWidth = 300,
  maxVisibleRows = 5,
  size = 'md',
  hasError = false,
  onCreateNew,
  createNewLabel = 'Add new',
  onSearchChange,
  isLoading = false,
  limitHint,
  selectedOption = null,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rect, setRect] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.id === value) ?? (selectedOption?.id === value ? selectedOption : null),
    [options, value, selectedOption],
  );

  const isServerSearch = typeof onSearchChange === 'function';

  const filtered = useMemo(() => {
    if (isServerSearch) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const haystack = [o.title, o.subtitle, o.code, o.keywords]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query, isServerSearch]);

  function updateQuery(next: string) {
    setQuery(next);
    onSearchChange?.(next);
  }

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      if (!triggerRef.current) return;
      const r = triggerRef.current.getBoundingClientRect();
      setRect({
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        width: r.width,
      });
    }

    updatePosition();

    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }

    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  const listMaxHeightPx = Math.max(160, maxVisibleRows * 46);
  const estimatedMenuHeight = listMaxHeightPx + 58;
  const openUpwards = rect
    ? window.innerHeight - rect.bottom < Math.min(estimatedMenuHeight, 260) &&
      rect.top > window.innerHeight - rect.bottom
    : false;
  const menuWidth = rect
    ? Math.min(Math.max(rect.width, minMenuWidth), window.innerWidth - 16)
    : minMenuWidth;
  const menuLeft = rect
    ? Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8))
    : 8;

  const triggerSizeClass =
    size === 'sm' ? 'h-8 px-2.5 text-xs mt-1' : 'h-[38px] px-3 text-sm mt-1';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          updateQuery('');
          setOpen((v) => !v);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition-colors focus:outline-none focus:ring-2 ${triggerSizeClass} ${
          hasError
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
            : open
              ? 'border-teal-600 ring-2 ring-teal-600/20'
              : 'border-slate-300 hover:border-slate-400 focus:border-teal-600 focus:ring-teal-600/20'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selected ? (
            <>
              <span className="truncate font-medium text-slate-900">
                {selected.title}
              </span>
              {selected.code && (
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {selected.code}
                </span>
              )}
            </>
          ) : (
            <span className="truncate text-slate-400">{placeholder}</span>
          )}
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {selected?.badge && (
            <span
              className={`hidden sm:inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                BADGE_CLASSES[selected.badgeTone ?? 'slate']
              }`}
            >
              {selected.badge}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
              open ? 'rotate-180 text-teal-700' : ''
            }`}
          />
        </span>
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: menuLeft,
              top: openUpwards ? undefined : rect.bottom + 4,
              bottom: openUpwards ? window.innerHeight - rect.top + 4 : undefined,
              width: menuWidth,
            }}
            className="z-[60] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="border-b border-slate-100 bg-slate-50/80 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => updateQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      filtered.length === 0 &&
                      query.trim() &&
                      onCreateNew
                    ) {
                      e.preventDefault();
                      const trimmed = query.trim();
                      setOpen(false);
                      onCreateNew(trimmed);
                    }
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => updateQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center justify-between px-0.5 text-[10px] font-medium text-slate-500">
                <span>
                  {isServerSearch
                    ? isLoading
                      ? 'Searching...'
                      : `Showing ${filtered.length} ${filtered.length === 1 ? 'result' : 'results'}`
                    : `Showing ${filtered.length} of ${options.length}`}
                </span>
                <span>{limitHint ?? 'Scroll to view more'}</span>
              </div>
            </div>

            <div
              style={{ maxHeight: `${listMaxHeightPx}px` }}
              className="overflow-y-auto divide-y divide-slate-100 p-1"
            >
              {isLoading && filtered.length === 0 ? (
                <div className="px-2 py-5 text-center text-xs text-slate-500">
                  Searching...
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-2 py-5 text-center space-y-2">
                  <div className="text-xs text-slate-500">{emptyText}</div>
                  {onCreateNew && (
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = query.trim();
                        setOpen(false);
                        onCreateNew(trimmed);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span className="truncate max-w-[230px]">
                        {query.trim()
                          ? `${createNewLabel} "${query.trim()}"`
                          : createNewLabel}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.id === value;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChange(opt.id);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-teal-50 text-teal-950'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-900">
                            {opt.title}
                          </span>
                          {opt.code && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                              {opt.code}
                            </span>
                          )}
                        </div>
                        {opt.subtitle && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {opt.subtitle}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {opt.badge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              BADGE_CLASSES[opt.badgeTone ?? 'slate']
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {onCreateNew && filtered.length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50/80 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = query.trim();
                    setOpen(false);
                    onCreateNew(trimmed);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-50 hover:text-teal-800"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {query.trim()
                      ? `${createNewLabel} "${query.trim()}"`
                      : createNewLabel}
                  </span>
                </button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
