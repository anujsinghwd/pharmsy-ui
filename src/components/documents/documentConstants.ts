import type { DocumentCategory, DocumentExpiryStatus } from '../../types/pharmacy';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const DOCUMENT_CATEGORY_OPTIONS: Array<{
  value: DocumentCategory;
  label: string;
}> = [
  { value: 'DRUG_LICENSE_20', label: 'Retail Drug License (Form 20 / 20B)' },
  { value: 'DRUG_LICENSE_21', label: 'Schedule C / C1 Drug License (Form 21 / 21B)' },
  { value: 'PHARMACIST_REGISTRATION', label: 'Registered Pharmacist Certificate' },
  { value: 'GST_CERTIFICATE', label: 'GST Registration Certificate' },
  { value: 'SHOP_ESTABLISHMENT', label: 'Shop & Establishment License' },
  { value: 'FSSAI_LICENSE', label: 'FSSAI License / Registration' },
  { value: 'TRADE_LICENSE', label: 'Municipal / Trade License' },
  { value: 'FIRE_NOC', label: 'Fire Safety NOC' },
  { value: 'BMW_AUTHORIZATION', label: 'Bio-Medical Waste Authorization' },
  { value: 'NARCOTIC_PERMIT', label: 'Narcotic / Schedule X Permit' },
  { value: 'INSURANCE_POLICY', label: 'Pharmacy / Stock Insurance Policy' },
  { value: 'LEASE_AGREEMENT', label: 'Premises Rent / Lease Agreement' },
  { value: 'PAN_TAN', label: 'Business PAN / TAN' },
  { value: 'OTHER', label: 'Other Medical / Compliance Document' },
];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> =
  Object.fromEntries(
    DOCUMENT_CATEGORY_OPTIONS.map((opt) => [opt.value, opt.label]),
  ) as Record<DocumentCategory, string>;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getExpiryBadgeProps(
  status: DocumentExpiryStatus,
  daysRemaining: number | null,
): { label: string; badgeClass: string } {
  switch (status) {
    case 'EXPIRED': {
      const overdue = daysRemaining !== null ? Math.abs(daysRemaining) : 0;
      return {
        label: overdue === 0 ? 'Expired today' : `Expired ${overdue}d ago`,
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    case 'EXPIRING_SOON':
      return {
        label:
          daysRemaining === 0
            ? 'Expires today'
            : `Expiring in ${daysRemaining ?? 0}d`,
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
      };
    case 'VALID':
      return {
        label: daysRemaining !== null ? `Valid (${daysRemaining}d left)` : 'Valid',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'NO_EXPIRY':
      return {
        label: 'No Expiry',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      };
  }
}
