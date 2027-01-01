import { describe, expect, it } from 'vitest';
import { generateBarcodeBars, generateQrMatrix } from '../barcodeSvg';

function hasFinderPatternAt(matrix: boolean[][], r0: number, c0: number): boolean {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const border = r === 0 || r === 6 || c === 0 || c === 6;
      const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      const expected = border || center;
      if (Boolean(matrix[r0 + r]?.[c0 + c]) !== expected) {
        return false;
      }
    }
  }
  return true;
}

describe('Real ISO/IEC 18004 QR & Barcode SVG Generator (Task 2)', () => {
  it('encodes real ISO/IEC 18004 finder, timing patterns, and capacity scaling for longer codes', () => {
    const shortMatrix = generateQrMatrix('SFD-2612-88412');
    const longMatrix = generateQrMatrix('TEM-HUB01-99887766554433221100-B2B2C');

    // Longer payloads MUST expand beyond 21x21 Version 1 rather than clamping to fake 21x21 grid
    expect(shortMatrix.length).toBeGreaterThanOrEqual(21);
    expect(shortMatrix.length).toBe(shortMatrix[0].length);
    expect(longMatrix.length).toBeGreaterThan(shortMatrix.length);

    // Three 7x7 ISO finder patterns
    expect(hasFinderPatternAt(shortMatrix, 0, 0)).toBe(true);
    expect(hasFinderPatternAt(shortMatrix, 0, shortMatrix.length - 7)).toBe(true);
    expect(hasFinderPatternAt(shortMatrix, shortMatrix.length - 7, 0)).toBe(true);

    // Timing row 6 & col 6 strictly alternate between modules
    for (let i = 8; i < shortMatrix.length - 8; i++) {
      expect(shortMatrix[6][i]).toBe(i % 2 === 0);
      expect(shortMatrix[i][6]).toBe(i % 2 === 0);
    }

    // Standard dark module at (4*version + 9, 8) -> (length - 8, 8)
    expect(shortMatrix[shortMatrix.length - 8][8]).toBe(true);
  });

  it('produces different data modules for adjacent waybill codes and preserves barcode bars', () => {
    const m1 = generateQrMatrix('SFD-2612-88412');
    const m2 = generateQrMatrix('SFD-2612-88413');
    expect(JSON.stringify(m1)).not.toBe(JSON.stringify(m2));

    const bars = generateBarcodeBars('SFD-2612-88412');
    expect(bars.length).toBeGreaterThan(10);
  });
});
