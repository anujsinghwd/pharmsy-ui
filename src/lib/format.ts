export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function daysUntil(iso: string): number {
  const diff = new Date(iso).getTime() - Date.now();
  return Math.ceil(diff / 86_400_000);
}

export function formatUnitStock(
  totalBaseUnits: number,
  conversionFactor: number,
  sellingUnit: string,
  baseUnit: string,
): string {
  const factor = Math.max(1, conversionFactor);
  if (factor === 1) {
    return `${totalBaseUnits} ${baseUnit}s`;
  }
  const full = Math.floor(totalBaseUnits / factor);
  const loose = totalBaseUnits % factor;
  return loose === 0
    ? `${full} ${sellingUnit}s (${totalBaseUnits} ${baseUnit}s)`
    : `${full} ${sellingUnit}s + ${loose} ${baseUnit}s (${totalBaseUnits})`;
}
