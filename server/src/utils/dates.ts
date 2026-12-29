export function getTodayDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTimeString(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function combineDateAndTime(dateStr: string, timeStr: string): Date {
  const cleanDate = dateStr.trim().slice(0, 10);
  const cleanTime = (timeStr || '09:00').trim().slice(0, 5);
  const [y, m, d] = cleanDate.split('-').map(Number);
  const [hh, mm] = cleanTime.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0, 0);
  if (Number.isNaN(dt.getTime())) {
    throw new Error('Invalid date or time value.');
  }
  return dt;
}

export function startOfDay(date = new Date()): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date = new Date()): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function parseBudgetAmount(raw: unknown): { amount: number | null; label: string | null } {
  if (raw === null || raw === undefined) return { amount: null, label: null };
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return { amount: raw, label: formatBudgetLabel(raw) };
  }
  const str = String(raw).trim();
  if (!str) return { amount: null, label: null };

  const lower = str.toLowerCase().replace(/[,₹\s]/g, '');
  let multiplier = 1;
  if (lower.includes('cr') || lower.includes('crore')) multiplier = 10000000;
  else if (lower.includes('lac') || lower.includes('lakh') || /\dl$/.test(lower)) multiplier = 100000;
  else if (lower.includes('k') && !lower.includes('lakh')) multiplier = 1000;

  const numMatch = lower.match(/\d+(\.\d+)?/);
  if (!numMatch) {
    return { amount: null, label: str };
  }
  const num = parseFloat(numMatch[0]) * multiplier;
  if (!Number.isFinite(num)) return { amount: null, label: str };
  return { amount: num, label: str };
}

export function formatBudgetLabel(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}
