export function removeAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();
}

export function formatVndDots(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatVnd(amount: number): string {
  return `${formatVndDots(amount)} ₫`;
}

export function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length < 7) return '***';
  return `${clean.slice(0, 3)}***${clean.slice(-4)}`;
}

export function maskAddress(address: string): string {
  const commaIdx = address.indexOf(',');
  if (commaIdx === -1) return '***';
  return `*** ${address.slice(commaIdx + 1).trim()}`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDateTimeVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} • ${hh}:${min}`;
}

export const VN_PHONE_REGEX = /^0\d{9}$/;

export function extractPhoneLast4(phone: string | undefined | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

export function matchesPhoneLast4(
  candidateLast4: string,
  ...phones: Array<string | undefined | null>
): boolean {
  const clean = candidateLast4.trim();
  if (!/^\d{4}$/.test(clean)) return false;
  return phones.some((p) => extractPhoneLast4(p) === clean);
}

export function matchesSearchWithPhoneLast4(
  rawQuery: string,
  phones: Array<string | undefined | null>,
  textFields: Array<string | undefined | null>,
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (/^\d{4}$/.test(q) && matchesPhoneLast4(q, ...phones)) {
    return true;
  }
  const phoneHit = phones.some((p) => (p ?? '').toLowerCase().includes(q));
  if (phoneHit) return true;
  return textFields.some((f) => (f ?? '').toLowerCase().includes(q));
}
