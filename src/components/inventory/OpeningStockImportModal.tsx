import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { downloadExcelCsv } from '../../lib/export';
import { formatINR } from '../../lib/format';
import type { OpeningStockImportResponse } from '../../types/pharmacy';

interface OpeningStockImportModalProps {
  onClose: () => void;
  onImported: (message: string) => void;
}

type FieldKey =
  | 'medicineCode'
  | 'medicineName'
  | 'batchNumber'
  | 'expiryDate'
  | 'unit'
  | 'qty'
  | 'purchasePrice'
  | 'mrp'
  | 'sellingPrice'
  | 'mfgDate';

interface FieldSpec {
  key: FieldKey;
  label: string;
  required?: boolean;
  aliases: string[];
}

const FIELD_SPECS: FieldSpec[] = [
  { key: 'medicineCode', label: 'Medicine Code', aliases: ['medicinecode', 'code', 'medcode', 'sku', 'itemcode'] },
  { key: 'medicineName', label: 'Medicine Name', aliases: ['medicinename', 'name', 'itemname', 'productname'] },
  { key: 'batchNumber', label: 'Batch # (Optional)', aliases: ['batchnumber', 'batch', 'batchno', 'lot'] },
  { key: 'expiryDate', label: 'Expiry Date', required: true, aliases: ['expirydate', 'expiry', 'exp', 'expdate'] },
  { key: 'unit', label: 'Unit (Pack/Base)', aliases: ['unit', 'uom', 'saleunit', 'sellingunit'] },
  { key: 'qty', label: 'Quantity', required: true, aliases: ['qty', 'quantity', 'stock', 'openingqty', 'openingstock'] },
  { key: 'purchasePrice', label: 'Cost / Buy Price (₹)', aliases: ['purchaseprice', 'costprice', 'buyprice', 'ptr', 'cost', 'rate'] },
  { key: 'mrp', label: 'MRP (₹)', aliases: ['mrp', 'maxretailprice'] },
  { key: 'sellingPrice', label: 'Selling Price (₹)', aliases: ['sellingprice', 'saleprice', 'sp'] },
  { key: 'mfgDate', label: 'Mfg Date (Optional)', aliases: ['mfgdate', 'mfg', 'manufacturingdate'] },
];

const TEMPLATE_HEADERS = FIELD_SPECS.map((f) => f.key);
const TEMPLATE_SAMPLES: Array<Array<string | number>> = [
  ['TAB-001', 'Dolo 650mg Tablet', 'OPN-DL-01', '2028-03-31', 'Strip', 25, 24, 33.6, 31.5, '2026-04-01'],
  ['SYR-001', 'Benadryl Cough Formula Syrup 150ml', 'OPN-BN-01', '2027-11-30', 'Bottle', 12, 92, 138, 128, '2026-02-01'],
  ['TAB-001', 'Dolo 650mg Tablet', 'OPN-DL-LOOSE', '2027-08-31', 'Tablet', 8, 24, 33.6, 31.5, ''],
];

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function autoMapHeaders(headers: string[]): Record<FieldKey, string> {
  const mapping = {} as Record<FieldKey, string>;
  const normalized = headers.map((h) => ({ raw: h, key: normalizeHeader(h) }));
  for (const spec of FIELD_SPECS) {
    const match = normalized.find(
      (n) => n.key === normalizeHeader(spec.key) || spec.aliases.includes(n.key),
    );
    mapping[spec.key] = match?.raw ?? '';
  }
  return mapping;
}

export function OpeningStockImportModal({
  onClose,
  onImported,
}: OpeningStockImportModalProps) {
  const queryClient = useQueryClient();

  const [step, setStep] = useState<'upload' | 'map' | 'preview'>('upload');
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>(
    () => ({}) as Record<FieldKey, string>,
  );
  const [onExistingBatch, setOnExistingBatch] = useState<'SKIP' | 'ADD'>('SKIP');
  const [notes, setNotes] = useState('Opening stock Excel/CSV import');
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<OpeningStockImportResponse | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'valid' | 'duplicate' | 'error'>('all');

  function handleDownloadTemplate() {
    downloadExcelCsv('meddesk-opening-stock-template.csv', TEMPLATE_HEADERS, TEMPLATE_SAMPLES);
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setParseError(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setParseError('The uploaded file contains no worksheets.');
        return;
      }
      const ws = workbook.Sheets[firstSheet]!;
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: true,
      });
      if (jsonRows.length === 0) {
        setParseError('No data rows found. Make sure row 1 has headers and row 2+ has stock items.');
        return;
      }
      if (jsonRows.length > 2000) {
        setParseError('Maximum 2,000 rows allowed per import. Please split into smaller files.');
        return;
      }
      const detectedHeaders = Object.keys(jsonRows[0]!);
      setFileName(file.name);
      setHeaders(detectedHeaders);
      setRawRows(jsonRows);
      setMapping(autoMapHeaders(detectedHeaders));
      setStep('map');
    } catch {
      setParseError('Could not read file. Upload a valid .xlsx, .xls, or .csv spreadsheet.');
    }
  }

  function buildMappedRows() {
    return rawRows.map((raw) => {
      const row: Record<string, unknown> = {};
      for (const spec of FIELD_SPECS) {
        const col = mapping[spec.key];
        if (col && raw[col] !== undefined && raw[col] !== '') {
          row[spec.key] = raw[col];
        }
      }
      return row;
    });
  }

  const validateMutation = useMutation({
    mutationFn: () =>
      apiFetch<OpeningStockImportResponse>('/inventory/opening-stock/import', {
        method: 'POST',
        body: JSON.stringify({
          dryRun: true,
          onExistingBatch,
          notes: notes.trim() || undefined,
          rows: buildMappedRows(),
        }),
      }),
    onSuccess: (res) => {
      setPreview(res);
      setPreviewFilter('all');
      setStep('preview');
    },
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiFetch<OpeningStockImportResponse>('/inventory/opening-stock/import', {
        method: 'POST',
        body: JSON.stringify({
          dryRun: false,
          onExistingBatch,
          notes: notes.trim() || undefined,
          rows: buildMappedRows(),
        }),
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onImported(
        `Imported opening stock ${res.referenceNo ?? ''}: ${res.createdBatches ?? 0} created, ${res.updatedBatches ?? 0} updated, ${res.skippedCount ?? 0} skipped (${formatINR(res.totalValueAdded)}).`,
      );
      onClose();
    },
  });

  const missingRequiredMapping =
    (!mapping.medicineCode && !mapping.medicineName) ||
    !mapping.expiryDate ||
    !mapping.qty;

  const filteredPreviewRows = useMemo(() => {
    const rows = preview?.rows ?? [];
    if (previewFilter === 'all') return rows;
    return rows.filter((r) => r.status === previewFilter);
  }, [preview, previewFilter]);

  const committableCount =
    (preview?.validCount ?? 0);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              Import Opening Stock (Excel / CSV)
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Bulk-load existing shelf stock with validation preview — no supplier bills or payables created.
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

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          {/* Step indicators */}
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {(['upload', 'map', 'preview'] as const).map((s, idx) => {
              const active = step === s;
              const done =
                (s === 'upload' && (step === 'map' || step === 'preview')) ||
                (s === 'map' && step === 'preview');
              return (
                <div key={s} className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-teal-700 text-white'
                        : done
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className={active ? 'text-slate-900' : 'text-slate-500'}>
                    {s === 'upload' ? 'Upload File' : s === 'map' ? 'Map Columns' : 'Preview & Import'}
                  </span>
                  {idx < 2 && <span className="text-slate-300">→</span>}
                </div>
              );
            })}
          </div>

          {step === 'upload' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    1. Download Opening Stock Template
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Ensure medicines already exist in Medicine Master (matched by <code>medicineCode</code> or <code>medicineName</code>). Dates support <code>YYYY-MM-DD</code>, <code>DD/MM/YYYY</code>, or <code>MM/YYYY</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV Template
                </button>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center transition hover:border-teal-500 hover:bg-teal-50/30">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                  <Upload className="h-6 w-6" />
                </span>
                <div className="text-sm font-semibold text-slate-800">
                  Click to upload Excel (.xlsx, .xls) or CSV file
                </div>
                <div className="text-xs text-slate-500">
                  Up to 2,000 rows per import · Batch # optional (auto-generated if blank)
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>

              {parseError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {parseError}
                </div>
              )}
            </div>
          )}

          {step === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 truncate">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal-700" />
                  {fileName} · {rawRows.length} rows detected
                </span>
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="text-teal-700 font-semibold hover:underline"
                >
                  Change file
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    If Batch Already Exists
                  </label>
                  <select
                    value={onExistingBatch}
                    onChange={(e) => setOnExistingBatch(e.target.value as 'SKIP' | 'ADD')}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="SKIP">Skip duplicate batches (recommended)</option>
                    <option value="ADD">Add qty to existing batch</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Reference Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FIELD_SPECS.map((spec) => (
                  <div
                    key={spec.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-700 shrink-0">
                      {spec.label}
                      {spec.required && <span className="text-rose-600"> *</span>}
                    </span>
                    <select
                      value={mapping[spec.key] ?? ''}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [spec.key]: e.target.value }))
                      }
                      className="w-40 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">— Ignore —</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {missingRequiredMapping && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Map at least <strong>Medicine Code</strong> (or <strong>Medicine Name</strong>), <strong>Expiry Date</strong>, and <strong>Quantity</strong> to continue.
                </div>
              )}

              {validateMutation.isError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {validateMutation.error instanceof ApiError
                    ? validateMutation.error.message
                    : 'Validation failed'}
                </div>
              )}
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Total</div>
                  <div className="text-lg font-bold tabular-nums text-slate-900">{preview.totalRows}</div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-emerald-700">Ready</div>
                  <div className="text-lg font-bold tabular-nums text-emerald-800">{preview.validCount}</div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-amber-700">Duplicates</div>
                  <div className="text-lg font-bold tabular-nums text-amber-800">{preview.duplicateCount}</div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-rose-700">Errors</div>
                  <div className="text-lg font-bold tabular-nums text-rose-800">{preview.errorCount}</div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl border border-teal-200 bg-teal-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-teal-700">Est. Value</div>
                  <div className="text-sm font-bold tabular-nums text-teal-900">
                    {formatINR(preview.totalValueAdded)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', 'valid', 'duplicate', 'error'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPreviewFilter(f)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize ${
                      previewFilter === f
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="overflow-auto max-h-72 rounded-xl border border-slate-200">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2">Row</th>
                      <th className="px-2.5 py-2">Status</th>
                      <th className="px-2.5 py-2">Medicine</th>
                      <th className="px-2.5 py-2">Batch / Exp</th>
                      <th className="px-2.5 py-2 text-right">Qty</th>
                      <th className="px-2.5 py-2 text-right">Value</th>
                      <th className="px-2.5 py-2">Notes / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewRows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">#{row.rowNumber}</td>
                        <td className="px-2.5 py-1.5">
                          {row.status === 'valid' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" /> Valid
                            </span>
                          ) : row.status === 'duplicate' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> Duplicate
                            </span>
                          ) : (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                              Error
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="font-medium text-slate-900">
                            {row.medicineName || '—'}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {row.medicineCode || ''}
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
                          {row.batchNumber}
                          <div className="text-[10px] text-slate-400">{row.expiryDate ?? '—'}</div>
                        </td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                          {row.qty ?? '—'} {row.unitLabel ?? ''}
                        </td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">
                          {formatINR(row.stockValue)}
                        </td>
                        <td className="px-2.5 py-1.5 text-[11px] text-slate-600">
                          {row.errors.join('; ') || 'Ready'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {commitMutation.isError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {commitMutation.error instanceof ApiError
                    ? commitMutation.error.message
                    : 'Import failed'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:px-6 sm:py-4 sm:shadow-none">
          <div>
            {step !== 'upload' && (
              <button
                type="button"
                onClick={() => setStep(step === 'preview' ? 'map' : 'upload')}
                className="inline-flex items-center gap-1 rounded-xl sm:rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl sm:rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            {step === 'map' && (
              <button
                type="button"
                disabled={missingRequiredMapping || validateMutation.isPending}
                onClick={() => validateMutation.mutate()}
                className="rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
              >
                {validateMutation.isPending ? 'Validating...' : 'Validate & Preview'}
              </button>
            )}
            {step === 'preview' && (
              <button
                type="button"
                disabled={committableCount === 0 || commitMutation.isPending}
                onClick={() => commitMutation.mutate()}
                className="rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
              >
                {commitMutation.isPending
                  ? 'Importing...'
                  : `Import ${committableCount} Valid Rows`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
