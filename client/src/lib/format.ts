import { CallStatus, CustomerPriority, CustomerStatus, ReminderStatus } from '../types';

export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime12h(hhmm?: string | null): string {
  if (!hhmm) return '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = mStr || '00';
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${m} ${suffix}`;
}

export function formatDuration(seconds?: number | null): string {
  if (seconds === null || seconds === undefined) return 'Not recorded';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function toTelHref(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (mobile.startsWith('+')) return `tel:+${digits}`;
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:${digits}`;
}

export function getTodayInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeInputValue(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getStatusMeta(status: CustomerStatus | CallStatus | string): { label: string; className: string } {
  switch (status) {
    case 'BUY':
      return { label: 'BUY', className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' };
    case 'CONVERTED':
      return { label: 'CONVERTED', className: 'bg-green-100 text-green-800 border-green-300 dark:bg-green-950/70 dark:text-green-300 dark:border-green-700' };
    case 'HOLD':
      return { label: 'HOLD', className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' };
    case 'CALLBACK_REQUESTED':
      return { label: 'Callback', className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800' };
    case 'NO_RESPONSE':
      return { label: 'No Response', className: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800' };
    case 'NOT_INTERESTED':
      return { label: 'Not Interested', className: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' };
    case 'NEW':
    default:
      return { label: status ? status.replace(/_/g, ' ') : 'NEW', className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' };
  }
}

export function getPriorityMeta(priority: CustomerPriority | string): { label: string; className: string } {
  switch (priority) {
    case 'HIGH':
      return { label: 'HIGH', className: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800' };
    case 'LOW':
      return { label: 'LOW', className: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' };
    case 'MEDIUM':
    default:
      return { label: 'MEDIUM', className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' };
  }
}

export function getReminderStatusMeta(status: ReminderStatus | string): { label: string; className: string; dot: string } {
  switch (status) {
    case 'COMPLETED':
      return {
        label: 'Completed',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        dot: 'bg-emerald-500',
      };
    case 'OVERDUE':
    case 'MISSED':
      return {
        label: 'Overdue',
        className: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
        dot: 'bg-red-500',
      };
    case 'RESCHEDULED':
      return {
        label: 'Rescheduled',
        className: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
        dot: 'bg-orange-500',
      };
    case 'PENDING':
    default:
      return {
        label: 'Pending',
        className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
        dot: 'bg-blue-500',
      };
  }
}

export const PROPERTY_TYPES = [
  'Apartment',
  'Villa',
  'Plot',
  'Commercial',
  'Penthouse',
  'Studio',
  'Farmhouse',
  'Duplex',
  'Other',
];

export const CALL_STATUS_OPTIONS: Array<{ value: CallStatus; label: string; description: string }> = [
  { value: 'BUY', label: 'BUY', description: 'Customer is interested' },
  { value: 'HOLD', label: 'HOLD', description: 'Customer needs more time' },
  { value: 'CALLBACK_REQUESTED', label: 'CALLBACK REQUESTED', description: 'Requested callback later' },
  { value: 'NO_RESPONSE', label: 'NO RESPONSE', description: 'Call went unanswered' },
  { value: 'NOT_INTERESTED', label: 'NOT INTERESTED', description: 'No longer interested' },
];
