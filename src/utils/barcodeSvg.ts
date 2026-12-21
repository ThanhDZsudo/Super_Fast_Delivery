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
  // Quiet start guard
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

  // Stop guard
  bars.push({ x: Number(cursor.toFixed(1)), w: 3 });
  return bars;
}

export function generateQrMatrix(code: string, size = 21): boolean[][] {
  const seed = hashCode(code);
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= size - 8) ||
        (r >= size - 8 && c < 8);
      if (inFinder) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      const val = ((seed + r * 31 + c * 97 + (r ^ c) * 17) >>> 0) % 7;
      grid[r][c] = val < 3;
    }
  }
  return grid;
}
