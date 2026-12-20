import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Minus, Plus, Search, UserPlus } from 'lucide-react';
import { formatINR, formatShortDate } from '../../lib/format';
import type { MedicineBatch, PaymentMode, PosCustomer } from '../../types/pharmacy';

interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

function useFloatingDropdown(isOpen: boolean, onClose: () => void) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [rect, setRect] = useState<AnchorRect | null>(null);

  useEffect(() => {
    if (!isOpen) return;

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
      onClose();
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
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
  }, [isOpen, onClose]);

  return { triggerRef, menuRef, rect };
}

interface BatchDropdownProps {
  batches: MedicineBatch[];
  selectedBatch: MedicineBatch;
  baseUnit: string;
  sellingUnit: string;
  onSelect: (batch: MedicineBatch) => void;
}

export function BatchDropdown({
  batches,
  selectedBatch,
  baseUnit,
  sellingUnit,
  onSelect,
}: BatchDropdownProps) {
  const [open, setOpen] = useState(false);
  const { triggerRef, menuRef, rect } = useFloatingDropdown(open, () => setOpen(false));

  const openUpwards = rect ? window.innerHeight - rect.bottom < 220 : false;
  const menuTop = rect
    ? openUpwards
      ? Math.max(8, rect.top - 4)
      : rect.bottom + 4
    : 0;
  const dropdownWidth = rect ? Math.min(324, window.innerWidth - 16) : 324;
  const dropdownLeft = rect
    ? Math.max(8, Math.min(rect.left, window.innerWidth - dropdownWidth - 8))
    : 8;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-700 transition-colors hover:border-slate-300 hover:bg-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
      >
        <span className="font-mono font-semibold text-slate-800 truncate">
          {selectedBatch.batchNumber}
        </span>
        <span className="text-slate-300">·</span>
        <span className="whitespace-nowrap text-slate-500">
          Exp {formatShortDate(selectedBatch.expiryDate)}
        </span>
        <span className="text-slate-300">·</span>
        <span className="whitespace-nowrap font-medium text-teal-700">
          {selectedBatch.availableQtyBaseUnits} {baseUnit}s
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: dropdownLeft,
              top: openUpwards ? undefined : menuTop,
              bottom: openUpwards ? window.innerHeight - rect.top + 4 : undefined,
              width: dropdownWidth,
            }}
            className="z-[60] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Select Eligible Batch (FEFO Ordered)
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 p-1">
              {batches.map((b, idx) => {
                const isSelected = b.id === selectedBatch.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onSelect(b);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-teal-50 text-teal-900'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {b.batchNumber}
                        </span>
                        {idx === 0 && (
                          <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold text-teal-800">
                            FEFO
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Exp {formatShortDate(b.expiryDate)} · Stock:{' '}
                        <strong className="text-slate-700">
                          {b.availableQtyBaseUnits} {baseUnit}s
                        </strong>{' '}
                        · {formatINR(Number(b.sellingPrice))}/{sellingUnit}
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />}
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

interface UnitPillToggleProps {
  sellingUnit: string;
  baseUnit: string;
  conversionFactor: number;
  isBaseUnit: boolean;
  onChange: (isBaseUnit: boolean) => void;
}

export function UnitPillToggle({
  sellingUnit,
  baseUnit,
  conversionFactor,
  isBaseUnit,
  onChange,
}: UnitPillToggleProps) {
  if (conversionFactor <= 1) {
    return (
      <span className="inline-flex h-7 w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700">
        {sellingUnit}
      </span>
    );
  }

  return (
    <div className="grid h-7 w-full grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
      <button
        type="button"
        onClick={() => onChange(false)}
        title={sellingUnit}
        className={`truncate rounded px-1 transition-colors ${
          !isBaseUnit
            ? 'bg-white text-teal-800 shadow-xs'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        {sellingUnit}
      </button>
      <button
        type="button"
        onClick={() => onChange(true)}
        title={`${baseUnit} (Loose)`}
        className={`truncate rounded px-1 transition-colors ${
          isBaseUnit
            ? 'bg-white text-teal-800 shadow-xs'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        {baseUnit}
      </button>
    </div>
  );
}

interface QtyStepperProps {
  value: number;
  onChange: (nextQty: number) => void;
}

export function QtyStepper({ value, onChange }: QtyStepperProps) {
  return (
    <div className="inline-flex h-7 w-full items-center rounded-md border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        aria-label="Decrease quantity"
        className="flex h-full w-6 shrink-0 items-center justify-center text-slate-500 hover:bg-slate-100 disabled:opacity-35"
      >
        <Minus className="h-3 w-3" />
      </button>
      <input
        type="number"
        min={1}
        value={value}
        onChange={(e) => {
          const next = Math.trunc(Number(e.target.value));
          onChange(Number.isFinite(next) && next >= 1 ? next : 1);
        }}
        className="h-full w-full min-w-0 border-x border-slate-200 px-1 text-center text-xs font-medium tabular-nums text-slate-900 focus:bg-teal-50/40 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        aria-label="Increase quantity"
        className="flex h-full w-6 shrink-0 items-center justify-center text-slate-500 hover:bg-slate-100"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

interface CatalogQtyStepperProps {
  value: number;
  medicineName: string;
  disableIncrement?: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
  onSetQty: (nextQty: number) => void;
}

export function CatalogQtyStepper({
  value,
  medicineName,
  disableIncrement = false,
  onDecrement,
  onIncrement,
  onSetQty,
}: CatalogQtyStepperProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));

  function commitDraft() {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      setDraft(String(value));
      return;
    }
    const parsed = Math.trunc(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setDraft(String(value));
      return;
    }
    if (parsed !== value) {
      onSetQty(parsed);
    }
  }

  return (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-teal-300 bg-white shadow-2xs overflow-hidden">
      <button
        type="button"
        onClick={onDecrement}
        aria-label={`Decrease ${medicineName} quantity`}
        className="flex h-7 w-7 items-center justify-center text-teal-800 hover:bg-teal-50 active:bg-teal-100"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={`${medicineName} quantity`}
        value={focused ? draft : String(value)}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(value));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const nextRaw = e.target.value;
          setDraft(nextRaw);
          if (nextRaw.trim() === '') return;
          const parsed = Math.trunc(Number(nextRaw));
          if (Number.isFinite(parsed) && parsed >= 1) {
            onSetQty(parsed);
          }
        }}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(String(value));
            setFocused(false);
            e.currentTarget.blur();
          }
        }}
        className="h-7 w-10 min-w-[34px] border-x border-teal-200/80 bg-white px-1 text-center text-xs font-bold tabular-nums text-teal-900 focus:bg-teal-50/50 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        disabled={disableIncrement}
        onClick={onIncrement}
        aria-label={`Increase ${medicineName} quantity`}
        className="flex h-7 w-7 items-center justify-center text-teal-800 hover:bg-teal-50 active:bg-teal-100 disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function parseCustomerSearchSeed(raw: string): { name?: string; phone?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const digits = trimmed.replace(/\D/g, '');
  if (/^[\d+\s()-]+$/.test(trimmed) && digits.length >= 3) {
    return { phone: trimmed };
  }
  return { name: trimmed };
}

interface CustomerComboboxProps {
  customers: PosCustomer[];
  selectedCustomer?: PosCustomer;
  onSelect: (customer: PosCustomer) => void;
  onCreateNew?: (seed?: { name?: string; phone?: string }) => void;
  onSearchChange?: (query: string) => void;
  isLoading?: boolean;
}

export function CustomerCombobox({
  customers,
  selectedCustomer,
  onSelect,
  onCreateNew,
  onSearchChange,
  isLoading = false,
}: CustomerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const { triggerRef, menuRef, rect } = useFloatingDropdown(open, () => setOpen(false));

  const filtered = useMemo(() => {
    // When parent performs server-side search, render the returned top results directly
    if (onSearchChange) return customers;
    const q = filter.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q),
    );
  }, [customers, filter, onSearchChange]);

  function updateFilter(next: string) {
    setFilter(next);
    onSearchChange?.(next);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          updateFilter('');
          setOpen((v) => !v);
        }}
        className="mt-1 flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-left text-xs transition-colors hover:border-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
      >
        <span className="truncate font-medium text-slate-900">
          {selectedCustomer ? selectedCustomer.name : 'Select customer'}
          {selectedCustomer?.phone ? (
            <span className="ml-1 font-normal text-slate-400">
              ({selectedCustomer.phone})
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {selectedCustomer && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                selectedCustomer.isCreditAllowed
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {selectedCustomer.isCreditAllowed
                ? `Due ${formatINR(Number(selectedCustomer.currentBalance))}`
                : 'Cash'}
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </span>
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: Math.max(
                8,
                Math.min(
                  rect.left,
                  window.innerWidth - Math.min(Math.max(rect.width, 280), window.innerWidth - 16) - 8,
                ),
              ),
              top: window.innerHeight - rect.bottom < 220 ? undefined : rect.bottom + 4,
              bottom:
                window.innerHeight - rect.bottom < 220
                  ? window.innerHeight - rect.top + 4
                  : undefined,
              width: Math.min(Math.max(rect.width, 280), window.innerWidth - 16),
            }}
            className="z-[60] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={filter}
                  onChange={(e) => updateFilter(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      filtered.length === 0 &&
                      filter.trim() &&
                      onCreateNew
                    ) {
                      e.preventDefault();
                      const seed = parseCustomerSearchSeed(filter);
                      setOpen(false);
                      onCreateNew(seed);
                    }
                  }}
                  placeholder="Search customer by name or phone..."
                  className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 p-1">
              {isLoading && filtered.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400">
                  Searching customers...
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-2 py-4 text-center space-y-2">
                  <div className="text-xs text-slate-500">
                    {filter.trim()
                      ? `No customers match "${filter.trim()}"`
                      : 'No customers found'}
                  </div>
                  {onCreateNew && (
                    <button
                      type="button"
                      onClick={() => {
                        const seed = parseCustomerSearchSeed(filter);
                        setOpen(false);
                        onCreateNew(seed);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span className="truncate max-w-[210px]">
                        {filter.trim()
                          ? `Add "${filter.trim()}" as new customer`
                          : 'Add new customer'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                filtered.map((c) => {
                  const isSelected = c.id === selectedCustomer?.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelect(c);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.phone ?? 'No mobile'} ·{' '}
                          {c.isCreditAllowed
                            ? `Credit Due ${formatINR(Number(c.currentBalance))}`
                            : 'Cash Customer'}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                      )}
                    </button>
                  );
                })
              )}
              {onSearchChange && filtered.length >= 10 && (
                <div className="px-2 py-1.5 text-center text-[10px] text-slate-400">
                  Showing top 10 — type name or phone to narrow
                </div>
              )}
            </div>
            {onCreateNew && filtered.length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50/80 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const seed = parseCustomerSearchSeed(filter);
                    setOpen(false);
                    onCreateNew(seed);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-50 hover:text-teal-800"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {filter.trim()
                      ? `Add "${filter.trim()}" as new customer`
                      : 'Add new customer'}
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

const PAYMENT_MODE_OPTIONS: Array<{ value: PaymentMode; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK', label: 'Bank' },
  { value: 'CREDIT_NOTE', label: 'Credit' },
];

export function PaymentModeSelector({
  value,
  onChange,
}: {
  value: PaymentMode;
  onChange: (mode: PaymentMode) => void;
}) {
  return (
    <div className="mt-1 grid grid-cols-3 sm:grid-cols-5 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
      {PAYMENT_MODE_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-md py-1 text-[11px] font-semibold transition-colors ${
              active
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
