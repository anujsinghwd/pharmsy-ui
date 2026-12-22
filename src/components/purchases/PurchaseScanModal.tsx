import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  FileScan,
  FileText,
  Save,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import { AppLoader } from '../common/AppLoader';
import { CameraCaptureModal } from './CameraCaptureModal';
import type {
  PurchaseFormInitialDraft,
  PurchaseScanBatchResponse,
  PurchaseScanHealthResponse,
  ScannedPurchaseBillDraft,
} from '../../types/pharmacy';

interface PurchaseScanModalProps {
  hidden?: boolean;
  savedBillKeys: string[];
  onClose: () => void;
  onReviewBill: (billKey: string, draft: PurchaseFormInitialDraft) => void;
  onBillSaved: (billKey: string, message: string) => void;
}

type StatusFilter = 'ALL' | 'READY' | 'NEEDS_REVIEW' | 'DUPLICATE' | 'SAVED';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/tiff',
]);

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file content'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function toPurchaseDraft(bill: ScannedPurchaseBillDraft): PurchaseFormInitialDraft {
  const hints: string[] = [];

  if (!bill.matchedSupplier && bill.supplier.name) {
    hints.push(
      `Supplier from bill: "${bill.supplier.name}"${bill.supplier.gstin ? ` (GSTIN: ${bill.supplier.gstin})` : ''}${bill.supplier.phone ? ` · Ph: ${bill.supplier.phone}` : ''}.`,
    );
  }
  for (const w of bill.warnings) {
    if (!hints.includes(w)) hints.push(w);
  }

  bill.items.forEach((item, idx) => {
    if (!item.matchedMedicine) {
      hints.push(
        `Row #${idx + 1} "${item.itemName}"${item.pack ? ` (${item.pack})` : ''} is not matched — select or click "+ Add new medicine".`,
      );
    }
    if (item.schemeBase && item.schemeFree !== null) {
      hints.push(
        `Row #${idx + 1} scheme ${item.freeRaw} detected: buy rate set to effective ${formatINR(item.effectiveRate ?? item.rate ?? 0)} and free qty set to 0 (adjust if extra free units received).`,
      );
    }
    for (const iw of item.warnings) {
      hints.push(`Row #${idx + 1}: ${iw}`);
    }
  });

  if (bill.items.length === 0) {
    hints.push(
      'No medicine rows were automatically parsed on this page — add item rows manually using the scanned invoice details.',
    );
  }

  return {
    supplierId: bill.matchedSupplier?.id ?? '',
    supplierInvoiceNumber: bill.invoiceNumber ?? '',
    invoiceDate: bill.invoiceDate ?? new Date().toISOString().slice(0, 10),
    notes: [
      `Scanned from p.${bill.pages.join(', ')}`,
      bill.invoiceType !== 'UNKNOWN' ? bill.invoiceType : '',
      bill.totals.netAmount !== null ? `Bill Net: ${formatINR(bill.totals.netAmount)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    sourceLabel: bill.invoiceNumber
      ? `${bill.invoiceNumber} (p.${bill.pages.join(', ')})`
      : `Page ${bill.pages.join(', ')}`,
    scanHints: hints,
    items:
      bill.items.length > 0
        ? bill.items.map((item) => {
            const s = item.suggestedPurchaseItem;
            return {
              medicineId: s.medicineId ?? '',
              batchNumber: s.batchNumber,
              expiryDate: s.expiryDate ? s.expiryDate.slice(0, 10) : '',
              qty: String(s.qty),
              freeQty: String(s.freeQty),
              isBaseUnit: s.isBaseUnit,
              purchasePrice: s.purchasePrice > 0 ? String(s.purchasePrice) : '',
              mrp: s.mrp > 0 ? String(s.mrp) : '',
              sellingPrice: s.sellingPrice > 0 ? String(s.sellingPrice) : '',
              discountPct: String(s.discountPct),
              gstRate: String(s.gstRate),
            };
          })
        : [
            {
              medicineId: '',
              batchNumber: '',
              expiryDate: '',
              qty: '1',
              freeQty: '0',
              isBaseUnit: false,
              purchasePrice: '',
              mrp: '',
              sellingPrice: '',
              discountPct: '0',
              gstRate: '12',
            },
          ],
  };
}

function buildQuickSavePayload(bill: ScannedPurchaseBillDraft) {
  if (!bill.matchedSupplier || !bill.invoiceNumber || !bill.invoiceDateIso) {
    return null;
  }
  if (bill.items.length === 0) return null;

  const mappedItems = [];
  for (const item of bill.items) {
    const s = item.suggestedPurchaseItem;
    if (!s.medicineId || !s.batchNumber.trim() || !s.expiryDate) {
      return null;
    }
    mappedItems.push({
      medicineId: s.medicineId,
      batchNumber: s.batchNumber.trim(),
      expiryDate: s.expiryDate,
      qty: Math.max(1, Math.trunc(s.qty)),
      freeQty: Math.max(0, Math.trunc(s.freeQty)),
      isBaseUnit: false,
      purchasePrice: Number(s.purchasePrice),
      mrp: Number(s.mrp),
      sellingPrice: Number(s.sellingPrice),
      discountPct: Number(s.discountPct),
      gstRate: Number(s.gstRate),
    });
  }

  return {
    supplierId: bill.matchedSupplier.id,
    supplierInvoiceNumber: bill.invoiceNumber.trim(),
    invoiceDate: bill.invoiceDateIso,
    notes: `Imported via bill scan (p.${bill.pages.join(', ')})`,
    allowDuplicateInvoice: false,
    items: mappedItems,
  };
}

export function PurchaseScanModal({
  hidden = false,
  savedBillKeys,
  onClose,
  onReviewBill,
  onBillSaved,
}: PurchaseScanModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<PurchaseScanBatchResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data: health } = useQuery({
    queryKey: ['purchase-scan-health'],
    queryFn: () => apiFetch<PurchaseScanHealthResponse>('/purchases/scan/health'),
    staleTime: 15_000,
    retry: false,
  });

  const scanMutation = useMutation({
    mutationFn: async (file: File) => {
      const fileBase64 = await fileToBase64(file);
      return apiFetch<PurchaseScanBatchResponse>('/purchases/scan', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          fileBase64,
        }),
      });
    },
    onSuccess: (data) => {
      setScanResult(data);
      setStatusFilter('ALL');
      setActionFeedback(null);
    },
  });

  const savedSet = useMemo(() => new Set(savedBillKeys), [savedBillKeys]);

  const billCounts = useMemo(() => {
    const counts = { all: 0, ready: 0, review: 0, duplicate: 0, saved: 0 };
    if (!scanResult) return counts;
    counts.all = scanResult.bills.length;
    for (const b of scanResult.bills) {
      if (savedSet.has(b.billKey)) {
        counts.saved += 1;
      } else if (b.status === 'READY') {
        counts.ready += 1;
      } else if (b.status === 'DUPLICATE') {
        counts.duplicate += 1;
      } else {
        counts.review += 1;
      }
    }
    return counts;
  }, [scanResult, savedSet]);

  const filteredBills = useMemo(() => {
    if (!scanResult) return [];
    return scanResult.bills.filter((b) => {
      const isSaved = savedSet.has(b.billKey);
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'SAVED') return isSaved;
      if (isSaved) return false;
      return b.status === statusFilter;
    });
  }, [scanResult, savedSet, statusFilter]);

  useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  function isMobileDevice(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    );
  }

  function handleOpenCamera() {
    setFileError(null);
    setActionFeedback(null);
    // On phones/tablets, use the native rear camera input for highest resolution & autofocus;
    // on desktop, open the live webcam capture modal.
    if (isMobileDevice()) {
      mobileCameraInputRef.current?.click();
      return;
    }
    setIsCameraOpen(true);
  }

  function handleFilePicked(file: File | null, autoScan = false) {
    setFileError(null);
    setActionFeedback(null);
    if (!file) return;
    const guessedMime =
      file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    if (!ALLOWED_TYPES.has(guessedMime)) {
      setFileError('Please select a PDF, JPG, PNG, WEBP, BMP, or TIFF file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError('File exceeds maximum allowed size of 25 MB.');
      return;
    }
    setSelectedFile(file);
    if (autoScan && health?.reachable !== false) {
      scanMutation.mutate(file);
    }
  }

  async function invalidateAfterSave() {
    await queryClient.invalidateQueries({ queryKey: ['purchases'] });
    await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
    await queryClient.invalidateQueries({ queryKey: ['inventory-medicines'] });
    await queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
    await queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
    await queryClient.invalidateQueries({ queryKey: ['medicines'] });
    await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    await queryClient.invalidateQueries({ queryKey: ['supplier-options'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }

  async function quickSaveBill(bill: ScannedPurchaseBillDraft) {
    const payload = buildQuickSavePayload(bill);
    if (!payload) {
      setActionFeedback({
        tone: 'error',
        text: `Bill ${bill.invoiceNumber ?? ''} needs review before saving.`,
      });
      return false;
    }
    setSavingKey(bill.billKey);
    setActionFeedback(null);
    try {
      await apiFetch('/purchases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await invalidateAfterSave();
      const msg = `Saved scanned invoice ${payload.supplierInvoiceNumber}.`;
      onBillSaved(bill.billKey, msg);
      setActionFeedback({ tone: 'success', text: msg });
      return true;
    } catch (err) {
      setActionFeedback({
        tone: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : `Failed to save invoice ${payload.supplierInvoiceNumber}.`,
      });
      return false;
    } finally {
      setSavingKey(null);
    }
  }

  async function saveAllReady() {
    if (!scanResult) return;
    const readyBills = scanResult.bills.filter(
      (b) => b.status === 'READY' && !savedSet.has(b.billKey),
    );
    if (readyBills.length === 0) return;

    setIsSavingAll(true);
    setActionFeedback(null);
    let savedCount = 0;
    let failedCount = 0;

    for (const bill of readyBills) {
      const ok = await quickSaveBill(bill);
      if (ok) savedCount += 1;
      else failedCount += 1;
    }

    setIsSavingAll(false);
    setActionFeedback({
      tone: failedCount > 0 ? 'error' : 'success',
      text: `Saved ${savedCount} ready bill(s)${failedCount > 0 ? ` · ${failedCount} failed (open to review)` : ''}.`,
    });
  }

  return (
    <div
      className={`${hidden ? 'hidden' : 'flex'} fixed inset-0 z-50 items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4`}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate inline-flex items-center gap-2">
                <ScanLine className="h-4 w-4 sm:h-5 sm:w-5 text-teal-700 shrink-0" />
                Scan Supplier Bill (PDF / Photo)
              </h2>
              {health && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    health.reachable
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      health.reachable ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  {health.reachable
                    ? `Scanner Ready${health.engine ? ` · ${health.engine}` : ''}`
                    : 'Scanner Offline'}
                </span>
              )}
            </div>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Upload single photos or multi-bill PDFs to auto-extract supplier invoices, detect duplicates, match medicines, and review before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-slate-50/40 px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          {health && !health.reachable && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <div className="font-semibold">Local OCR scan service is not reachable</div>
                <div className="mt-0.5 text-[11px] text-rose-700">
                  Start the daemon in <code>scan-service/</code> (<code>./start.sh</code>) on <code>{health.url}</code> and try again.
                </div>
              </div>
            </div>
          )}

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilePicked(e.dataTransfer.files?.[0] ?? null);
            }}
            className="rounded-xl border border-dashed border-slate-300 bg-white p-4 sm:p-5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] ?? null);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0] ?? null, true);
                e.currentTarget.value = '';
              }}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Selected bill preview"
                    className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
                    <FileScan className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {selectedFile
                      ? selectedFile.name
                      : 'Upload a bill PDF/photo or capture directly from camera'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {selectedFile
                      ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to scan`
                      : 'Supports multi-bill PDFs, digital PDFs, JPG, PNG, and live camera capture (max 25 MB).'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={scanMutation.isPending}
                  onClick={handleOpenCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Take Photo
                </button>
                <button
                  type="button"
                  disabled={scanMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {selectedFile ? 'Change File' : 'Upload File'}
                </button>
                <button
                  type="button"
                  disabled={!selectedFile || scanMutation.isPending || health?.reachable === false}
                  onClick={() => selectedFile && scanMutation.mutate(selectedFile)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  {scanMutation.isPending ? 'Scanning...' : scanResult ? 'Re-scan' : 'Scan Bill(s)'}
                </button>
              </div>
            </div>

            {fileError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {fileError}
              </div>
            )}

            {scanMutation.isPending && (
              <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 py-5">
                <AppLoader label="Extracting invoices, matching suppliers & medicines..." />
                <p className="text-[11px] text-slate-500">
                  Multi-page PDFs typically take ~8–12 seconds per scanned page on CPU.
                </p>
              </div>
            )}

            {scanMutation.isError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {scanMutation.error instanceof ApiError
                  ? scanMutation.error.message
                  : 'Failed to scan uploaded bill(s).'}
              </div>
            )}
          </div>

          {actionFeedback && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                actionFeedback.tone === 'success'
                  ? 'border-teal-200 bg-teal-50 text-teal-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {actionFeedback.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{actionFeedback.text}</span>
            </div>
          )}

          {scanResult && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <SummaryPill label="Pages" value={String(scanResult.totalPages)} />
                <SummaryPill label="Unique Bills" value={String(scanResult.uniqueBillsCount)} />
                <SummaryPill
                  label="Ready"
                  value={String(billCounts.ready)}
                  tone="emerald"
                />
                <SummaryPill
                  label="Needs Review"
                  value={String(billCounts.review)}
                  tone="amber"
                />
                <SummaryPill
                  label="Scan Time"
                  value={`${(scanResult.processingMs / 1000).toFixed(1)}s`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['ALL', `All (${billCounts.all})`],
                    ['READY', `Ready (${billCounts.ready})`],
                    ['NEEDS_REVIEW', `Needs Review (${billCounts.review})`],
                    ['DUPLICATE', `Duplicate (${billCounts.duplicate})`],
                    ['SAVED', `Saved (${billCounts.saved})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      statusFilter === key
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredBills.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-400">
                  No scanned bills match this filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredBills.map((bill) => {
                    const isSaved = savedSet.has(bill.billKey);
                    const effectiveStatus = isSaved ? 'SAVED' : bill.status;
                    const quickPayload =
                      effectiveStatus === 'READY' ? buildQuickSavePayload(bill) : null;

                    return (
                      <div
                        key={bill.billKey}
                        className={`rounded-xl border bg-white p-3.5 sm:p-4 shadow-2xs space-y-3 ${
                          effectiveStatus === 'SAVED'
                            ? 'border-teal-200 bg-teal-50/20'
                            : effectiveStatus === 'DUPLICATE'
                              ? 'border-slate-200 opacity-80'
                              : effectiveStatus === 'READY'
                                ? 'border-emerald-200'
                                : 'border-amber-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {bill.invoiceNumber ?? 'No Invoice #'}
                              </span>
                              <StatusBadge status={effectiveStatus} />
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                p.{bill.pages.join(', ')}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {bill.invoiceDate ? formatShortDate(bill.invoiceDate) : 'No date'}
                              </span>
                              {bill.invoiceType !== 'UNKNOWN' && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {bill.invoiceType}
                                </span>
                              )}
                              <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                                {(bill.avgConfidence * 100).toFixed(0)}% conf
                              </span>
                            </div>

                            <div className="text-xs text-slate-600">
                              <span className="font-semibold text-slate-800">Supplier:</span>{' '}
                              {bill.matchedSupplier ? (
                                <span className="text-emerald-800 font-medium">
                                  {bill.matchedSupplier.name}
                                  <span className="ml-1 text-[10px] font-normal text-emerald-700">
                                    (matched by {bill.matchedSupplier.matchedBy})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-amber-800">
                                  {bill.supplier.name ?? 'Unknown'} — not matched
                                </span>
                              )}
                              {bill.supplier.gstin && (
                                <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                                  {bill.supplier.gstin}
                                </span>
                              )}
                            </div>

                            {bill.buyer.name && (
                              <div className="text-[11px] text-slate-500">
                                Addressed to: <span className="font-medium text-slate-700">{bill.buyer.name}</span>
                                {bill.buyer.phone ? ` · ${bill.buyer.phone}` : ''}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {bill.totals.netAmount !== null && (
                              <div className="text-right mr-1">
                                <div className="text-[10px] uppercase tracking-wide text-slate-400">
                                  Bill Net
                                </div>
                                <div className="text-sm font-bold tabular-nums text-slate-900">
                                  {formatINR(bill.totals.netAmount)}
                                </div>
                              </div>
                            )}

                            {!isSaved && (
                              <>
                                {quickPayload && (
                                  <button
                                    type="button"
                                    disabled={savingKey === bill.billKey || isSavingAll}
                                    onClick={() => void quickSaveBill(bill)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                  >
                                    <Save className="h-3.5 w-3.5" />
                                    {savingKey === bill.billKey ? 'Saving...' : 'Quick Save'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isSavingAll}
                                  onClick={() => onReviewBill(bill.billKey, toPurchaseDraft(bill))}
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                                >
                                  Review &amp; Map
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {bill.warnings.length > 0 && !isSaved && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900 space-y-0.5">
                            {bill.warnings.map((w, idx) => (
                              <div key={idx} className="flex items-start gap-1.5">
                                {bill.status === 'DUPLICATE' ? (
                                  <Copy className="h-3 w-3 shrink-0 mt-0.5 text-slate-500" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5 text-amber-600" />
                                )}
                                <span>{w}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {bill.items.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                            No line items extracted from this page. Click <strong>Review &amp; Map</strong> to enter items manually.
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full min-w-[680px] text-left text-[11px]">
                              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                                <tr>
                                  <th className="px-2.5 py-1.5">Scanned Item</th>
                                  <th className="px-2.5 py-1.5">Medicine Match</th>
                                  <th className="px-2.5 py-1.5">Batch / Exp</th>
                                  <th className="px-2.5 py-1.5 text-right">Qty / Free</th>
                                  <th className="px-2.5 py-1.5 text-right">MRP</th>
                                  <th className="px-2.5 py-1.5 text-right">Rate</th>
                                  <th className="px-2.5 py-1.5 text-right">Disc / GST</th>
                                  <th className="px-2.5 py-1.5 text-right">Amount</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {bill.items.map((item, idx) => (
                                  <tr key={idx} className="hover:bg-slate-50/70">
                                    <td className="px-2.5 py-1.5">
                                      <div className="font-medium text-slate-900">
                                        {item.itemName}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {[item.pack, item.hsn ? `HSN ${item.hsn}` : null]
                                          .filter(Boolean)
                                          .join(' · ') || '—'}
                                      </div>
                                    </td>
                                    <td className="px-2.5 py-1.5">
                                      {item.matchedMedicine ? (
                                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                                          {item.matchedMedicine.name}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                          Unmatched
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-mono">
                                      <div>{item.batchNumber ?? '—'}</div>
                                      <div className="text-[10px] text-slate-500">
                                        {item.expiryDate ?? item.expiryRaw ?? '—'}
                                      </div>
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                                      <div>{item.qty ?? '—'}</div>
                                      <div className="text-[10px] text-slate-500">
                                        {item.freeRaw ? `Free: ${item.freeRaw}` : '—'}
                                      </div>
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                                      {item.mrp !== null ? formatINR(item.mrp) : '—'}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                                      <div>
                                        {item.effectiveRate !== null
                                          ? formatINR(item.effectiveRate)
                                          : item.rate !== null
                                            ? formatINR(item.rate)
                                            : '—'}
                                      </div>
                                      {item.schemeBase &&
                                        item.rate !== null &&
                                        item.effectiveRate !== item.rate && (
                                          <div className="text-[10px] text-slate-400 line-through">
                                            {formatINR(item.rate)}
                                          </div>
                                        )}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">
                                      {item.discountPct ?? 0}% / {item.gstPct ?? 0}%
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">
                                      {item.lineAmount !== null ? (
                                        <span
                                          className={
                                            item.mathValid === false
                                              ? 'text-rose-700'
                                              : 'text-slate-900'
                                          }
                                        >
                                          {formatINR(item.lineAmount)}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">—</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:px-6 sm:py-3.5 sm:shadow-none">
          <div className="text-xs text-slate-500">
            {scanResult
              ? `${billCounts.saved} saved · ${billCounts.ready} ready · ${billCounts.review} need review`
              : 'Bills are never saved automatically without your review.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl sm:rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold sm:font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            {billCounts.ready > 0 && (
              <button
                type="button"
                disabled={isSavingAll}
                onClick={() => void saveAllReady()}
                className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-lg bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {isSavingAll
                  ? 'Saving Ready Bills...'
                  : `Save All Ready (${billCounts.ready})`}
              </button>
            )}
          </div>
        </div>
      </div>

      {isCameraOpen && (
        <CameraCaptureModal
          onClose={() => setIsCameraOpen(false)}
          onCaptureAndScan={(file) => {
            setIsCameraOpen(false);
            handleFilePicked(file, true);
          }}
          onFallbackToFilePicker={() => fileInputRef.current?.click()}
        />
      )}
    </div>
  );
}

function SummaryPill({
  label,
  value,
  tone = 'slate',
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'emerald' | 'amber';
}) {
  const cls =
    tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
        : 'border-slate-200 bg-white text-slate-900';
  return (
    <div className={`rounded-xl border px-3 py-2 ${cls}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
        {label}
      </div>
      <div className="text-sm font-bold tabular-nums">{value}</div>
    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: 'READY' | 'NEEDS_REVIEW' | 'DUPLICATE' | 'SAVED';
}) {
  if (status === 'SAVED') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
        <CheckCircle2 className="h-3 w-3" />
        Saved
      </span>
    );
  }
  if (status === 'READY') {
    return (
      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
        Ready
      </span>
    );
  }
  if (status === 'DUPLICATE') {
    return (
      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
        Duplicate
      </span>
    );
  }
  return (
    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
      Needs Review
    </span>
  );
}
