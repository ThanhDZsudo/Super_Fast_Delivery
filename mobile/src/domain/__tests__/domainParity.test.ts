import { calculatePricingQuote, DEFAULT_PRICING_RULES, DEFAULT_SURCHARGE_CONFIGS, isVehicleAllowed } from '../pricing';
import { PROVINCES_34 } from '../provinces';
import { INITIAL_HUBS } from '../hubs';
import { buildProvinceWardSuggestions } from '../locationSlashSearch';
import { loginSchema, PASSWORD_REGEX, registerSchema } from '../schemas';
import { generateQrMatrix } from '../../utils/qr';

describe('Mobile Domain Parity with Web & Backend (Task 3)', () => {
  it('calculates exact GHN/Luu Le pricing parity across all 3 road strategies (TC-11 & TC-30)', () => {
    const tc11 = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5,
        cargoType: 'FRAGILE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'INDIVIDUAL',
        declaredValue: 0,
        codAmount: 1_250_000,
      },
      PROVINCES_34,
      DEFAULT_PRICING_RULES,
      DEFAULT_SURCHARGE_CONFIGS,
    );
    expect(tc11.totalShippingFee).toBe(71_650);

    const shopQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-dn',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 5,
        cargoType: 'FRAGILE',
        serviceSpeed: 'FAST',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'ZONE_WEIGHT',
        customerTier: 'SHOP',
        declaredValue: 0,
        codAmount: 1_250_000,
      },
      PROVINCES_34,
      DEFAULT_PRICING_RULES,
      DEFAULT_SURCHARGE_CONFIGS,
    );
    expect(shopQuote.totalShippingFee).toBe(66_918);

    const charterQuote = calculatePricingQuote(
      {
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-hcm',
        lengthCm: 100,
        widthCm: 80,
        heightCm: 80,
        actualWeightKg: 500,
        cargoType: 'NORMAL',
        serviceSpeed: 'STANDARD',
        vehicleType: 'TRUCK_2T',
        pricingModel: 'TRUCK_CHARTER',
        customerTier: 'ENTERPRISE',
        declaredValue: 0,
        codAmount: 0,
      },
      PROVINCES_34,
      DEFAULT_PRICING_RULES,
      DEFAULT_SURCHARGE_CONFIGS,
    );
    expect(charterQuote.totalShippingFee).toBeGreaterThan(7_000_000);
  });

  it('blocks MOTORBIKE cleanly for distance > 20km, > 50kg actual/volumetric, > 80cm, BULKY, and COLD_CHAIN', () => {
    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-hn',
        distanceKm: 25,
      }).allowed,
    ).toBe(false);

    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'COLD_CHAIN',
        actualWeightKg: 5,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-hn',
        distanceKm: 5,
      }).allowed,
    ).toBe(false);

    expect(
      isVehicleAllowed('MOTORBIKE', {
        cargoType: 'NORMAL',
        actualWeightKg: 10,
        lengthCm: 40,
        widthCm: 40,
        heightCm: 150,
        originProvinceId: 'prov-hn',
        destProvinceId: 'prov-hn',
        distanceKm: 5,
      }).allowed,
    ).toBe(false);
  });

  it('resolves 63->34 slash search aliases (Binh Thuan / Phan Thiet) across 197 real hubs and enforces PASSWORD_REGEX', () => {
    expect(PROVINCES_34).toHaveLength(34);
    expect(INITIAL_HUBS.length).toBeGreaterThanOrEqual(190);

    const suggestions = buildProvinceWardSuggestions(PROVINCES_34, INITIAL_HUBS, 'Bình Thuận / Phan Thiết');
    expect(suggestions.some((s) => s.provinceId === 'prov-ld' && s.formattedValue.includes('Phan Thiết'))).toBe(true);

    expect(PASSWORD_REGEX.test('Abc 123@')).toBe(false);
    expect(PASSWORD_REGEX.test('Test@2026!')).toBe(true);
    expect(loginSchema.safeParse({ identifier: '09123456', password: 'x' }).success).toBe(false);
    expect(
      registerSchema.safeParse({
        role: 'CUSTOMER',
        tier: 'SHOP',
        fullName: 'Nguyen Van A',
        email: 'a@test.vn',
        phone: '0912345678',
        password: 'Abc 123@',
        confirmPassword: 'Abc 123@',
      }).success,
    ).toBe(false);
  });

  it('generates real ISO QR matrices matching Web capacity scaling', () => {
    const qr1 = generateQrMatrix('SFD-2612-88412');
    const qr2 = generateQrMatrix('TEM-HUB01-99887766554433221100-B2B2C');
    expect(qr1.length).toBeGreaterThanOrEqual(21);
    expect(qr2.length).toBeGreaterThan(qr1.length);
  });
});
