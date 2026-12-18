import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface CompactSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'teal' | 'slate';
}

interface CompactSelectProps<T extends string = string> {
  options: Array<CompactSelectOption<T>>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  minMenuWidth?: number;
  size?: 'sm' | 'md';
  className?: string;
}

interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

const DOT_TONES: Record<NonNullable<CompactSelectOption['tone']>, string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  teal: 'bg-teal-600',
  slate: 'bg-slate-400',
};

export function CompactSelect<T extends string = string>({
  options,
  value,
  onChange,
  disabled = false,
  minMenuWidth = 210,
  size = 'sm',
  className = '',
}: CompactSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? options[0],
    [options, value],
  );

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
      if (e.key === 'Escape') setOpen(false);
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

  const menuWidth = rect
    ? Math.min(Math.max(rect.width, minMenuWidth), window.innerWidth - 16)
    : minMenuWidth;
  const menuLeft = rect
    ? Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8))
    : 8;
  const openUpwards = rect
    ? window.innerHeight - rect.bottom < 200 && rect.top > window.innerHeight - rect.bottom
    : false;

  const sizeClasses =
    size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-[38px] px-3 text-sm';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`inline-flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${sizeClasses} ${
          open
            ? 'border-teal-600 ring-2 ring-teal-600/20'
            : 'border-slate-300 hover:border-slate-400 focus:border-teal-600 focus:ring-teal-600/20'
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selected?.tone && (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${DOT_TONES[selected.tone]}`}
            />
          )}
          <span className="truncate font-medium text-slate-800">
            {selected?.label ?? 'Select...'}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180 text-teal-700' : ''
          }`}
        />
      </button>

      {open &&
        rect &&
        !disabled &&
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
            className="z-[60] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
          >
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-teal-50 text-teal-950'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      {opt.tone && (
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${DOT_TONES[opt.tone]}`}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {opt.label}
                        </div>
                        {opt.description && (
                          <div className="text-[11px] text-slate-500 truncate">
                            {opt.description}
                          </div>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
