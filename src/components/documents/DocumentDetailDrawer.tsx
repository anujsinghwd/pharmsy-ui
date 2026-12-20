import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import {
  DOCUMENT_CATEGORY_LABELS,
  formatFileSize,
  getExpiryBadgeProps,
} from './documentConstants';
import type { BusinessDocument } from '../../types/pharmacy';

interface DocumentDetailDrawerProps {
  doc: BusinessDocument;
  canManage: boolean;
  canDelete: boolean;
  onClose: () => void;
  onEdit: (doc: BusinessDocument) => void;
  onDeleted: (message: string) => void;
}

export function DocumentDetailDrawer({
  doc,
  canManage,
  canDelete,
  onClose,
  onEdit,
  onDeleted,
}: DocumentDetailDrawerProps) {
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/documents/${doc.id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['document-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      onDeleted(`Document "${doc.title}" deleted.`);
    },
    onError: (err) => {
      setConfirmDelete(false);
      setDeleteError(
        err instanceof ApiError ? err.message : 'Unable to delete document.',
      );
    },
  });

  const badge = getExpiryBadgeProps(doc.expiryStatus, doc.daysRemaining);
  const isImage = doc.mimeType.startsWith('image/');

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 lg:backdrop-blur-[4px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-xl pt-safe pb-safe">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-slate-900">
                {doc.title}
              </h2>
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {DOCUMENT_CATEGORY_LABELS[doc.category]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* File preview */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {isImage ? (
              <div className="flex max-h-80 items-center justify-center bg-slate-100 p-2">
                <img
                  src={doc.cloudinaryUrl}
                  alt={doc.title}
                  className="max-h-76 w-auto rounded-lg object-contain shadow-xs"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="text-xs font-semibold text-slate-900">{doc.fileName}</div>
                <div className="text-[11px] text-slate-500">
                  PDF Document · {formatFileSize(doc.fileSizeBytes)}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <div className="truncate text-slate-600">
                <span className="font-medium text-slate-800">{doc.fileName}</span>{' '}
                · {formatFileSize(doc.fileSizeBytes)}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={doc.cloudinaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Open</span>
                </a>
                <a
                  href={doc.cloudinaryUrl}
                  download={doc.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
                >
                  <Download className="h-3 w-3" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          </div>

          {/* Metadata grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <DetailTile
              label="Document / License #"
              value={doc.documentNumber ?? '—'}
              mono
            />
            <DetailTile
              label="Issuing Authority"
              value={doc.issuingAuthority ?? '—'}
            />
            <DetailTile label="Holder / Licensee" value={doc.holderName ?? '—'} />
            <DetailTile
              label="Reminder Window"
              value={doc.expiryDate ? `${doc.reminderDays} days before expiry` : 'Not applicable'}
            />
            <DetailTile
              label="Issue Date"
              value={doc.issueDate ? formatShortDate(doc.issueDate) : '—'}
            />
            <DetailTile
              label="Expiry Date"
              value={doc.expiryDate ? formatShortDate(doc.expiryDate) : 'No expiry'}
              highlight={doc.expiryStatus === 'EXPIRED' || doc.expiryStatus === 'EXPIRING_SOON'}
            />
            <DetailTile
              label="Uploaded By"
              value={`${doc.uploadedBy.fullName} (@${doc.uploadedBy.username})`}
            />
            <DetailTile
              label="Last Updated"
              value={formatShortDate(doc.updatedAt)}
            />
          </div>

          {doc.notes && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-semibold text-slate-700">Notes</div>
              <p className="mt-1 whitespace-pre-wrap text-slate-600">{doc.notes}</p>
            </div>
          )}

          {deleteError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}
        </div>

        {(canManage || canDelete) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <div>
              {canDelete && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}

              {canDelete && confirmDelete && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-rose-700">
                    Delete document?
                  </span>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate()}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleteMutation.isPending ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => onEdit(doc)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit / Renew</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DetailTile({
  label,
  value,
  mono,
  highlight,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        highlight
          ? 'border-amber-200 bg-amber-50/70'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="text-[11px] text-slate-500">{label}</div>
      <div
        className={`mt-0.5 font-semibold text-slate-900 break-words ${
          mono ? 'font-mono' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}
