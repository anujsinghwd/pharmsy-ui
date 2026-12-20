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
import type {
  MedicineBulkImportCommitResponse,
  MedicineBulkImportDryRunResponse,
} from '../../types/pharmacy';

interface MedicineImportModalProps {
  onClose: () => void;
  onImported: (message: string) => void;
}

type FieldKey =
  | 'code'
  | 'name'
  | 'brandName'
  | 'genericSalt'
  | 'strength'
  | 'manufacturer'
  | 'category'
  | 'dosageForm'
  | 'packing'
  | 'baseUnit'
  | 'sellingUnit'
  | 'conversionFactor'
  | 'hsn'
  | 'gstRate'
  | 'mrp'
  | 'defaultPurchasePrice'
  | 'defaultSellingPrice'
  | 'barcode'
  | 'scheduleClass'
  | 'minStockLevel';

interface FieldSpec {
  key: FieldKey;
  label: string;
  required?: boolean;
  aliases: string[];
}

const FIELD_SPECS: FieldSpec[] = [
  { key: 'code', label: 'Medicine Code', required: true, aliases: ['code', 'medcode', 'medicinecode', 'sku', 'itemcode'] },
  { key: 'name', label: 'Medicine Name', required: true, aliases: ['name', 'medicinename', 'itemname', 'productname', 'title'] },
  { key: 'brandName', label: 'Brand Name', aliases: ['brandname', 'brand'] },
  { key: 'genericSalt', label: 'Generic Salt', aliases: ['genericsalt', 'salt', 'composition', 'generic'] },
  { key: 'strength', label: 'Strength', aliases: ['strength', 'power', 'dose'] },
  { key: 'manufacturer', label: 'Manufacturer', aliases: ['manufacturer', 'company', 'mfg', 'maker'] },
  { key: 'category', label: 'Category', aliases: ['category', 'therapeuticcategory', 'group'] },
  { key: 'dosageForm', label: 'Dosage Form', aliases: ['dosageform', 'form', 'type', 'dosage'] },
  { key: 'packing', label: 'Packing', aliases: ['packing', 'pack', 'packsize'] },
  { key: 'baseUnit', label: 'Base Unit', aliases: ['baseunit', 'looseunit', 'unit'] },
  { key: 'sellingUnit', label: 'Selling Unit', aliases: ['sellingunit', 'saleunit', 'packunit'] },
  { key: 'conversionFactor', label: 'Conversion Factor', aliases: ['conversionfactor', 'conversion', 'unitsperpack', 'factor'] },
  { key: 'hsn', label: 'HSN Code', aliases: ['hsn', 'hsncode'] },
  { key: 'gstRate', label: 'GST %', aliases: ['gstrate', 'gst', 'taxrate', 'gstpercent'] },
  { key: 'mrp', label: 'MRP (₹)', required: true, aliases: ['mrp', 'maxretailprice'] },
  { key: 'defaultPurchasePrice', label: 'Purchase Price (₹)', required: true, aliases: ['defaultpurchaseprice', 'purchaseprice', 'buyprice', 'costprice', 'ptr'] },
  { key: 'defaultSellingPrice', label: 'Selling Price (₹)', required: true, aliases: ['defaultsellingprice', 'sellingprice', 'saleprice', 'rate'] },
  { key: 'barcode', label: 'Barcode', aliases: ['barcode', 'ean', 'upc'] },
  { key: 'scheduleClass', label: 'Schedule Class', aliases: ['scheduleclass', 'schedule'] },
  { key: 'minStockLevel', label: 'Min Stock Level', aliases: ['minstocklevel', 'minstock', 'reorderlevel'] },
];

const TEMPLATE_HEADERS = FIELD_SPECS.map((f) => f.key);
const TEMPLATE_SAMPLE_ROWS: Array<Array<string | number>> = [
  [
    'TAB-101',
    'Dolo 650mg Tablet',
    'Dolo',
    'Paracetamol',
    '650mg',
    'Micro Labs',
    'Analgesic / Antipyretic',
    'Tablet',
    '15 Tabs / Strip',
    'Tablet',
    'Strip',
    15,
    '3004',
    12,
    33.6,
    24,
    31.5,
    '8901234590011',
    'OTC',
    45,
  ],
  [
    'SYR-101',
    'Benadryl Cough Syrup 150ml',
    'Benadryl',
    'Diphenhydramine + Ammonium Chloride',
    '150ml',
    'JNTL Consumer Health',
    'Respiratory',
    'Syrup',
    '150ml Bottle',
    'Bottle',
    'Bottle',
    1,
    '3004',
    12,
    148,
    106,
    140,
    '8901234590022',
    'Schedule H',
    12,
  ],
  [
    'INJ-101',
    'Monocef 1g Injection',
    'Monocef',
    'Ceftriaxone',
    '1g IV/IM',
    'Aristo Pharmaceuticals',
    'Antibiotic',
    'Injection',
    '1 Vial + WFI',
    'Vial',
    'Vial',
    1,
    '3004',
    12,
    69,
    46,
    64,
    '8901234590033',
    'Schedule H1',
    15,
  ],
];

type WizardStep = 'upload' | 'map' | 'preview' | 'summary';
type PreviewFilter = 'ALL' | 'VALID' | 'ERRORS';

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function autoMapColumns(headers: string[]): Partial<Record<FieldKey, string>> {
  const byNormalized = new Map<string, string>();
  headers.forEach((h) => {
    const norm = normalizeHeader(h);
    if (norm && !byNormalized.has(norm)) {
      byNormalized.set(norm, h);
    }
  });

  const mapping: Partial<Record<FieldKey, string>> = {};
  for (const field of FIELD_SPECS) {
    for (const alias of field.aliases) {
      const match = byNormalized.get(alias);
      if (match) {
        mapping[field.key] = match;
        break;
      }
    }
  }
  return mapping;
}

export function MedicineImportModal({ onClose, onImported }: MedicineImportModalProps) {
  const queryClient = useQueryClient();

  const [step, setStep] = useState<WizardStep>('upload');
  const [fileName, setFileName] = useState('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [mapping, setMapping] = useState<Partial<Record<FieldKey, string>>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] =
    useState<MedicineBulkImportDryRunResponse | null>(null);
  const [commitResult, setCommitResult] =
    useState<MedicineBulkImportCommitResponse | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('ALL');

  const requiredUnmapped = useMemo(
    () => FIELD_SPECS.filter((f) => f.required && !mapping[f.key]),
    [mapping],
  );

  function loadSheet(wb: XLSX.WorkBook, sheetName: string) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) {
      setParseError(`Sheet "${sheetName}" could not be read.`);
      return;
    }

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    if (matrix.length < 2) {
      setParseError(
        'Spreadsheet must contain a header row and at least one medicine data row.',
      );
      return;
    }

    const rawHeaderRow = (matrix[0] ?? []).map((cell, idx) => {
      const text = String(cell ?? '').trim();
      return text || `Column ${idx + 1}`;
    });

    const dataRows: Array<Record<string, unknown>> = [];
    for (let r = 1; r < matrix.length; r += 1) {
      const rowValues = matrix[r] ?? [];
      const rowObj: Record<string, unknown> = {};
      let hasValue = false;
      rawHeaderRow.forEach((colHeader, idx) => {
        const cell = rowValues[idx];
        const trimmed = typeof cell === 'string' ? cell.trim() : cell;
        if (trimmed !== undefined && trimmed !== null && trimmed !== '') {
          hasValue = true;
          rowObj[colHeader] = trimmed;
        }
      });
      if (hasValue) dataRows.push(rowObj);
    }

    if (dataRows.length === 0) {
      setParseError('No non-empty medicine rows were found below the header row.');
      return;
    }

    if (dataRows.length > 2000) {
      setParseError(
        `File has ${dataRows.length} rows. Please split imports into batches of up to 2,000 rows.`,
      );
      return;
    }

    setParseError(null);
    setSelectedSheet(sheetName);
    setHeaders(rawHeaderRow);
    setRawRows(dataRows);
    setMapping(autoMapColumns(rawHeaderRow));
    setDryRunResult(null);
    setStep('map');
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setParseError(null);
    setCommitResult(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames.length) {
        setParseError('The uploaded workbook does not contain any sheets.');
        return;
      }
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      loadSheet(wb, wb.SheetNames[0]!);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `Unable to parse file: ${err.message}`
          : 'Unable to parse spreadsheet file',
      );
    }
  }

  function handleDownloadXlsxTemplate() {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_SAMPLE_ROWS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Medicines');
    XLSX.writeFile(wb, 'meddesk-medicine-import-template.xlsx');
  }

  function handleDownloadCsvTemplate() {
    downloadExcelCsv(
      'meddesk-medicine-import-template.csv',
      TEMPLATE_HEADERS,
      TEMPLATE_SAMPLE_ROWS,
    );
  }

  function buildMappedPayload(): Array<Record<string, unknown>> {
    return rawRows.map((raw) => {
      const mapped: Record<string, unknown> = {};
      for (const spec of FIELD_SPECS) {
        const colName = mapping[spec.key];
        if (!colName) continue;
        const val = raw[colName];
        if (val !== undefined && val !== null && val !== '') {
          mapped[spec.key] = val;
        }
      }
      return mapped;
    });
  }

  const dryRunMutation = useMutation({
    mutationFn: () =>
      apiFetch<MedicineBulkImportDryRunResponse>('/medicines/import', {
        method: 'POST',
        body: JSON.stringify({
          dryRun: true,
          rows: buildMappedPayload(),
        }),
      }),
    onSuccess: (res) => {
      setDryRunResult(res);
      setPreviewFilter('ALL');
      setStep('preview');
    },
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiFetch<MedicineBulkImportCommitResponse>('/medicines/import', {
        method: 'POST',
        body: JSON.stringify({
          dryRun: false,
          rows: buildMappedPayload(),
        }),
      }),
    onSuccess: async (res) => {
      setCommitResult(res);
      setStep('summary');
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['pos-medicines'] });
    },
  });

  const filteredPreviewRows = useMemo(() => {
    if (!dryRunResult) return [];
    if (previewFilter === 'VALID') {
      return dryRunResult.previewRows.filter((r) => r.status === 'VALID');
    }
    if (previewFilter === 'ERRORS') {
      return dryRunResult.previewRows.filter((r) => r.status !== 'VALID');
    }
    return dryRunResult.previewRows;
  }, [dryRunResult, previewFilter]);

  function handleDownloadErrorReport(
    errors: MedicineBulkImportDryRunResponse['errors'],
  ) {
    downloadExcelCsv(
      'medicine-import-errors.csv',
      ['Row #', 'Issue Type', 'Code', 'Name', 'Error Reason'],
      errors.map((e) => [e.rowIndex, e.type, e.code, e.name, e.reason]),
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-teal-700 shrink-0" />
              <span className="truncate">Import Medicine Catalogue (Excel / CSV)</span>
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Upload spreadsheet, map columns, validate fields &amp; duplicates, preview rows, and import.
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

        {/* Stepper bar */}
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto no-scrollbar border-b border-slate-100 bg-slate-50 px-4 sm:px-6 py-2 text-[11px] font-semibold">
          {(
            [
              { id: 'upload', label: '1. Upload & Template' },
              { id: 'map', label: '2. Map Columns' },
              { id: 'preview', label: '3. Validate & Preview' },
              { id: 'summary', label: '4. Import Summary' },
            ] as const
          ).map((s) => (
            <span
              key={s.id}
              className={`shrink-0 rounded-full px-2.5 py-1 ${
                step === s.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-500'
              }`}
            >
              {s.label}
            </span>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {parseError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {step === 'upload' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-teal-900">
                    Download Import Template
                  </div>
                  <p className="mt-0.5 text-[11px] text-teal-800">
                    Includes all supported columns with sample Tablet, Syrup, and Injection rows.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadXlsxTemplate}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Excel (.xlsx) Template
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV Template
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center transition hover:border-teal-600 hover:bg-teal-50/30">
                <Upload className="h-8 w-8 text-teal-700" />
                <span className="mt-2 text-sm font-semibold text-slate-900">
                  Choose an Excel (.xlsx, .xls) or CSV (.csv) file
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Supports up to 2,000 medicines per upload. Existing duplicate codes, names, or barcodes will be flagged automatically.
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileSelect(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}

          {step === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{fileName}</span>{' '}
                  <span className="text-slate-500">· {rawRows.length} data row(s) detected</span>
                </div>
                {sheetNames.length > 1 && workbook && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600 font-medium">Sheet:</span>
                    <select
                      value={selectedSheet}
                      onChange={(e) => loadSheet(workbook, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    >
                      {sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {requiredUnmapped.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Required fields missing column mapping:{' '}
                  <strong>{requiredUnmapped.map((f) => f.label).join(', ')}</strong>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {FIELD_SPECS.map((field) => {
                  const mappedCol = mapping[field.key] ?? '';
                  const sampleVal =
                    mappedCol && rawRows[0] ? rawRows[0][mappedCol] : undefined;
                  return (
                    <div
                      key={field.key}
                      className={`rounded-xl border p-2.5 text-xs ${
                        field.required && !mappedCol
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <label className="block font-semibold text-slate-800">
                        {field.label}
                        {field.required && <span className="ml-0.5 text-rose-600">*</span>}
                      </label>
                      <select
                        value={mappedCol}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [field.key]: e.target.value || undefined,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                      >
                        <option value="">-- Not Mapped --</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1 truncate text-[11px] text-slate-400">
                        Sample: {sampleVal !== undefined ? String(sampleVal) : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {dryRunMutation.isError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {dryRunMutation.error instanceof ApiError
                    ? dryRunMutation.error.message
                    : 'Validation failed'}
                </div>
              )}
            </div>
          )}

          {step === 'preview' && dryRunResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-slate-500">Total Rows</div>
                  <div className="text-base font-bold text-slate-900">
                    {dryRunResult.totalRows}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <div className="text-emerald-800">Ready to Import</div>
                  <div className="text-base font-bold text-emerald-950">
                    {dryRunResult.validCount}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <div className="text-amber-800">Duplicates Skipped</div>
                  <div className="text-base font-bold text-amber-950">
                    {dryRunResult.duplicateCount}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                  <div className="text-rose-800">Invalid Rows</div>
                  <div className="text-base font-bold text-rose-950">
                    {dryRunResult.invalidCount}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      { id: 'ALL', label: `All (${dryRunResult.previewRows.length})` },
                      { id: 'VALID', label: `Valid (${dryRunResult.validCount})` },
                      { id: 'ERRORS', label: `Errors & Duplicates (${dryRunResult.errorCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPreviewFilter(f.id)}
                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                        previewFilter === f.id
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {dryRunResult.errors.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadErrorReport(dryRunResult.errors)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Error CSV ({dryRunResult.errors.length})
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Medicine</th>
                      <th className="px-3 py-2">Unit / Form</th>
                      <th className="px-3 py-2 text-right">MRP / Sell</th>
                      <th className="px-3 py-2">Validation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewRows.map((row) => (
                      <tr
                        key={row.rowIndex}
                        className={
                          row.status === 'INVALID'
                            ? 'bg-rose-50/50'
                            : row.status === 'DUPLICATE'
                              ? 'bg-amber-50/50'
                              : ''
                        }
                      >
                        <td className="px-3 py-1.5 font-mono text-slate-500">
                          {row.rowIndex}
                        </td>
                        <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                          {row.code}
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="font-medium text-slate-900">{row.name}</div>
                          {row.category && (
                            <div className="text-[11px] text-slate-500">{row.category}</div>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-slate-600">
                          1 {row.sellingUnit} = {row.conversionFactor} {row.baseUnit}s
                          {row.dosageForm ? ` · ${row.dosageForm}` : ''}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {row.mrp !== null ? formatINR(row.mrp) : '—'} /{' '}
                          {row.defaultSellingPrice !== null
                            ? formatINR(row.defaultSellingPrice)
                            : '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          {row.status === 'VALID' ? (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Valid
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  row.status === 'DUPLICATE'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {row.status}
                              </span>
                              {row.error && (
                                <div className="text-[11px] text-slate-700">{row.error}</div>
                              )}
                            </div>
                          )}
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

          {step === 'summary' && commitResult && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-950">
                    Import Complete
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-900">
                    Successfully imported <strong>{commitResult.importedCount}</strong> of{' '}
                    {commitResult.totalRows} rows into your medicine master.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-slate-500">Processed Rows</div>
                  <div className="text-base font-bold text-slate-900">
                    {commitResult.totalRows}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <div className="text-emerald-800">Imported</div>
                  <div className="text-base font-bold text-emerald-950">
                    {commitResult.importedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <div className="text-amber-800">Duplicates Skipped</div>
                  <div className="text-base font-bold text-amber-950">
                    {commitResult.duplicateCount}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                  <div className="text-rose-800">Invalid Rows Skipped</div>
                  <div className="text-base font-bold text-rose-950">
                    {commitResult.invalidCount}
                  </div>
                </div>
              </div>

              {commitResult.errors.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Skipped Rows &amp; Reasons ({commitResult.errors.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadErrorReport(commitResult.errors)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Error CSV
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                    {commitResult.errors.map((err) => (
                      <div key={`${err.rowIndex}-${err.code}`} className="px-3 py-2">
                        <span className="font-mono font-semibold text-slate-900">
                          Row {err.rowIndex} ({err.code || 'No Code'})
                        </span>{' '}
                        <span className="text-slate-500">[{err.type}]</span> —{' '}
                        <span className="text-rose-700">{err.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:bg-slate-50 sm:px-6 sm:py-3 sm:shadow-none">
          <div>
            {(step === 'map' || step === 'preview') && (
              <button
                type="button"
                onClick={() => setStep(step === 'preview' ? 'map' : 'upload')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step !== 'summary' ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onImported(
                    `Imported ${commitResult?.importedCount ?? 0} medicine(s) (${commitResult?.errorCount ?? 0} skipped).`,
                  );
                  onClose();
                }}
                className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Done
              </button>
            )}

            {step === 'map' && (
              <button
                type="button"
                disabled={requiredUnmapped.length > 0 || dryRunMutation.isPending}
                onClick={() => dryRunMutation.mutate()}
                className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {dryRunMutation.isPending
                  ? 'Validating...'
                  : 'Validate & Preview'}
              </button>
            )}

            {step === 'preview' && dryRunResult && (
              <button
                type="button"
                disabled={dryRunResult.validCount === 0 || commitMutation.isPending}
                onClick={() => commitMutation.mutate()}
                className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {commitMutation.isPending
                  ? 'Importing...'
                  : `Import ${dryRunResult.validCount} Valid Medicine(s)`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
