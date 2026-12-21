import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { PROVINCES_63 } from '../../data/provinces63';
import { createInitialSeedState } from '../../data/seed';
import { parseAndValidateOrderRows } from '../excelImport';

describe('Bulk Excel/CSV Order Import Validator (UC-02, max 500 rows)', () => {
  const { pricingRules, surchargeConfigs } = createInitialSeedState();

  it('parses valid rows and highlights phone, province, motorbike bulky, and COD > 100M errors', () => {
    const rawRows = [
      {
        receiverName: 'Trần Văn Bình',
        receiverPhone: '0981234567',
        originProvince: 'Hà Nội',
        destProvince: 'Đà Nẵng',
        receiverAddress: '45 Nguyễn Văn Linh, Hải Châu',
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        actualWeightKg: 2.5,
        cargoType: 'NORMAL',
        vehicleType: 'TRUCK_2T',
        serviceSpeed: 'STANDARD',
        codAmount: 850000,
      },
      {
        receiverName: 'Lê Thu Hà',
        receiverPhone: '091234', // Invalid < 10 digits
        originProvince: 'Hà Nội',
        destProvince: 'TP. Hồ Chí Minh',
        receiverAddress: '120 Lê Lợi, Q.1',
        lengthCm: 40,
        widthCm: 30,
        heightCm: 20,
        actualWeightKg: 4,
        cargoType: 'NORMAL',
        vehicleType: 'TRUCK_2T',
        serviceSpeed: 'FAST',
        codAmount: 1200000,
      },
      {
        receiverName: 'Phạm Quốc Anh',
        receiverPhone: '0977889900',
        originProvince: 'Hà Nội',
        destProvince: 'Tinh_Khong_Ton_Tai', // Unknown province
        receiverAddress: '12 Trần Phú',
        lengthCm: 25,
        widthCm: 20,
        heightCm: 10,
        actualWeightKg: 1.2,
        cargoType: 'NORMAL',
        vehicleType: 'VAN',
        serviceSpeed: 'STANDARD',
        codAmount: 420000,
      },
      {
        receiverName: 'Hoàng Minh Đức',
        receiverPhone: '0905112233',
        originProvince: 'Hà Nội',
        destProvince: 'Hải Phòng',
        receiverAddress: '88 Lạch Tray',
        lengthCm: 120,
        widthCm: 90,
        heightCm: 80,
        actualWeightKg: 85,
        cargoType: 'BULKY',
        vehicleType: 'MOTORBIKE', // Blocked bulky motorbike
        serviceSpeed: 'EXPRESS',
        codAmount: 0,
      },
      {
        receiverName: 'Ngô Thị Mai',
        receiverPhone: '0934556677',
        originProvince: 'Hà Nội',
        destProvince: 'Cần Thơ',
        receiverAddress: '15 Hòa Bình, Ninh Kiều',
        lengthCm: 30,
        widthCm: 20,
        heightCm: 20,
        actualWeightKg: 3,
        cargoType: 'NORMAL',
        vehicleType: 'VAN',
        serviceSpeed: 'ECONOMY',
        codAmount: 150000000, // Exceeds 100M cap
      },
    ];

    const res = parseAndValidateOrderRows(
      rawRows,
      PROVINCES_63,
      pricingRules,
      surchargeConfigs,
      'SHOP',
    );
    expect(res.validCount).toBe(1);
    expect(res.errorCount).toBe(4);
    expect(res.rows[0].errors).toHaveLength(0);
    expect(res.rows[0].estimatedFee).toBeGreaterThan(0);
    expect(res.rows[1].errorFields).toContain('receiverPhone');
    expect(res.rows[2].errorFields).toContain('destProvince');
    expect(res.rows[3].errorFields).toContain('vehicleType');
    expect(res.rows[4].errorFields).toContain('codAmount');
  });

  it('rejects files exceeding 500 rows per UC-02 E1', () => {
    const big = Array.from({ length: 501 }, () => ({
      receiverName: 'Test',
      receiverPhone: '0912345678',
      originProvince: 'Hà Nội',
      destProvince: 'Đà Nẵng',
      receiverAddress: '123 Lê Duẩn',
      lengthCm: 20,
      widthCm: 20,
      heightCm: 20,
      actualWeightKg: 2,
      cargoType: 'NORMAL',
      vehicleType: 'VAN',
      serviceSpeed: 'STANDARD',
      codAmount: 0,
    }));
    expect(() =>
      parseAndValidateOrderRows(big, PROVINCES_63, pricingRules, surchargeConfigs, 'SHOP'),
    ).toThrow(/500/);
    expect(typeof XLSX.utils.json_to_sheet).toBe('function');
  });
});
