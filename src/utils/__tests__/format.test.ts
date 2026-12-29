import { describe, expect, it } from 'vitest';
import {
  formatVnd,
  formatVndDots,
  maskAddress,
  maskBankAccount,
  maskEmail,
  maskLicenseNumber,
  maskName,
  maskPhone,
  maskPublicText,
  maskTaxCode,
  matchesPhoneLast4,
  matchesSearchWithPhoneLast4,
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

  it('masks sensitive PII/financials and matches 4-digit phone suffixes cleanly', () => {
    expect(maskName('Nguyễn Văn An')).toBe('Ng* *** An');
    expect(maskEmail('shop.minhanh@superfast.vn')).toBe('sh***h@superfast.vn');
    expect(maskBankAccount('0011004567890')).toBe('****7890');
    expect(maskTaxCode('0108844221')).toBe('010***21');
    expect(maskLicenseNumber('010195001122')).toBe('01***122');
    expect(
      maskPublicText('Tài xế Trần Đức Thắng (Xe van 29D-412.09) SĐT 0987654321'),
    ).toBe('Tài xế *** (Xe van 29D***) SĐT 098***4321');
    expect(matchesPhoneLast4('4321', '0912345678', '0987654321')).toBe(true);
    expect(matchesPhoneLast4('5678', '0912345678', '0987654321')).toBe(true);
    expect(matchesPhoneLast4('0000', '0912345678', '0987654321')).toBe(false);
    expect(
      matchesSearchWithPhoneLast4('4321', ['0987654321', '0912345678'], ['SFD-1']),
    ).toBe(true);
  });
});
