import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  UploadCloud,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { AppLoader } from '../common/AppLoader';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_CATEGORY_OPTIONS,
  MAX_DOCUMENT_BYTES,
  formatFileSize,
} from './documentConstants';
import type { BusinessDocument, DocumentCategory } from '../../types/pharmacy';

interface DocumentFormModalProps {
  editingDoc?: BusinessDocument;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface SelectedFileState {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileBase64: string;
  previewUrl: string | null;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file contents'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read selected file'));
    reader.readAsDataURL(file);
  });
}

function inferTitleFromFileName(name: string): string {
  const withoutExt = name.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function DocumentFormModal({
  editingDoc,
  onClose,
  onSaved,
}: DocumentFormModalProps) {
  const isEdit = Boolean(editingDoc);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState(editingDoc?.title ?? '');
  const [category, setCategory] = useState<DocumentCategory>(
    editingDoc?.category ?? 'DRUG_LICENSE_20',
  );
  const [documentNumber, setDocumentNumber] = useState(
    editingDoc?.documentNumber ?? '',
  );
  const [issuingAuthority, setIssuingAuthority] = useState(
    editingDoc?.issuingAuthority ?? '',
  );
  const [holderName, setHolderName] = useState(editingDoc?.holderName ?? '');
  const [issueDate, setIssueDate] = useState(editingDoc?.issueDate ?? '');
  const [expiryDate, setExpiryDate] = useState(editingDoc?.expiryDate ?? '');
  const [hasExpiry, setHasExpiry] = useState(
    editingDoc ? Boolean(editingDoc.expiryDate) : true,
  );
  const [reminderDays, setReminderDays] = useState(
    String(editingDoc?.reminderDays ?? 30),
  );
  const [notes, setNotes] = useState(editingDoc?.notes ?? '');

  const [selectedFile, setSelectedFile] = useState<SelectedFileState | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!isEdit && !selectedFile) {
        throw new Error('Please choose a document file (max 5 MB) to upload.');
      }
      const normalizedExpiry = hasExpiry && expiryDate.trim() ? expiryDate.trim() : null;
      if (issueDate.trim() && normalizedExpiry && normalizedExpiry < issueDate.trim()) {
        throw new Error('Expiry date cannot be earlier than issue date.');
      }

      const payload: Record<string, unknown> = {
        title: title.trim(),
        category,
        documentNumber: documentNumber.trim() || null,
        issuingAuthority: issuingAuthority.trim() || null,
        holderName: holderName.trim() || null,
        issueDate: issueDate.trim() || null,
        expiryDate: normalizedExpiry,
        reminderDays: Math.min(365, Math.max(1, Number(reminderDays) || 30)),
        notes: notes.trim() || null,
      };

      if (selectedFile) {
        payload.fileName = selectedFile.fileName;
        payload.mimeType = selectedFile.mimeType;
        payload.fileBase64 = selectedFile.fileBase64;
      }

      if (isEdit && editingDoc) {
        return apiFetch<BusinessDocument>(`/documents/${editingDoc.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }

      return apiFetch<BusinessDocument>('/documents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (doc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['document-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      onSaved(
        isEdit
          ? `Document "${doc.title}" updated.`
          : `Document "${doc.title}" uploaded to Cloudinary.`,
      );
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save document.',
      );
    },
  });

  async function handlePickedFile(file: File | undefined) {
    setFileError(null);
    setFormError(null);
    if (!file) return;

    if (
      !ALLOWED_DOCUMENT_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number],
      )
    ) {
      setFileError(
        'Unsupported file type. Upload a PDF, JPG, PNG, or WebP document.',
      );
      return;
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      setFileError(
        `File size is ${formatFileSize(file.size)}. Documents must be 5 MB or smaller.`,
      );
      return;
    }

    if (file.size === 0) {
      setFileError('Selected file is empty.');
      return;
    }

    try {
      const dataUrl = await readFileAsBase64(file);
      setSelectedFile({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        fileBase64: dataUrl,
        previewUrl: file.type.startsWith('image/') ? dataUrl : null,
      });
      if (!title.trim()) {
        setTitle(inferTitleFromFileName(file.name));
      }
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Unable to process selected file.',
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    saveMutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {isEdit ? 'Edit / Renew Business Document' : 'Upload Business Document'}
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              PDF, JPG, PNG, or WebP · Max size 5 MB · Stored in your Cloudinary vault
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-4 space-y-4 sm:px-6 sm:py-5">
            {/* File Dropzone */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Document File {isEdit ? '(optional — upload to replace scan)' : '* (Max 5 MB)'}
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  void handlePickedFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handlePickedFile(e.dataTransfer.files?.[0]);
                }}
                className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors ${
                  dragActive
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-teal-500 hover:bg-teal-50/30'
                }`}
              >
                {selectedFile ? (
                  <div className="flex w-full items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      {selectedFile.previewUrl ? (
                        <img
                          src={selectedFile.previewUrl}
                          alt={selectedFile.fileName}
                          className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                          <FileText className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {selectedFile.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatFileSize(selectedFile.fileSizeBytes)} · Ready to upload
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700">
                      Change
                    </span>
                  </div>
                ) : (
                  <>
                    <UploadCloud className="h-6 w-6 text-teal-700" />
                    <div className="mt-1.5 text-xs font-semibold text-slate-800">
                      {isEdit && editingDoc
                        ? `Current file: ${editingDoc.fileName} (${formatFileSize(editingDoc.fileSizeBytes)})`
                        : 'Click to select or drag & drop document'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Supports PDF, JPG, PNG, WebP up to 5 MB
                    </div>
                  </>
                )}
              </div>

              {fileError && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}
            </div>

            {/* Category & Title */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="doc-category"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Document Category *
                </label>
                <select
                  id="doc-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {DOCUMENT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="doc-title"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Document Title *
                </label>
                <input
                  id="doc-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Retail Drug License Form 20"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-number"
                  className="block text-xs font-semibold text-slate-700"
                >
                  License / Document Number
                </label>
                <input
                  id="doc-number"
                  type="text"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="e.g. DL-KA-BLR-2026-104"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-authority"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Issuing Authority
                </label>
                <input
                  id="doc-authority"
                  type="text"
                  value={issuingAuthority}
                  onChange={(e) => setIssuingAuthority(e.target.value)}
                  placeholder="e.g. Drugs Control Department"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-holder"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Holder / Licensee Name
                </label>
                <input
                  id="doc-holder"
                  type="text"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  placeholder="Pharmacist or store entity name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-issue-date"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Issue Date
                </label>
                <input
                  id="doc-issue-date"
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Expiry tracking section */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Expiry &amp; Renewal Tracking
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Track when this license or certificate expires and get reminded beforehand.
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasExpiry}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setHasExpiry(next);
                      if (!next) setExpiryDate('');
                    }}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>Has expiry date</span>
                </label>
              </div>

              {hasExpiry && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="doc-expiry-date"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Expiry Date
                    </label>
                    <input
                      id="doc-expiry-date"
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="doc-reminder-days"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Remind Before Expiry (days)
                    </label>
                    <select
                      id="doc-reminder-days"
                      value={reminderDays}
                      onChange={(e) => setReminderDays(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="7">7 days before</option>
                      <option value="15">15 days before</option>
                      <option value="30">30 days before (Default)</option>
                      <option value="60">60 days before</option>
                      <option value="90">90 days before</option>
                      <option value="180">180 days before</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="doc-notes"
                className="block text-xs font-semibold text-slate-700"
              >
                Notes / Remarks
              </label>
              <textarea
                id="doc-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional renewal instructions, inspector remarks, or fee details..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex shrink-0 items-center gap-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:justify-between sm:px-6 sm:py-4 sm:shadow-none">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
              Max 5 MB · PDF / Image
            </span>
            <div className="flex flex-1 items-center gap-2.5 sm:flex-none sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saveMutation.isPending}
                className="flex-1 sm:flex-none rounded-xl sm:rounded-lg border border-slate-300 bg-white px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="flex-[2] sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
              >
                {saveMutation.isPending ? (
                  <>
                    <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                    <span>{isEdit ? 'Saving...' : 'Uploading...'}</span>
                  </>
                ) : (
                  <span>{isEdit ? 'Save Changes' : 'Upload Document'}</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
