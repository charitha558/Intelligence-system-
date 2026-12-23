// src/lib/format.ts
export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatINRCompact(amount: number): string {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1)} L`;
  return formatINR(amount);
}

export function formatShortDate(input?: string | Date | null): string {
  if (!input) return '—';
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return String(input);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function statusTextColor(status: string): string {
  switch (status) {
    case 'Completed':
    case 'Low':
    case 'Present':
    case 'Active':
      return 'text-emerald-700';
    case 'Delayed':
    case 'High':
    case 'Absent':
    case 'On Leave':
      return 'text-red-700';
    case 'Medium':
    case 'Half Day':
    case 'In Progress':
      return 'text-amber-700';
    default:
      return 'text-blue-700';
  }
}
