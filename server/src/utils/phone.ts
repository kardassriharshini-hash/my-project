/**
 * Normalize a phone number to a canonical comparable form.
 * Keeps leading '+' if international, strips spaces/dashes/parentheses.
 * For 10-digit Indian mobile numbers without country code, preserves digits cleanly.
 */
export function normalizeMobile(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  // Handle Excel scientific notation like 9.87654E+09
  let cleaned = str;
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) {
      cleaned = Math.round(num).toString();
    }
  }

  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return hasPlus && digits.length > 10 ? `+${digits}` : digits;
}

export function isValidMobile(normalized: string | null): boolean {
  if (!normalized) return false;
  const digits = normalized.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function formatMobileForTel(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (mobile.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return digits;
}
