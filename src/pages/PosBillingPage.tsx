import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatINR, formatShortDate } from '../lib/format';
import { SaleInvoiceDrawer } from '../components/sales/SaleInvoiceDrawer';
import { SalesReturnModal } from '../components/sales/SalesReturnModal';
import { CancelSaleModal } from '../components/sales/CancelSaleModal';
import { EditSaleModal } from '../components/sales/EditSaleModal';
import {
  VariantPickerModal,
  type BatchUnitQuantities,
} from '../components/sales/VariantPickerModal';
import {
  CustomerFormModal,
  type CustomerInitialValues,
} from '../components/customers/CustomerFormModal';
import {
  BatchDropdown,
  CatalogQtyStepper,
  CustomerCombobox,
  PaymentModeSelector,
  QtyStepper,
  UnitPillToggle,
} from '../components/sales/PosControls';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  Medicine,
  MedicineBatch,
  PaginatedResponse,
  PaymentMode,
  PosCustomer,
  SaleInvoice,
  SalesReturnRecord,
} from '../types/pharmacy';

interface CartLine {
  medicine: Medicine;
  batch: MedicineBatch;
  isBaseUnit: boolean;
  qty: number;
  discountPct: number;
}

type PosTab = 'pos' | 'history' | 'returns';

function getEligibleBatches(medicine: Medicine): MedicineBatch[] {
  const now = Date.now();
  return (medicine.batches ?? [])
    .filter((b) => b.availableQtyBaseUnits > 0 && new Date(b.expiryDate).getTime() > now)
    .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());
}

export function PosBillingPage() {
  const { user } = useAuth();
  const canCancel = user?.role === 'OWNER' || user?.role === 'PHARMACIST';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<PosTab>('pos');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  useEffect(() => {
    if (tab !== 'pos') return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'F2') {
        e.preventDefault();
        setCatalogCollapsed(false);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab]);
  const [catalogCollapsed, setCatalogCollapsed] = useState(false);
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const checkoutSectionRef = useRef<HTMLDivElement | null>(null);
  const [cartSearch, setCartSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerDiscountPct, setCustomerDiscountPct] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [paymentReference, setPaymentReference] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [historyQuery, setHistoryQuery] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [returnsQuery, setReturnsQuery] = useState('');
  const [viewingSaleId, setViewingSaleId] = useState<string | null>(null);
  const [returningSale, setReturningSale] = useState<SaleInvoice | null | undefined>(
    undefined,
  );
  const [editingSale, setEditingSale] = useState<SaleInvoice | null>(null);
  const [cancellingSale, setCancellingSale] = useState<SaleInvoice | null>(null);
  const [customerModalSeed, setCustomerModalSeed] =
    useState<CustomerInitialValues | null>(null);
  const [selectedCustomerSnapshot, setSelectedCustomerSnapshot] =
    useState<PosCustomer | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
  const [variantMedicine, setVariantMedicine] = useState<Medicine | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedCustomerSearch(customerSearch.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [customerSearch]);

  const trimmedQuery = query.trim();
  const hasSearchQuery = trimmedQuery.length > 0;

  const { data: medicines = [], isLoading: loadingMeds } = useQuery({
    queryKey: ['medicines', trimmedQuery, false],
    queryFn: () =>
      apiFetch<Medicine[]>(`/medicines?q=${encodeURIComponent(trimmedQuery)}`),
    enabled: tab === 'pos' && hasSearchQuery,
  });

  const { data: customers = [], isFetching: loadingCustomers } = useQuery({
    queryKey: ['pos-customers', debouncedCustomerSearch],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '10' });
      if (debouncedCustomerSearch) params.set('q', debouncedCustomerSearch);
      return apiFetch<PosCustomer[]>(`/customers/pos-search?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'pos',
  });

  const salesPage = useServerPagination(`${tab}|${historyQuery}|${historyStatus}`);
  const returnsPage = useServerPagination(`${tab}|${returnsQuery}`);

  const { data: previousSalesRes, isLoading: loadingSales } = useQuery({
    queryKey: ['sales', historyQuery, historyStatus, salesPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(salesPage.page),
        pageSize: String(salesPage.pageSize),
      });
      if (historyQuery.trim()) params.set('q', historyQuery.trim());
      if (historyStatus) params.set('status', historyStatus);
      return apiFetch<PaginatedResponse<SaleInvoice>>(`/sales?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'history',
  });

  const { data: salesReturnsRes, isLoading: loadingReturns } = useQuery({
    queryKey: ['sales-returns', returnsQuery, returnsPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(returnsPage.page),
        pageSize: String(returnsPage.pageSize),
      });
      if (returnsQuery.trim()) params.set('q', returnsQuery.trim());
      return apiFetch<PaginatedResponse<SalesReturnRecord>>(
        `/sales/returns?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'returns',
  });

  const previousSales = previousSalesRes?.items ?? [];
  const salesReturns = salesReturnsRes?.items ?? [];

  const selectedCustomer = useMemo(() => {
    if (customerId) {
      return (
        customers.find((c) => c.id === customerId) ??
        (selectedCustomerSnapshot?.id === customerId
          ? selectedCustomerSnapshot
          : undefined)
      );
    }
    return customers.find((c) => c.isDefaultCash);
  }, [customers, customerId, selectedCustomerSnapshot]);

  function handleCustomerChange(cust: PosCustomer) {
    setCustomerId(cust.id);
    setSelectedCustomerSnapshot(cust);
    setCustomerDiscountPct(Number(cust.defaultDiscountPct ?? 0));
  }

  function saveMedicineBatchVariants(medicine: Medicine, payload: BatchUnitQuantities) {
    const eligible = getEligibleBatches(medicine);
    const batch = eligible.find((b) => b.id === payload.batchId);
    if (!batch) return;

    setErrorMsg(null);
    setNotice(null);
    setCart((prev) => {
      const existingPack = prev.find(
        (line) =>
          line.medicine.id === medicine.id &&
          line.batch.id === batch.id &&
          !line.isBaseUnit,
      );
      const existingLoose = prev.find(
        (line) =>
          line.medicine.id === medicine.id &&
          line.batch.id === batch.id &&
          line.isBaseUnit,
      );

      // Remove existing pack/loose lines for this exact medicine + batch, then re-insert active ones
      const remaining = prev.filter(
        (line) => !(line.medicine.id === medicine.id && line.batch.id === batch.id),
      );
      const nextLines: CartLine[] = [];
      if (payload.packQty > 0) {
        nextLines.push({
          medicine,
          batch,
          isBaseUnit: false,
          qty: payload.packQty,
          discountPct: existingPack?.discountPct ?? 0,
        });
      }
      if (payload.looseQty > 0) {
        nextLines.push({
          medicine,
          batch,
          isBaseUnit: true,
          qty: payload.looseQty,
          discountPct: existingLoose?.discountPct ?? 0,
        });
      }
      return [...remaining, ...nextLines];
    });
  }

  function addMedicineVariant(
    medicine: Medicine,
    batch: MedicineBatch,
    isBaseUnit: boolean,
    qty = 1,
  ) {
    setErrorMsg(null);
    setNotice(null);
    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (line) =>
          line.medicine.id === medicine.id &&
          line.batch.id === batch.id &&
          line.isBaseUnit === isBaseUnit,
      );
      if (existingIdx >= 0) {
        return prev.map((line, idx) =>
          idx === existingIdx ? { ...line, qty: line.qty + qty } : line,
        );
      }
      return [...prev, { medicine, batch, isBaseUnit, qty, discountPct: 0 }];
    });
  }

  function handleCatalogAddClick(medicine: Medicine) {
    const eligible = getEligibleBatches(medicine);
    const suggested = eligible[0];
    if (!suggested) {
      setErrorMsg(`No non-expired in-stock batch available for "${medicine.name}".`);
      return;
    }

    // Open variant picker when multiple units (pack vs loose) or multiple batches exist
    if (medicine.conversionFactor > 1 || eligible.length > 1) {
      setErrorMsg(null);
      setVariantMedicine(medicine);
      return;
    }

    addMedicineVariant(medicine, suggested, false, 1);
  }

  function incrementMedicineInCart(medicine: Medicine) {
    setErrorMsg(null);
    setNotice(null);
    setCart((prev) => {
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i]?.medicine.id === medicine.id) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx >= 0) {
        return prev.map((line, i) =>
          i === targetIdx ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      const suggested = getEligibleBatches(medicine)[0];
      if (!suggested) return prev;
      return [
        ...prev,
        { medicine, batch: suggested, isBaseUnit: false, qty: 1, discountPct: 0 },
      ];
    });
  }

  // PRD 5.7: Automatically suggest earliest-expiring eligible (non-expired, in-stock) batch first
  function addMedicineFefo(medicine: Medicine) {
    const eligible = getEligibleBatches(medicine);
    const suggested = eligible[0];
    if (!suggested) {
      setErrorMsg(`No non-expired in-stock batch available for "${medicine.name}".`);
      return;
    }
    addMedicineVariant(medicine, suggested, false, 1);
  }

  function decrementMedicineFefo(medicine: Medicine) {
    setErrorMsg(null);
    setCart((prev) => {
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i]?.medicine.id === medicine.id) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx < 0) return prev;
      const target = prev[targetIdx]!;
      if (target.qty <= 1) {
        return prev.filter((_, i) => i !== targetIdx);
      }
      return prev.map((line, i) =>
        i === targetIdx ? { ...line, qty: line.qty - 1 } : line,
      );
    });
  }

  function setMedicineQtyFefo(medicine: Medicine, nextTotalQty: number) {
    setErrorMsg(null);
    setNotice(null);

    if (nextTotalQty <= 0) {
      setCart((prev) => prev.filter((line) => line.medicine.id !== medicine.id));
      return;
    }

    setCart((prev) => {
      const indices: number[] = [];
      let currentTotal = 0;
      prev.forEach((line, i) => {
        if (line.medicine.id === medicine.id) {
          indices.push(i);
          currentTotal += line.qty;
        }
      });

      if (indices.length === 0) {
        const suggested = getEligibleBatches(medicine)[0];
        if (!suggested) return prev;
        return [
          ...prev,
          {
            medicine,
            batch: suggested,
            isBaseUnit: false,
            qty: nextTotalQty,
            discountPct: 0,
          },
        ];
      }

      if (indices.length === 1) {
        const targetIdx = indices[0]!;
        return prev.map((line, i) =>
          i === targetIdx ? { ...line, qty: nextTotalQty } : line,
        );
      }

      // Multiple lines for the same medicine: adjust the last line, or consolidate if needed
      const delta = nextTotalQty - currentTotal;
      const lastIdx = indices[indices.length - 1]!;
      const updatedLastQty = prev[lastIdx]!.qty + delta;
      if (updatedLastQty >= 1) {
        return prev.map((line, i) =>
          i === lastIdx ? { ...line, qty: updatedLastQty } : line,
        );
      }

      // If decreasing below what other lines hold, keep the first line at nextTotalQty
      const firstIdx = indices[0]!;
      return prev
        .filter((line, i) => line.medicine.id !== medicine.id || i === firstIdx)
        .map((line) =>
          line.medicine.id === medicine.id ? { ...line, qty: nextTotalQty } : line,
        );
    });
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return;

    const exactMatch =
      medicines.find(
        (m) =>
          m.barcode?.toLowerCase() === trimmed ||
          m.code.toLowerCase() === trimmed,
      ) ?? (medicines.length === 1 ? medicines[0] : undefined);

    if (exactMatch) {
      addMedicineFefo(exactMatch);
      setQuery('');
    }
  }

  const filteredCatalog = useMemo(() => {
    if (!inStockOnly) return medicines;
    return medicines.filter((m) => getEligibleBatches(m).length > 0);
  }, [medicines, inStockOnly]);

  const addedMedicines = useMemo(() => {
    const map = new Map<string, Medicine>();
    for (const line of cart) {
      if (!map.has(line.medicine.id)) {
        map.set(line.medicine.id, line.medicine);
      }
    }
    return Array.from(map.values());
  }, [cart]);

  const otherAddedMedicines = useMemo(() => {
    if (!hasSearchQuery) return addedMedicines;
    const searchIds = new Set(filteredCatalog.map((m) => m.id));
    return addedMedicines.filter((m) => !searchIds.has(m.id));
  }, [hasSearchQuery, filteredCatalog, addedMedicines]);

  const showCatalogToggle = hasSearchQuery || addedMedicines.length > 0;

  function renderCatalogCard(med: Medicine) {
    const eligible = getEligibleBatches(med);
    const fefoBatch = eligible[0];
    const hasVariants = med.conversionFactor > 1 || eligible.length > 1;
    const breakdown = cartBreakdownByMedicine.get(med.id);
    const inCartQty = breakdown?.totalQty ?? 0;
    const breakdownParts: string[] = [];
    if (breakdown?.packQty) {
      breakdownParts.push(
        `${breakdown.packQty} ${med.sellingUnit}${breakdown.packQty === 1 ? '' : 's'}`,
      );
    }
    if (breakdown?.looseQty) {
      breakdownParts.push(
        `${breakdown.looseQty} ${med.baseUnit}${breakdown.looseQty === 1 ? '' : 's'}`,
      );
    }
    const breakdownLabel = breakdownParts.join(' + ');
    const isLowStock =
      fefoBatch && fefoBatch.availableQtyBaseUnits <= med.minStockLevel;
    const nearExpiryDaysLimit = 90 * 24 * 60 * 60 * 1000;
    const isNearExpiry =
      fefoBatch &&
      new Date(fefoBatch.expiryDate).getTime() - Date.now() <= nearExpiryDaysLimit;

    return (
      <div
        key={med.id}
        className={`flex flex-col justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
          inCartQty > 0
            ? 'border-teal-300 bg-teal-50/30'
            : fefoBatch
              ? 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50/50'
              : 'border-slate-200 bg-slate-50/60 opacity-65'
        }`}
      >
        {/* Top row: Name + Stock Pill */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900">
              {med.name}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {med.genericSalt ?? med.code}
            </div>
          </div>

          {fefoBatch ? (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                isLowStock
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
              }`}
            >
              {fefoBatch.availableQtyBaseUnits} {med.baseUnit}
              {fefoBatch.availableQtyBaseUnits === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
              Out of stock
            </span>
          )}
        </div>

        {/* Bottom row: Price + Expiry + Add or Stepper */}
        <div className="flex items-end justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            {fefoBatch ? (
              <>
                <div className="text-xs font-bold tabular-nums text-slate-900">
                  {formatINR(Number(fefoBatch.sellingPrice))}
                  <span className="font-normal text-[10px] text-slate-500">
                    {' '}
                    / {med.sellingUnit}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      isNearExpiry
                        ? 'bg-amber-100 text-amber-900 font-semibold'
                        : 'text-slate-500'
                    }`}
                  >
                    {isNearExpiry ? 'Near Exp: ' : 'Exp: '}
                    {formatShortDate(fefoBatch.expiryDate)}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-[11px] text-rose-600">No sellable batch</span>
            )}
          </div>

          {inCartQty > 0 ? (
            breakdown && breakdown.lineCount > 1 ? (
              <button
                type="button"
                onClick={() => handleCatalogAddClick(med)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-600 bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-900 shadow-2xs transition hover:bg-teal-100"
              >
                <span className="truncate max-w-[140px]">
                  {breakdownLabel || `${inCartQty} in cart`}
                </span>
                <Pencil className="h-3 w-3 shrink-0 text-teal-700" />
              </button>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                {hasVariants && (
                  <button
                    type="button"
                    onClick={() => handleCatalogAddClick(med)}
                    title={`Choose ${med.sellingUnit} & ${med.baseUnit} quantities`}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 text-[10px] font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <span>Mix</span>
                  </button>
                )}
                <CatalogQtyStepper
                  value={inCartQty}
                  medicineName={med.name}
                  disableIncrement={!fefoBatch}
                  onDecrement={() => decrementMedicineFefo(med)}
                  onIncrement={() => incrementMedicineInCart(med)}
                  onSetQty={(nextQty) => setMedicineQtyFefo(med, nextQty)}
                />
              </div>
            )
          ) : (
            <button
              type="button"
              disabled={!fefoBatch}
              onClick={() => handleCatalogAddClick(med)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.98] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const cartBreakdownByMedicine = useMemo(() => {
    const map = new Map<
      string,
      {
        lineCount: number;
        totalQty: number;
        packQty: number;
        looseQty: number;
        byBatch: Record<string, { packQty: number; looseQty: number }>;
      }
    >();
    for (const line of cart) {
      let entry = map.get(line.medicine.id);
      if (!entry) {
        entry = { lineCount: 0, totalQty: 0, packQty: 0, looseQty: 0, byBatch: {} };
        map.set(line.medicine.id, entry);
      }
      entry.lineCount += 1;
      entry.totalQty += line.qty;
      let batchEntry = entry.byBatch[line.batch.id];
      if (!batchEntry) {
        batchEntry = { packQty: 0, looseQty: 0 };
        entry.byBatch[line.batch.id] = batchEntry;
      }
      if (line.isBaseUnit) {
        entry.looseQty += line.qty;
        batchEntry.looseQty += line.qty;
      } else {
        entry.packQty += line.qty;
        batchEntry.packQty += line.qty;
      }
    }
    return map;
  }, [cart]);

  const indexedCart = useMemo(() => {
    const q = cartSearch.trim().toLowerCase();
    return cart
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => {
        if (!q) return true;
        return (
          line.medicine.name.toLowerCase().includes(q) ||
          line.medicine.code.toLowerCase().includes(q) ||
          line.batch.batchNumber.toLowerCase().includes(q)
        );
      });
  }, [cart, cartSearch]);

  const totalBaseUnitsInCart = useMemo(
    () =>
      cart.reduce(
        (sum, line) =>
          sum +
          (line.isBaseUnit ? line.qty : line.qty * line.medicine.conversionFactor),
        0,
      ),
    [cart],
  );

  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscount = 0;
    let gst = 0;

    for (const line of cart) {
      const baseUnits = line.isBaseUnit
        ? line.qty
        : line.qty * line.medicine.conversionFactor;
      const baseUnitPrice =
        Number(line.batch.sellingPrice) / Math.max(1, line.medicine.conversionFactor);
      const gross = baseUnits * baseUnitPrice;
      const disc = (gross * line.discountPct) / 100;
      const afterDisc = gross - disc;
      const lineGst = (afterDisc * Number(line.medicine.gstRate)) / 100;

      subtotal += gross;
      itemDiscount += disc;
      gst += lineGst;
    }

    const afterItem = subtotal - itemDiscount;
    const customerDisc = (afterItem * customerDiscountPct) / 100;
    const grandTotal = Number((afterItem - customerDisc + gst).toFixed(2));

    return { subtotal, itemDiscount, customerDisc, gst, grandTotal };
  }, [cart, customerDiscountPct]);

  const amountReceived =
    paymentMode === 'CREDIT_NOTE' && paidAmountInput === ''
      ? 0
      : paidAmountInput === ''
        ? totals.grandTotal
        : Number(paidAmountInput);
  const isCashMode = paymentMode === 'CASH';
  const balanceDue = Math.max(0, Number((totals.grandTotal - amountReceived).toFixed(2)));
  const changeToReturn = isCashMode
    ? Math.max(0, Number((amountReceived - totals.grandTotal).toFixed(2)))
    : 0;
  const hasNonCashOverpayment =
    !isCashMode && amountReceived > totals.grandTotal;

  const hasStockViolation = useMemo(() => {
    const requestedPerBatch = new Map<string, number>();
    for (const line of cart) {
      const baseUnits = line.isBaseUnit
        ? line.qty
        : line.qty * line.medicine.conversionFactor;
      requestedPerBatch.set(
        line.batch.id,
        (requestedPerBatch.get(line.batch.id) ?? 0) + baseUnits,
      );
      if (baseUnits > line.batch.availableQtyBaseUnits) return true;
    }
    for (const line of cart) {
      if (
        (requestedPerBatch.get(line.batch.id) ?? 0) >
        line.batch.availableQtyBaseUnits
      ) {
        return true;
      }
    }
    return false;
  }, [cart]);

  const createSaleMutation = useMutation({
    mutationFn: async () => {
      const changeReturned = isCashMode
        ? Math.max(0, Number((amountReceived - totals.grandTotal).toFixed(2)))
        : 0;
      // When cash tendered covers or exceeds grand total, let backend apply exact server totalAmount
      const appliedPaidAmount =
        isCashMode && amountReceived >= totals.grandTotal
          ? undefined
          : Number(amountReceived.toFixed(2));

      const invoice = await apiFetch<SaleInvoice>('/sales', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomer?.id,
          customerDiscountPct,
          paymentMode,
          ...(appliedPaidAmount !== undefined
            ? { paidAmount: appliedPaidAmount }
            : {}),
          paymentReference: paymentReference.trim() || undefined,
          items: cart.map((line) => ({
            medicineId: line.medicine.id,
            batchId: line.batch.id,
            soldUnitName: line.isBaseUnit
              ? line.medicine.baseUnit
              : line.medicine.sellingUnit,
            soldQty: line.qty,
            isBaseUnit: line.isBaseUnit,
            discountPct: line.discountPct,
          })),
        }),
      });
      return { invoice, changeReturned };
    },
    onSuccess: async ({ invoice, changeReturned }) => {
      setCart([]);
      setPaidAmountInput('');
      setPaymentReference('');
      setErrorMsg(null);
      setNotice(
        changeReturned > 0
          ? `Generated invoice ${invoice.invoiceNumber} (${formatINR(Number(invoice.totalAmount))}). Return change: ${formatINR(changeReturned)}.`
          : `Generated invoice ${invoice.invoiceNumber} (${formatINR(Number(invoice.totalAmount))}).`,
      );
      setViewingSaleId(invoice.id);
      if (Number(invoice.balanceDue) > 0) {
        setSelectedCustomerSnapshot((prev) =>
          prev && prev.id === invoice.customerId
            ? {
                ...prev,
                currentBalance: Number(
                  (Number(prev.currentBalance) + Number(invoice.balanceDue)).toFixed(2),
                ),
              }
            : prev,
        );
      }
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['pos-customers'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to create invoice');
    },
  });

  function handlePaymentModeChange(mode: PaymentMode) {
    setPaymentMode(mode);
    setErrorMsg(null);
    if (mode === 'CREDIT_NOTE') {
      setPaidAmountInput('0');
    } else if (paidAmountInput === '0') {
      setPaidAmountInput('');
    }
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Sales &amp; POS Billing</h1>
          <p className="text-xs text-slate-500">
            FEFO batch suggestion, loose-unit conversion, item/customer discounts, GST, and partial/credit billing.
          </p>
        </div>

        <div className="flex w-full sm:w-auto gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'pos'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            New Bill (POS)
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'history'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Previous Sales
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'returns'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Sales Returns
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 gap-3 sm:gap-4 pb-20 lg:pb-0 lg:flex-1 lg:min-h-0 lg:grid-cols-12">
          {/* Mobile-only Customer selector above Find & Add Medicine */}
          <div className="lg:hidden rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Customer
              </label>
              <button
                type="button"
                onClick={() => setCustomerModalSeed({})}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3.5 text-xs font-semibold text-teal-800 shadow-2xs transition hover:bg-teal-100 active:scale-[0.98]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>New Customer</span>
              </button>
            </div>
            <CustomerCombobox
              customers={customers}
              selectedCustomer={selectedCustomer}
              onSelect={handleCustomerChange}
              onSearchChange={setCustomerSearch}
              isLoading={loadingCustomers}
              onCreateNew={(seed) => setCustomerModalSeed(seed ?? {})}
            />
          </div>

          <div className="flex flex-col gap-3 lg:col-span-8 lg:h-full lg:min-h-0">
            {/* Step 1: Find & Add Medicine */}
            <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    1
                  </span>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    Find &amp; Add Medicine
                  </h2>
                </div>

                <div className="flex items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                    <span>In-stock only</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={inStockOnly}
                      onClick={() => setInStockOnly((v) => !v)}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        inStockOnly ? 'bg-teal-700' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          inStockOnly ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </label>

                  {showCatalogToggle && (
                    <button
                      type="button"
                      onClick={() => setCatalogCollapsed((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {catalogCollapsed ? (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          Show (
                          {hasSearchQuery
                            ? filteredCatalog.length + otherAddedMedicines.length
                            : addedMedicines.length}
                          )
                        </>
                      ) : (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (catalogCollapsed) setCatalogCollapsed(false);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Type medicine name, salt, code, or scan barcode..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-11 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                {query.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2">
                    F2
                  </kbd>
                )}
              </div>

              {!catalogCollapsed && (
                <div className="h-[280px] overflow-y-auto overscroll-contain bg-white pr-0.5 space-y-2.5 lg:h-[224px]">
                  {hasSearchQuery && (
                    <div className="space-y-1.5">
                      {otherAddedMedicines.length > 0 && (
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 px-0.5">
                          Search Results ({loadingMeds ? '...' : filteredCatalog.length})
                        </div>
                      )}
                      {loadingMeds ? (
                        <div className="flex justify-center py-5">
                          <AppLoader size="xs" label="Searching medicines..." />
                        </div>
                      ) : filteredCatalog.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
                          No matching medicines found.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          {filteredCatalog.map((med) => renderCatalogCard(med))}
                        </div>
                      )}
                    </div>
                  )}

                  {otherAddedMedicines.length > 0 && (
                    <div
                      className={`space-y-1.5 ${
                        hasSearchQuery ? 'border-t border-slate-200 pt-2.5' : ''
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wide text-teal-800 px-0.5">
                        {hasSearchQuery
                          ? `Already Added (${otherAddedMedicines.length})`
                          : `Added to Bill (${otherAddedMedicines.length})`}
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {otherAddedMedicines.map((med) => renderCatalogCard(med))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: Review & Adjust Cart (Desktop inline; Mobile opens full-screen modal via floating button) */}
            <div className="hidden lg:flex lg:flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
              <div className="flex min-h-[44px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    2
                  </span>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    Review &amp; Adjust Cart ({cart.length} {cart.length === 1 ? 'item' : 'items'})
                  </h2>
                  <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                    {totalBaseUnitsInCart} base units
                  </span>
                </div>

                <div className="flex w-full sm:w-auto items-center gap-2">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      disabled={cart.length === 0}
                      value={cartSearch}
                      onChange={(e) => setCartSearch(e.target.value)}
                      placeholder="Filter cart items..."
                      className="w-full sm:w-44 rounded-md border border-slate-300 bg-white py-1 pl-7 pr-2 text-[11px] focus:border-teal-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => {
                      setCart([]);
                      setCartSearch('');
                    }}
                    className="rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:border-slate-200 disabled:text-slate-300 disabled:hover:bg-white"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {cart.length === 0 ? (
                <div className="flex flex-1 min-h-[180px] items-center justify-center px-4 text-center text-xs text-slate-400">
                  Search or scan a medicine above to add its earliest-expiring eligible batch.
                </div>
              ) : indexedCart.length === 0 ? (
                <div className="flex flex-1 min-h-[180px] items-center justify-center px-4 text-center text-xs text-slate-400">
                  No cart items match "{cartSearch}".
                </div>
              ) : (
                <>
                  {/* Mobile touch-friendly Billing Cart cards (< sm) */}
                  <div className="sm:hidden divide-y divide-slate-100">
                    {indexedCart.map(({ line, index: idx }) => {
                      const eligibleBatches = getEligibleBatches(line.medicine);
                      const baseUnits = line.isBaseUnit
                        ? line.qty
                        : line.qty * line.medicine.conversionFactor;
                      const exceedsStock = baseUnits > line.batch.availableQtyBaseUnits;
                      const unitPrice =
                        Number(line.batch.sellingPrice) /
                        Math.max(1, line.medicine.conversionFactor);
                      const displayRate = line.isBaseUnit
                        ? unitPrice
                        : Number(line.batch.sellingPrice);
                      const lineNet =
                        baseUnits *
                        unitPrice *
                        (1 - line.discountPct / 100) *
                        (1 + Number(line.medicine.gstRate) / 100);

                      return (
                        <div
                          key={`m-${line.medicine.id}-${idx}`}
                          className={`p-3 space-y-2 text-xs ${
                            exceedsStock ? 'bg-rose-50/50' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                <span className="mr-1 font-mono text-[11px] text-slate-400">
                                  #{idx + 1}
                                </span>
                                {line.medicine.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {line.medicine.code} · Rate {formatINR(displayRate)} · GST{' '}
                                {Number(line.medicine.gstRate)}%
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => prev.filter((_, i) => i !== idx))
                              }
                              title="Remove line"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <BatchDropdown
                              batches={eligibleBatches}
                              selectedBatch={line.batch}
                              baseUnit={line.medicine.baseUnit}
                              sellingUnit={line.medicine.sellingUnit}
                              onSelect={(nextBatch) =>
                                setCart((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, batch: nextBatch } : c,
                                  ),
                                )
                              }
                            />
                            {exceedsStock && (
                              <span className="text-[11px] font-medium text-rose-600">
                                Max {line.batch.availableQtyBaseUnits} {line.medicine.baseUnit}s
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-12 items-center gap-2 pt-0.5">
                            <div className="col-span-4">
                              <UnitPillToggle
                                sellingUnit={line.medicine.sellingUnit}
                                baseUnit={line.medicine.baseUnit}
                                conversionFactor={line.medicine.conversionFactor}
                                isBaseUnit={line.isBaseUnit}
                                onChange={(isBaseUnit) =>
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, isBaseUnit } : c,
                                    ),
                                  )
                                }
                              />
                            </div>
                            <div className="col-span-4">
                              <QtyStepper
                                value={line.qty}
                                onChange={(qty) =>
                                  setCart((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, qty } : c)),
                                  )
                                }
                              />
                            </div>
                            <div className="col-span-4 flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                aria-label="Item discount percent"
                                value={line.discountPct}
                                onChange={(e) => {
                                  const discountPct = Math.min(
                                    100,
                                    Math.max(0, Number(e.target.value)),
                                  );
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, discountPct } : c,
                                    ),
                                  );
                                }}
                                className="h-7 w-11 rounded-md border border-slate-200 px-1 text-right text-xs tabular-nums focus:border-teal-600 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              />
                              <span className="font-bold tabular-nums text-slate-900">
                                {formatINR(lineNet)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Billing Cart table (sm+ / lg+ unchanged) */}
                  <div className="hidden sm:block flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable]">
                    <table className="w-full min-w-[660px] table-fixed text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="w-8 px-2.5 py-2">#</th>
                        <th className="px-2 py-2">Medicine &amp; Batch</th>
                        <th className="w-[116px] px-2 py-2">Unit</th>
                        <th className="w-[100px] px-2 py-2 text-center">Qty</th>
                        <th className="w-[78px] px-2 py-2 text-right">Rate</th>
                        <th className="w-[62px] px-2 py-2 text-right">Disc %</th>
                        <th className="w-[86px] px-2 py-2 text-right">Amount</th>
                        <th className="w-8 px-1.5 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {indexedCart.map(({ line, index: idx }) => {
                        const eligibleBatches = getEligibleBatches(line.medicine);
                        const baseUnits = line.isBaseUnit
                          ? line.qty
                          : line.qty * line.medicine.conversionFactor;
                        const exceedsStock = baseUnits > line.batch.availableQtyBaseUnits;
                        const unitPrice =
                          Number(line.batch.sellingPrice) /
                          Math.max(1, line.medicine.conversionFactor);
                        const displayRate = line.isBaseUnit
                          ? unitPrice
                          : Number(line.batch.sellingPrice);
                        const lineNet =
                          baseUnits *
                          unitPrice *
                          (1 - line.discountPct / 100) *
                          (1 + Number(line.medicine.gstRate) / 100);

                        return (
                          <tr
                            key={`${line.medicine.id}-${idx}`}
                            className={exceedsStock ? 'bg-rose-50/50' : 'hover:bg-slate-50/60'}
                          >
                            <td className="px-2.5 py-1.5 align-middle font-mono text-[11px] tabular-nums text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1.5 align-middle min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-medium text-slate-900 truncate">
                                  {line.medicine.name}
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                  {line.medicine.code}
                                </span>
                                <span className="shrink-0 text-[10px] text-slate-400">
                                  · GST {Number(line.medicine.gstRate)}%
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <BatchDropdown
                                  batches={eligibleBatches}
                                  selectedBatch={line.batch}
                                  baseUnit={line.medicine.baseUnit}
                                  sellingUnit={line.medicine.sellingUnit}
                                  onSelect={(nextBatch) =>
                                    setCart((prev) =>
                                      prev.map((c, i) =>
                                        i === idx ? { ...c, batch: nextBatch } : c,
                                      ),
                                    )
                                  }
                                />
                                {exceedsStock && (
                                  <span className="text-[11px] font-medium text-rose-600">
                                    Max {line.batch.availableQtyBaseUnits} {line.medicine.baseUnit}s
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-1.5 align-middle">
                              <UnitPillToggle
                                sellingUnit={line.medicine.sellingUnit}
                                baseUnit={line.medicine.baseUnit}
                                conversionFactor={line.medicine.conversionFactor}
                                isBaseUnit={line.isBaseUnit}
                                onChange={(isBaseUnit) =>
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, isBaseUnit } : c,
                                    ),
                                  )
                                }
                              />
                            </td>
                            <td className="px-2 py-1.5 align-middle">
                              <QtyStepper
                                value={line.qty}
                                onChange={(qty) =>
                                  setCart((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, qty } : c)),
                                  )
                                }
                              />
                            </td>
                            <td className="px-2 py-1.5 align-middle text-right tabular-nums text-slate-600 whitespace-nowrap">
                              {formatINR(displayRate)}
                            </td>
                            <td className="px-2 py-1.5 align-middle">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={line.discountPct}
                                onChange={(e) => {
                                  const discountPct = Math.min(
                                    100,
                                    Math.max(0, Number(e.target.value)),
                                  );
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, discountPct } : c,
                                    ),
                                  );
                                }}
                                className="h-7 w-full rounded-md border border-slate-200 px-1.5 text-right text-xs tabular-nums focus:border-teal-600 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              />
                            </td>
                            <td className="px-2 py-1.5 align-middle text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                              {formatINR(lineNet)}
                            </td>
                            <td className="px-1.5 py-1.5 align-middle text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setCart((prev) => prev.filter((_, i) => i !== idx))
                                }
                                title="Remove line"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
            </div>
          </div>

          <div
            ref={checkoutSectionRef}
            className="lg:col-span-4 lg:h-full lg:min-h-0 lg:overflow-y-auto scroll-mt-3"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                  3
                </span>
                <h2 className="text-sm font-bold text-slate-900">
                  <span className="lg:hidden">Payment &amp; Checkout</span>
                  <span className="hidden lg:inline">Customer &amp; Payment Checkout</span>
                </h2>
              </div>

              {/* Desktop-only Customer selector (on mobile it lives above Find & Add Medicine) */}
              <div className="hidden lg:block">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Customer
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomerModalSeed({})}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3 text-xs font-semibold text-teal-800 shadow-2xs transition hover:bg-teal-100 active:scale-[0.98]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>New Customer</span>
                  </button>
                </div>
                <CustomerCombobox
                  customers={customers}
                  selectedCustomer={selectedCustomer}
                  onSelect={handleCustomerChange}
                  onSearchChange={setCustomerSearch}
                  isLoading={loadingCustomers}
                  onCreateNew={(seed) => setCustomerModalSeed(seed ?? {})}
                />
              </div>

              <div className="space-y-1.5 text-xs border-t border-slate-100 pt-2.5">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatINR(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Item Discounts</span>
                  <span className="tabular-nums">-{formatINR(totals.itemDiscount)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Customer Discount %</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={customerDiscountPct}
                    onChange={(e) =>
                      setCustomerDiscountPct(Math.min(50, Math.max(0, Number(e.target.value))))
                    }
                    className="w-16 rounded border border-slate-300 px-2 py-0.5 text-right text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total GST</span>
                  <span className="tabular-nums">{formatINR(totals.gst)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Payment Mode
                </label>
                <PaymentModeSelector
                  value={paymentMode}
                  onChange={handlePaymentModeChange}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Amount Received (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder={totals.grandTotal.toFixed(2)}
                    value={paidAmountInput}
                    onChange={(e) => {
                      setPaidAmountInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-600">
                    {balanceDue > 0 ? 'Balance Due' : 'Change to Return'}
                  </div>
                  <div
                    className={`mt-1 flex h-[30px] items-center justify-end rounded-lg border px-2.5 text-xs font-bold tabular-nums ${
                      balanceDue > 0
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : changeToReturn > 0
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {formatINR(balanceDue > 0 ? balanceDue : changeToReturn)}
                  </div>
                </div>
              </div>

              {(paymentMode === 'UPI' || paymentMode === 'CARD' || paymentMode === 'BANK') && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Transaction Reference # (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="UPI / Card / Bank UTR reference"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {balanceDue > 0 && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span>
                      Credit Balance Due: <strong>{formatINR(balanceDue)}</strong>{' '}
                      {selectedCustomer?.isCreditAllowed
                        ? `on ${selectedCustomer.name}`
                        : '(requires a credit-enabled customer)'}
                    </span>
                    {!selectedCustomer?.isCreditAllowed && (
                      <button
                        type="button"
                        onClick={() => setCustomerModalSeed({ isCreditAllowed: true })}
                        className="mt-1 inline-flex items-center gap-1 font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950"
                      >
                        <UserPlus className="h-3 w-3" />
                        Add credit customer
                      </button>
                    )}
                  </div>
                </div>
              )}

              {hasNonCashOverpayment && (
                <div className="flex items-center gap-2 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Amount received cannot exceed invoice total ({formatINR(totals.grandTotal)}) for {paymentMode.replace('_', ' ')} payments.
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={
                  cart.length === 0 ||
                  hasStockViolation ||
                  hasNonCashOverpayment ||
                  createSaleMutation.isPending
                }
                onClick={() => createSaleMutation.mutate()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-40"
              >
                <Printer className="h-4 w-4" />
                <span>
                  {createSaleMutation.isPending
                    ? 'Generating Invoice...'
                    : 'Complete Bill & Generate Invoice'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'history' ? (
        <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
          <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Search invoices by invoice #, customer name, or phone..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            <select
              value={historyStatus}
              onChange={(e) => setHistoryStatus(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="FINALIZED">Finalized</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <div className="md:hidden divide-y divide-slate-100">
                {loadingSales ? (
                  <div className="flex justify-center px-3 py-6">
                    <AppLoader label="Loading sales invoices..." />
                  </div>
                ) : previousSales.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No sales invoices found.
                  </p>
                ) : (
                  previousSales.map((s) => (
                    <div
                      key={s.id}
                      className={`p-3 space-y-2 text-xs ${s.status === 'CANCELLED' ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {s.invoiceNumber}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              · {formatShortDate(s.invoiceDate)}
                            </span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-800 truncate">
                            {s.customer.name}
                            {s.customer.phone ? (
                              <span className="ml-1 font-normal text-slate-400">
                                ({s.customer.phone})
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(Number(s.totalAmount))}
                          </div>
                          {s.status === 'CANCELLED' ? (
                            <span className="mt-0.5 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                              Cancelled
                            </span>
                          ) : (
                            <span
                              className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                s.paymentStatus === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : s.paymentStatus === 'PARTIAL'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {s.paymentStatus}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                          <span>GST {formatINR(Number(s.gstAmount))}</span>
                          <span className="text-emerald-700">
                            Paid {formatINR(Number(s.paidAmount))}
                          </span>
                          {Number(s.balanceDue) > 0 && (
                            <span className="font-semibold text-amber-700">
                              Due {formatINR(Number(s.balanceDue))}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingSaleId(s.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          {s.status === 'FINALIZED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotice(null);
                                  setReturningSale(s);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Return
                              </button>
                              {canCancel && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotice(null);
                                      setEditingSale(s);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Modify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotice(null);
                                      setCancellingSale(s);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                                  >
                                    <Ban className="h-3 w-3" />
                                    Cancel
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Paid / Due</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingSales ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center">
                      <AppLoader label="Loading sales invoices..." />
                    </td>
                  </tr>
                ) : previousSales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                      No sales invoices found.
                    </td>
                  </tr>
                ) : (
                  previousSales.map((s) => (
                    <tr key={s.id} className={s.status === 'CANCELLED' ? 'opacity-65' : 'hover:bg-slate-50/70'}>
                      <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                        {formatShortDate(s.invoiceDate)}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                        {s.invoiceNumber}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="font-medium text-slate-900">{s.customer.name}</div>
                        {s.customer.phone && (
                          <div className="text-[11px] text-slate-400">{s.customer.phone}</div>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-600">
                        {formatINR(Number(s.gstAmount))}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                        {formatINR(Number(s.totalAmount))}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <div className="text-emerald-700">
                          Paid: {formatINR(Number(s.paidAmount))}
                        </div>
                        {Number(s.balanceDue) > 0 && (
                          <div className="text-amber-700">
                            Due: {formatINR(Number(s.balanceDue))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        {s.status === 'CANCELLED' ? (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-800">
                            Cancelled
                          </span>
                        ) : (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                              s.paymentStatus === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.paymentStatus === 'PARTIAL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.paymentStatus}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingSaleId(s.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          {s.status === 'FINALIZED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotice(null);
                                  setReturningSale(s);
                                }}
                                title="Return items from this invoice"
                                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Return
                              </button>
                              {canCancel && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotice(null);
                                      setEditingSale(s);
                                    }}
                                    title="Modify invoice with audit record"
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Modify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotice(null);
                                      setCancellingSale(s);
                                    }}
                                    title="Cancel invoice"
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                                  >
                                    <Ban className="h-3 w-3" />
                                    Cancel
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <PaginationControls
              {...toPaginationControlsProps(previousSalesRes, salesPage.setPage)}
            />
          </div>
        </div>
      ) : null}

      {tab === 'returns' && (
        <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={returnsQuery}
                onChange={(e) => setReturnsQuery(e.target.value)}
                placeholder="Search returns by return #, original invoice #, or customer..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setReturningSale(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              New Sales Return
            </button>
          </div>

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <div className="md:hidden divide-y divide-slate-100">
                {loadingReturns ? (
                  <div className="flex justify-center px-3 py-6">
                    <AppLoader label="Loading sales returns..." />
                  </div>
                ) : salesReturns.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No sales returns recorded yet.
                  </p>
                ) : (
                  salesReturns.map((sr) => (
                    <div key={sr.id} className="p-3 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {sr.returnNumber}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              · {formatShortDate(sr.returnDate)}
                            </span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-800 truncate">
                            {sr.customer.name}
                            <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500">
                              Inv {sr.saleInvoice?.invoiceNumber ?? '—'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(Number(sr.totalAmount))}
                          </div>
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                            {sr.refundMode}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 space-y-0.5">
                        {sr.items.map((it) => (
                          <div key={it.id}>
                            {it.batch.medicine.name} ({it.qtyBaseUnits} {it.batch.medicine.baseUnit}s) ·{' '}
                            <span
                              className={
                                it.disposition === 'RESELLABLE'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-amber-700 font-medium'
                              }
                            >
                              {it.disposition}
                            </span>
                          </div>
                        ))}
                        <div className="text-slate-400">Reason: {sr.reason}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Return #</th>
                  <th className="px-3 py-2">Original Invoice</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Returned Items &amp; Disposition</th>
                  <th className="px-3 py-2">Refund Mode</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingReturns ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center">
                      <AppLoader label="Loading sales returns..." />
                    </td>
                  </tr>
                ) : salesReturns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                      No sales returns recorded yet.
                    </td>
                  </tr>
                ) : (
                  salesReturns.map((sr) => (
                    <tr key={sr.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                        {formatShortDate(sr.returnDate)}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                        {sr.returnNumber}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-slate-700">
                        {sr.saleInvoice?.invoiceNumber ?? '—'}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">
                        {sr.customer.name}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 space-y-0.5">
                        {sr.items.map((it) => (
                          <div key={it.id}>
                            {it.batch.medicine.name} ({it.qtyBaseUnits}{' '}
                            {it.batch.medicine.baseUnit}s) ·{' '}
                            <span
                              className={
                                it.disposition === 'RESELLABLE'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-amber-700 font-medium'
                              }
                            >
                              {it.disposition}
                            </span>
                          </div>
                        ))}
                        <div className="text-[11px] text-slate-400">Reason: {sr.reason}</div>
                      </td>
                      <td className="px-3 py-1.5">{sr.refundMode}</td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                        {formatINR(Number(sr.totalAmount))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <PaginationControls
              {...toPaginationControlsProps(salesReturnsRes, returnsPage.setPage)}
            />
          </div>
        </div>
      )}

      {tab === 'pos' && (
        <button
          type="button"
          onClick={() => setCartModalOpen(true)}
          aria-label={`Open cart (${cart.length} items)`}
          className={`fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold shadow-lg transition active:scale-[0.98] lg:hidden print:hidden ${
            cart.length > 0
              ? 'bg-teal-700 text-white shadow-teal-900/25 hover:bg-teal-800'
              : 'border border-slate-300 bg-white text-slate-700 shadow-slate-900/10 hover:bg-slate-50'
          }`}
        >
          <span className="relative flex items-center">
            <ShoppingCart className="h-4 w-4" />
            {hasStockViolation && (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-teal-700" />
            )}
          </span>
          {cart.length > 0 ? (
            <>
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white/20 px-1.5 text-[11px] font-bold tabular-nums text-white">
                {cart.length}
              </span>
              <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
            </>
          ) : (
            <span>Cart (0)</span>
          )}
        </button>
      )}

      {cartModalOpen && tab === 'pos' && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white lg:hidden print:hidden">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Review &amp; Adjust Cart
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {cart.length} {cart.length === 1 ? 'item' : 'items'} · {totalBaseUnitsInCart} base units
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCartModalOpen(false)}
              aria-label="Close cart review"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {cart.length > 0 && (
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={cartSearch}
                  onChange={(e) => setCartSearch(e.target.value)}
                  placeholder="Filter cart items..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setCartSearch('');
                }}
                className="shrink-0 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                Clear
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <ShoppingCart className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">Your cart is empty</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Search or tap + Add in Find &amp; Add Medicine to start a bill.
                  </p>
                </div>
              </div>
            ) : indexedCart.length === 0 ? (
              <div className="flex h-48 items-center justify-center px-4 text-center text-xs text-slate-400">
                No cart items match "{cartSearch}".
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {indexedCart.map(({ line, index: idx }) => {
                  const eligibleBatches = getEligibleBatches(line.medicine);
                  const baseUnits = line.isBaseUnit
                    ? line.qty
                    : line.qty * line.medicine.conversionFactor;
                  const exceedsStock = baseUnits > line.batch.availableQtyBaseUnits;
                  const unitPrice =
                    Number(line.batch.sellingPrice) /
                    Math.max(1, line.medicine.conversionFactor);
                  const displayRate = line.isBaseUnit
                    ? unitPrice
                    : Number(line.batch.sellingPrice);
                  const lineNet =
                    baseUnits *
                    unitPrice *
                    (1 - line.discountPct / 100) *
                    (1 + Number(line.medicine.gstRate) / 100);

                  return (
                    <div
                      key={`modal-${line.medicine.id}-${idx}`}
                      className={`p-4 space-y-2.5 text-xs ${
                        exceedsStock ? 'bg-rose-50/50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            <span className="mr-1.5 font-mono text-[11px] text-slate-400">
                              #{idx + 1}
                            </span>
                            {line.medicine.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {line.medicine.code} · Rate {formatINR(displayRate)} · GST{' '}
                            {Number(line.medicine.gstRate)}%
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="Remove line"
                          aria-label={`Remove ${line.medicine.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <BatchDropdown
                          batches={eligibleBatches}
                          selectedBatch={line.batch}
                          baseUnit={line.medicine.baseUnit}
                          sellingUnit={line.medicine.sellingUnit}
                          onSelect={(nextBatch) =>
                            setCart((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, batch: nextBatch } : c,
                              ),
                            )
                          }
                        />
                        {exceedsStock && (
                          <span className="text-[11px] font-medium text-rose-600">
                            Max {line.batch.availableQtyBaseUnits} {line.medicine.baseUnit}s
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-12 items-center gap-2 pt-0.5">
                        <div className="col-span-4">
                          <UnitPillToggle
                            sellingUnit={line.medicine.sellingUnit}
                            baseUnit={line.medicine.baseUnit}
                            conversionFactor={line.medicine.conversionFactor}
                            isBaseUnit={line.isBaseUnit}
                            onChange={(isBaseUnit) =>
                              setCart((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, isBaseUnit } : c,
                                ),
                              )
                            }
                          />
                        </div>
                        <div className="col-span-4">
                          <QtyStepper
                            value={line.qty}
                            onChange={(qty) =>
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, qty } : c)),
                              )
                            }
                          />
                        </div>
                        <div className="col-span-4 flex items-center justify-end gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label="Item discount percent"
                            value={line.discountPct}
                            onChange={(e) => {
                              const discountPct = Math.min(
                                100,
                                Math.max(0, Number(e.target.value)),
                              );
                              setCart((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, discountPct } : c,
                                ),
                              );
                            }}
                            className="h-7 w-11 rounded-md border border-slate-200 px-1 text-right text-xs tabular-nums focus:border-teal-600 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                          <span className="font-bold tabular-nums text-slate-900">
                            {formatINR(lineNet)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.05)]">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Grand Total</div>
              <div className="text-base font-bold tabular-nums text-slate-900">
                {formatINR(totals.grandTotal)}
              </div>
              {hasStockViolation && (
                <div className="text-[10px] font-semibold text-rose-600">
                  Adjust qty exceeding stock
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setCartModalOpen(false);
                if (cart.length > 0) {
                  setTimeout(() => {
                    checkoutSectionRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    });
                  }, 50);
                }
              }}
              className="shrink-0 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
            >
              {cart.length > 0 ? 'Done & Checkout' : 'Add Medicines'}
            </button>
          </div>
        </div>
      )}

      {viewingSaleId && (
        <SaleInvoiceDrawer
          saleId={viewingSaleId}
          onClose={() => setViewingSaleId(null)}
        />
      )}

      {returningSale !== undefined && (
        <SalesReturnModal
          initialInvoice={returningSale}
          onClose={() => setReturningSale(undefined)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {editingSale && (
        <EditSaleModal
          invoice={editingSale}
          onClose={() => setEditingSale(null)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {cancellingSale && (
        <CancelSaleModal
          invoice={cancellingSale}
          onClose={() => setCancellingSale(null)}
          onCancelled={(msg) => setNotice(msg)}
        />
      )}

      {variantMedicine && (
        <VariantPickerModal
          medicine={variantMedicine}
          eligibleBatches={getEligibleBatches(variantMedicine)}
          initialByBatch={cartBreakdownByMedicine.get(variantMedicine.id)?.byBatch}
          onClose={() => setVariantMedicine(null)}
          onSave={(payload) => saveMedicineBatchVariants(variantMedicine, payload)}
        />
      )}

      {customerModalSeed && (
        <CustomerFormModal
          quickMode
          initialValues={customerModalSeed}
          onClose={() => setCustomerModalSeed(null)}
          onSaved={(msg, saved) => {
            if (saved) {
              const snapshot: PosCustomer = {
                id: saved.id,
                name: saved.name,
                phone: saved.phone,
                defaultDiscountPct: Number(saved.defaultDiscountPct ?? 0),
                isCreditAllowed: saved.isCreditAllowed,
                creditLimit: Number(saved.creditLimit ?? 0),
                currentBalance: Number(saved.currentBalance ?? 0),
                isDefaultCash: saved.isDefaultCash,
              };
              setSelectedCustomerSnapshot(snapshot);
              setCustomerId(snapshot.id);
              setCustomerDiscountPct(snapshot.defaultDiscountPct);
              setErrorMsg(null);
              setNotice(`${msg} Selected for this bill.`);
            } else {
              setNotice(msg);
            }
          }}
        />
      )}
    </div>
  );
}
