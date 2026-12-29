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

export function parseVndDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isSafeInteger(num) ? num : 0;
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

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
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

export function isValidVnPhone(phone: string): boolean {
  return VN_PHONE_REGEX.test(phone.trim());
}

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

export function maskName(name: string | undefined | null): string {
  if (!name || !name.trim()) return 'Khách hàng ***';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    const w = parts[0];
    return w.length <= 2 ? `${w.charAt(0)}***` : `${w.slice(0, 2)}***`;
  }
  const first = parts[0];
  const last = parts[parts.length - 1];
  const firstMasked = first.length <= 2 ? `${first.charAt(0)}*` : `${first.slice(0, 2)}*`;
  return `${firstMasked} *** ${last}`;
}

export function maskEmail(email: string | undefined | null): string {
  if (!email || !email.trim()) return '***';
  const clean = email.trim();
  const at = clean.indexOf('@');
  if (at <= 0 || at >= clean.length - 1) return '***';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const maskedLocal =
    local.length <= 2
      ? `${local.charAt(0)}***`
      : `${local.slice(0, 2)}***${local.slice(-1)}`;
  return `${maskedLocal}@${domain}`;
}

export function maskBankAccount(accountNumber: string | undefined | null): string {
  if (!accountNumber || !accountNumber.trim() || accountNumber.trim() === '—') {
    return accountNumber ?? '';
  }
  const clean = accountNumber.trim();
  if (clean.length <= 4) return '****';
  return `****${clean.slice(-4)}`;
}

export function maskTaxCode(taxCode: string | undefined | null): string {
  if (!taxCode || !taxCode.trim()) return taxCode ?? '';
  const clean = taxCode.trim();
  if (clean.length <= 5) return '***';
  return `${clean.slice(0, 3)}***${clean.slice(-2)}`;
}

export function maskLicenseNumber(licenseNumber: string | undefined | null): string {
  if (!licenseNumber || !licenseNumber.trim()) return '***';
  const clean = licenseNumber.trim();
  if (clean.length <= 4) return '***';
  return `${clean.slice(0, 2)}***${clean.slice(-3)}`;
}

export function maskPublicText(text: string | undefined | null): string {
  if (!text || !text.trim()) return text ?? '';
  return text
    .replace(/(Tài xế\s+)([^(\n,.]+)/gi, '$1*** ')
    .replace(/\b\d{2}[A-Z]{1,2}[- ]?\d{3,5}(?:\.\d{2})?\b/gi, (m) =>
      m.length >= 5 ? `${m.slice(0, 3).toUpperCase()}***` : '***',
    )
    .replace(/(?<!\d)(0\d{8,10}|\+?84\d{8,10})(?!\d)/g, (m) => maskPhone(m))
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => maskEmail(m))
    .replace(/\s{2,}/g, ' ')
    .trim();
}
