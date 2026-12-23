import { describe, expect, it } from 'vitest';
import {
  formatVnd,
  formatVndDots,
  maskAddress,
  maskPhone,
  parseVndDigits,
  removeAccents,
} from '../format';

describe('format utilities', () => {
  it('normalizes Vietnamese accents including Đ/đ cleanly', () => {
    expect(removeAccents('Đà Nẵng — Cầu Giấy, Hà Nội')).toBe(
      'da nang — cau giay, ha noi',
    );
    expect(removeAccents('Bưu cục Thanh Xuân')).toBe('buu cuc thanh xuan');
  });

  it('formats Vietnamese Dong with dot thousands separators and parses digit input', () => {
    expect(formatVnd(195970)).toBe('195.970 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
    expect(formatVndDots(5000000)).toBe('5.000.000');
    expect(parseVndDigits('5.000.000')).toBe(5000000);
    expect(parseVndDigits('1250000 đ')).toBe(1250000);
    expect(parseVndDigits('')).toBe(0);
  });

  it('masks receiver phone and street address per SRS Section 7.2 privacy rule', () => {
    expect(maskPhone('0987654321')).toBe('098***4321');
    expect(maskAddress('123 Lê Duẩn, Hải Châu, Đà Nẵng')).toBe(
      '*** Hải Châu, Đà Nẵng',
    );
  });
});
