import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { AppLoader } from '../components/common/AppLoader';
import { PaginationControls } from '../components/common/PaginationControls';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import { DocumentFormModal } from '../components/documents/DocumentFormModal';
import { DocumentDetailDrawer } from '../components/documents/DocumentDetailDrawer';
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CATEGORY_OPTIONS,
  formatFileSize,
  getExpiryBadgeProps,
} from '../components/documents/documentConstants';
import type {
  BusinessDocument,
  BusinessDocumentsResponse,
  DocumentExpiryStatus,
  IntegrationsSummaryResponse,
} from '../types/pharmacy';

export function DocumentsPage() {
  const { user } = useAuth();
  const canManage =
    user?.role === 'OWNER' ||
    user?.role === 'PHARMACIST' ||
    user?.role === 'STOCK_MANAGER';
  const canDelete = user?.role === 'OWNER' || user?.role === 'PHARMACIST';

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<BusinessDocument | null>(null);
  const [viewingDoc, setViewingDoc] = useState<BusinessDocument | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const docsPage = useServerPagination(`${query}|${categoryFilter}|${statusFilter}`);

  const integrationsQuery = useQuery({
    queryKey: ['integrations-summary'],
    queryFn: () => apiFetch<IntegrationsSummaryResponse>('/integrations'),
  });

  const cloudinaryReady = Boolean(
    integrationsQuery.data?.cloudinary.isConfigured &&
      integrationsQuery.data?.cloudinary.isEnabled,
  );

  const { data: docsRes, isLoading } = useQuery({
    queryKey: ['documents', query, categoryFilter, statusFilter, docsPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(docsPage.page),
        pageSize: String(docsPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (statusFilter !== 'ALL') params.set('expiryStatus', statusFilter);
      return apiFetch<BusinessDocumentsResponse>(`/documents?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const documents = docsRes?.items ?? [];
  const summary = docsRes?.summary ?? {
    total: 0,
    expired: 0,
    expiringSoon: 0,
    valid: 0,
    noExpiry: 0,
  };
  const controlsProps = toPaginationControlsProps(docsRes, docsPage.setPage);

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      {/* Fixed Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Business Documents &amp; Licenses
          </h1>
          <p className="text-xs text-slate-500">
            Upload pharmacy licenses, pharmacist registrations, GST, and compliance certificates (max 5 MB) to track issue &amp; expiry dates.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={!cloudinaryReady}
            onClick={() => {
              setEditingDoc(null);
              setIsUploadOpen(true);
            }}
            title={
              cloudinaryReady
                ? 'Upload business or compliance document'
                : 'Connect and enable Cloudinary in Settings → Integrations first'
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Upload Document</span>
          </button>
        )}
      </div>

      {/* Cloudinary Integration Check Banner */}
      {!integrationsQuery.isLoading && !cloudinaryReady && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <span className="font-semibold">
                {integrationsQuery.data?.cloudinary.isConfigured
                  ? 'Cloudinary integration is disabled.'
                  : 'Cloudinary integration is not configured yet.'}
              </span>{' '}
              Configure and enable your Cloudinary account in Settings before uploading new documents.
            </div>
          </div>
          {user?.role === 'OWNER' && (
            <Link
              to="/settings?tab=integrations"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-900"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Configure Cloudinary</span>
            </Link>
          )}
        </div>
      )}

      {/* Summary Quick Filter Tiles */}
      <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
        <SummaryTile
          label="Total Documents"
          count={summary.total}
          active={statusFilter === 'ALL'}
          tone="slate"
          onClick={() => setStatusFilter('ALL')}
        />
        <SummaryTile
          label="Expired"
          count={summary.expired}
          active={statusFilter === 'EXPIRED'}
          tone="rose"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'EXPIRED' ? 'ALL' : 'EXPIRED'))
          }
        />
        <SummaryTile
          label="Expiring Soon"
          count={summary.expiringSoon}
          active={statusFilter === 'EXPIRING_SOON'}
          tone="amber"
          onClick={() =>
            setStatusFilter((prev) =>
              prev === 'EXPIRING_SOON' ? 'ALL' : 'EXPIRING_SOON',
            )
          }
        />
        <SummaryTile
          label="Valid & No Expiry"
          count={summary.valid + summary.noExpiry}
          active={statusFilter === 'VALID'}
          tone="emerald"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'VALID' ? 'ALL' : 'VALID'))
          }
        />
      </div>

      {/* Fixed Filter Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, license #, issuing authority, holder..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by document category"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {DOCUMENT_CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as DocumentExpiryStatus | 'ALL')}
          aria-label="Filter by expiry status"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
        >
          <option value="ALL">All Expiry States</option>
          <option value="EXPIRED">Expired</option>
          <option value="EXPIRING_SOON">Expiring Soon</option>
          <option value="VALID">Valid</option>
          <option value="NO_EXPIRY">No Expiry</option>
        </select>
      </div>

      {notice && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Documents List (Mobile Cards + Desktop Table) */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          {/* Mobile View */}
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading business documents..." />
              </div>
            ) : documents.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-400">
                <FileCheck2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                No business documents uploaded matching this filter.
              </div>
            ) : (
              documents.map((doc) => {
                const badge = getExpiryBadgeProps(doc.expiryStatus, doc.daysRemaining);
                return (
                  <div key={doc.id} className="p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {doc.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {DOCUMENT_CATEGORY_LABELS[doc.category]}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      {doc.documentNumber && (
                        <span className="font-mono">#{doc.documentNumber}</span>
                      )}
                      <span>
                        Issue: {doc.issueDate ? formatShortDate(doc.issueDate) : '—'}
                      </span>
                      <span>
                        Expiry: {doc.expiryDate ? formatShortDate(doc.expiryDate) : 'None'}
                      </span>
                      <span>{formatFileSize(doc.fileSizeBytes)}</span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setViewingDoc(doc)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                      >
                        <Eye className="h-3 w-3" /> View
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setEditingDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                      )}
                      <a
                        href={doc.cloudinaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-teal-700"
                      >
                        <ExternalLink className="h-3 w-3" /> File
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <table className="hidden md:table w-full min-w-[780px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Document &amp; Category</th>
                <th className="px-3 py-2">License / Ref #</th>
                <th className="px-3 py-2">Authority / Holder</th>
                <th className="px-3 py-2">Issue Date</th>
                <th className="px-3 py-2">Expiry Date</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">File</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center">
                    <AppLoader label="Loading business documents..." />
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-400">
                    No business documents match the current filter.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => {
                  const badge = getExpiryBadgeProps(doc.expiryStatus, doc.daysRemaining);
                  return (
                    <tr
                      key={doc.id}
                      className={
                        doc.expiryStatus === 'EXPIRED'
                          ? 'bg-rose-50/40 hover:bg-rose-50/70'
                          : doc.expiryStatus === 'EXPIRING_SOON'
                            ? 'bg-amber-50/40 hover:bg-amber-50/70'
                            : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{doc.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {DOCUMENT_CATEGORY_LABELS[doc.category]}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {doc.documentNumber ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-slate-800">{doc.issuingAuthority ?? '—'}</div>
                        {doc.holderName && (
                          <div className="text-[11px] text-slate-500">
                            {doc.holderName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                        {doc.issueDate ? formatShortDate(doc.issueDate) : '—'}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-900">
                        {doc.expiryDate ? formatShortDate(doc.expiryDate) : 'No expiry'}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                        >
                          {doc.expiryStatus === 'EXPIRED' && (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          <span>{badge.label}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5 text-slate-600">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="max-w-[130px] truncate">{doc.fileName}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatFileSize(doc.fileSizeBytes)}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingDoc(doc)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View</span>
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setEditingDoc(doc)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                          )}
                          <a
                            href={doc.cloudinaryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open document file"
                            className="inline-flex items-center rounded border border-slate-200 p-1 text-teal-700 hover:bg-teal-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls {...controlsProps} />
      </div>

      {(isUploadOpen || editingDoc) && (
        <DocumentFormModal
          editingDoc={editingDoc ?? undefined}
          onClose={() => {
            setIsUploadOpen(false);
            setEditingDoc(null);
          }}
          onSaved={(msg) => {
            setIsUploadOpen(false);
            setEditingDoc(null);
            setNotice(msg);
          }}
        />
      )}

      {viewingDoc && (
        <DocumentDetailDrawer
          doc={viewingDoc}
          canManage={canManage}
          canDelete={canDelete}
          onClose={() => setViewingDoc(null)}
          onEdit={(docToEdit) => {
            setViewingDoc(null);
            setEditingDoc(docToEdit);
          }}
          onDeleted={(msg) => {
            setViewingDoc(null);
            setNotice(msg);
          }}
        />
      )}
    </div>
  );
}

function SummaryTile({
  label,
  count,
  active,
  tone,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  tone: 'slate' | 'rose' | 'amber' | 'emerald';
  onClick: () => void;
}) {
  const toneClasses = {
    slate: active
      ? 'border-teal-600 bg-teal-50/70'
      : 'border-slate-200 bg-white hover:bg-slate-50',
    rose: active
      ? 'border-rose-500 bg-rose-50'
      : 'border-slate-200 bg-white hover:bg-rose-50/40',
    amber: active
      ? 'border-amber-500 bg-amber-50'
      : 'border-slate-200 bg-white hover:bg-amber-50/40',
    emerald: active
      ? 'border-emerald-500 bg-emerald-50'
      : 'border-slate-200 bg-white hover:bg-emerald-50/40',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-2 text-left transition-colors shadow-xs ${toneClasses}`}
    >
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-bold text-slate-900">{count}</div>
    </button>
  );
}
