import QRCode from 'qrcode';

function hashCode(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateBarcodeBars(code: string): { x: number; w: number }[] {
  const seed = hashCode(code);
  const bars: { x: number; w: number }[] = [];
  let cursor = 4;
  bars.push({ x: cursor, w: 3 });
  cursor += 5;
  bars.push({ x: cursor, w: 1.5 });
  cursor += 4;

  for (let i = 0; i < code.length * 3; i++) {
    const bitSeed = (seed ^ (i * 2654435761)) >>> 0;
    const width = 1.5 + (bitSeed % 3) * 1.1;
    const gap = 1.5 + ((bitSeed >> 4) % 3) * 0.9;
    bars.push({ x: Number(cursor.toFixed(1)), w: Number(width.toFixed(1)) });
    cursor += width + gap;
  }

  bars.push({ x: Number(cursor.toFixed(1)), w: 3 });
  return bars;
}

export function generateQrMatrix(code: string): boolean[][] {
  const payload = code && code.trim().length > 0 ? code.trim() : 'SFD';
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  return Array.from({ length: moduleCount }, (_, r) =>
    Array.from({ length: moduleCount }, (_, c) => Boolean(qr.modules.get(r, c))),
  );
}
