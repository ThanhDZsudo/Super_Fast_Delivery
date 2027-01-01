import * as XLSX from 'xlsx';
import type {
  CargoType,
  CustomerTier,
  PricingRule,
  Province,
  RoadVehicleType,
  ServiceSpeed,
  SurchargeConfig,
} from '../types/domain';
import { calculatePricingQuote, isVehicleAllowed } from '../domain/pricing';
import { isValidVnPhone, removeAccents } from './format';

export interface RawImportRow {
  receiverName?: unknown;
  receiverPhone?: unknown;
  originProvince?: unknown;
  destProvince?: unknown;
  receiverAddress?: unknown;
  lengthCm?: unknown;
  widthCm?: unknown;
  heightCm?: unknown;
  actualWeightKg?: unknown;
  cargoType?: unknown;
  vehicleType?: unknown;
  serviceSpeed?: unknown;
  codAmount?: unknown;
  declaredValue?: unknown;
}

export interface ValidatedImportRow {
  rowNumber: number;
  receiverName: string;
  receiverPhone: string;
  originProvinceText: string;
  originProvinceId?: string;
  destProvinceText: string;
  destProvinceId?: string;
  receiverAddress: string;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  cargoType: CargoType;
  vehicleType: RoadVehicleType;
  serviceSpeed: ServiceSpeed;
  codAmount: number;
  declaredValue: number;
  estimatedFee: number;
  errors: string[];
  errorFields: string[];
}

export interface ImportParseResult {
  rows: ValidatedImportRow[];
  validCount: number;
  errorCount: number;
  totalEstimatedFee: number;
  totalCodAmount: number;
}

export const MAX_IMPORT_ROWS = 500;

function matchProvince(
  input: string,
  provinces: Province[],
): Province | undefined {
  const norm = removeAccents(input);
  if (!norm) return undefined;
  return provinces.find((p) => {
    const pName = removeAccents(p.name);
    const pCode = removeAccents(p.code);
    return (
      pName === norm ||
      pCode === norm ||
      pName.includes(norm) ||
      norm.includes(pName)
    );
  });
}

function normalizeCargoType(raw: string): CargoType {
  const norm = removeAccents(raw).toUpperCase();
  if (norm.includes('BULKY') || norm.includes('CONG KENH')) return 'BULKY';
  if (norm.includes('FRAGILE') || norm.includes('DE VO')) return 'FRAGILE';
  if (norm.includes('COLD') || norm.includes('LANH')) return 'COLD_CHAIN';
  if (norm.includes('HIGH') || norm.includes('GIA TRI')) return 'HIGH_VALUE';
  if (norm.includes('SPECIAL') || norm.includes('DAC THU')) return 'SPECIAL';
  return 'NORMAL';
}

function normalizeVehicleType(raw: string): RoadVehicleType {
  const norm = removeAccents(raw).toUpperCase();
  if (norm.includes('MOTORBIKE') || norm.includes('XE MAY')) return 'MOTORBIKE';
  if (norm.includes('CONTAINER')) return 'TRUCK_CONTAINER';
  if (norm.includes('5T') || norm.includes('5-10T')) return 'TRUCK_5T';
  if (norm.includes('2T') || norm.includes('TAI NHE')) return 'TRUCK_2T';
  return 'VAN';
}

function normalizeSpeed(raw: string): ServiceSpeed {
  const norm = removeAccents(raw).toUpperCase();
  if (norm.includes('EXPRESS') || norm.includes('HOA TOC')) return 'EXPRESS';
  if (norm.includes('FAST') || norm.includes('NHANH')) return 'FAST';
  if (norm.includes('ECONOMY') || norm.includes('TIET KIEM')) return 'ECONOMY';
  return 'STANDARD';
}

export function parseAndValidateOrderRows(
  rawRows: RawImportRow[],
  provinces: Province[],
  rules: PricingRule[],
  surcharges: SurchargeConfig[],
  customerTier: CustomerTier,
): ImportParseResult {
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Tệp vượt quá giới hạn tối đa ${MAX_IMPORT_ROWS} dòng/lần (hiện có ${rawRows.length} dòng).`,
    );
  }

  let validCount = 0;
  let errorCount = 0;
  let totalEstimatedFee = 0;
  let totalCodAmount = 0;

  const rows: ValidatedImportRow[] = rawRows.map((raw, idx) => {
    const errors: string[] = [];
    const errorFields: string[] = [];

    const receiverName = String(raw.receiverName ?? '').trim();
    const receiverPhone = String(raw.receiverPhone ?? '').trim();
    const originProvinceText = String(raw.originProvince ?? 'Hà Nội').trim();
    const destProvinceText = String(raw.destProvince ?? '').trim();
    const receiverAddress = String(raw.receiverAddress ?? '').trim();

    const lengthCm = Number(raw.lengthCm) || 0;
    const widthCm = Number(raw.widthCm) || 0;
    const heightCm = Number(raw.heightCm) || 0;
    const actualWeightKg = Number(raw.actualWeightKg) || 0;
    const codAmount = Number(raw.codAmount) || 0;
    const declaredValue = Number(raw.declaredValue) || 0;

    const cargoType = normalizeCargoType(String(raw.cargoType ?? 'NORMAL'));
    const vehicleType = normalizeVehicleType(String(raw.vehicleType ?? 'VAN'));
    const serviceSpeed = normalizeSpeed(String(raw.serviceSpeed ?? 'STANDARD'));

    if (receiverName.length < 2) {
      errors.push('Tên người nhận không hợp lệ');
      errorFields.push('receiverName');
    }
    if (!isValidVnPhone(receiverPhone)) {
      errors.push('Lỗi SĐT (phải đủ 10 số, bắt đầu bằng 0)');
      errorFields.push('receiverPhone');
    }

    const originProv = matchProvince(originProvinceText, provinces);
    if (!originProv) {
      errors.push('Không khớp Mốc Tỉnh gửi');
      errorFields.push('originProvince');
    }
    const destProv = matchProvince(destProvinceText, provinces);
    if (!destProv) {
      errors.push('Không khớp Mốc Tỉnh đến');
      errorFields.push('destProvince');
    }
    if (receiverAddress.length < 5) {
      errors.push('Thiếu địa chỉ chi tiết');
      errorFields.push('receiverAddress');
    }
    if (
      lengthCm <= 0 ||
      widthCm <= 0 ||
      heightCm <= 0 ||
      lengthCm > 600 ||
      widthCm > 600 ||
      heightCm > 600
    ) {
      errors.push('Kích thước D×R×C phải 1–600 cm');
      errorFields.push('dimensions');
    }
    if (actualWeightKg <= 0 || actualWeightKg > 30000) {
      errors.push('Khối lượng phải >0 và <= 30.000 kg');
      errorFields.push('actualWeightKg');
    }
    if (codAmount < 0 || codAmount > 100_000_000) {
      errors.push('COD vượt 100 triệu VNĐ');
      errorFields.push('codAmount');
    }

    const vCheck = isVehicleAllowed(vehicleType, {
      cargoType,
      actualWeightKg,
      lengthCm,
      widthCm,
      heightCm,
      originProvinceId: originProv?.id,
      destProvinceId: destProv?.id,
      serviceSpeed,
    });
    if (!vCheck.allowed) {
      const prefix = vehicleType === 'MOTORBIKE' ? 'Chặn Xe máy' : 'Không hợp lệ phương tiện';
      errors.push(`${prefix}: ${vCheck.reason}`);
      errorFields.push('vehicleType');
    }

    let estimatedFee = 0;
    if (errors.length === 0 && originProv && destProv) {
      const q = calculatePricingQuote(
        {
          originProvinceId: originProv.id,
          destProvinceId: destProv.id,
          lengthCm,
          widthCm,
          heightCm,
          actualWeightKg,
          cargoType,
          serviceSpeed,
          vehicleType,
          pricingModel: 'ZONE_WEIGHT',
          customerTier,
          declaredValue,
          codAmount,
        },
        provinces,
        rules,
        surcharges,
      );
      estimatedFee = q.totalShippingFee;
      validCount++;
      totalEstimatedFee += estimatedFee;
      totalCodAmount += codAmount;
    } else {
      errorCount++;
    }

    return {
      rowNumber: idx + 2,
      receiverName,
      receiverPhone,
      originProvinceText,
      originProvinceId: originProv?.id,
      destProvinceText,
      destProvinceId: destProv?.id,
      receiverAddress,
      lengthCm,
      widthCm,
      heightCm,
      actualWeightKg,
      cargoType,
      vehicleType,
      serviceSpeed,
      codAmount,
      declaredValue,
      estimatedFee,
      errors,
      errorFields,
    };
  });

  return {
    rows,
    validCount,
    errorCount,
    totalEstimatedFee,
    totalCodAmount,
  };
}

function mapSpreadsheetRecord(record: Record<string, unknown>): RawImportRow {
  const get = (...keys: string[]) => {
    for (const k of keys) {
      if (record[k] !== undefined && record[k] !== '') return record[k];
    }
    return undefined;
  };

  return {
    receiverName: get('receiverName', 'Người nhận', 'Nguoi nhan'),
    receiverPhone: get('receiverPhone', 'Số điện thoại', 'SDT', 'SĐT'),
    originProvince: get('originProvince', 'Mốc Tỉnh đi', 'Tỉnh đi') ?? 'Hà Nội',
    destProvince: get('destProvince', 'Mốc Tỉnh đến', 'Tỉnh đến'),
    receiverAddress: get('receiverAddress', 'Địa chỉ chi tiết', 'Địa chỉ'),
    lengthCm: get('lengthCm', 'Dài (cm)', 'Dài') ?? 30,
    widthCm: get('widthCm', 'Rộng (cm)', 'Rộng') ?? 20,
    heightCm: get('heightCm', 'Cao (cm)', 'Cao') ?? 15,
    actualWeightKg: get('actualWeightKg', 'Khối lượng (kg)', 'Khối lượng') ?? 2,
    cargoType: get('cargoType', 'Loại hàng hóa', 'Loại hàng') ?? 'NORMAL',
    vehicleType: get('vehicleType', 'Loại xe', 'Phương tiện') ?? 'VAN',
    serviceSpeed: get('serviceSpeed', 'Gói tốc độ', 'Tốc độ') ?? 'STANDARD',
    codAmount: get('codAmount', 'Tiền COD', 'COD') ?? 0,
    declaredValue: get('declaredValue', 'Giá trị khai báo') ?? 0,
  };
}

export async function parseOrderSpreadsheetFile(
  file: File,
  provinces: Province[],
  rules: PricingRule[],
  surcharges: SurchargeConfig[],
  customerTier: CustomerTier,
): Promise<ImportParseResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('Không tìm thấy sheet dữ liệu trong tệp.');
  }
  const sheet = wb.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  if (json.length === 0) {
    throw new Error('Tệp không có dòng dữ liệu nào.');
  }
  const rawRows = json.map(mapSpreadsheetRecord);
  return parseAndValidateOrderRows(
    rawRows,
    provinces,
    rules,
    surcharges,
    customerTier,
  );
}

export function createSampleDemoImportRows(): RawImportRow[] {
  return [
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
      receiverPhone: '091234',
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
      destProvince: 'Tinh_Khong_Ton_Tai',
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
      receiverAddress: '88 Lạch Tray, Ngô Quyền',
      lengthCm: 120,
      widthCm: 90,
      heightCm: 80,
      actualWeightKg: 85,
      cargoType: 'BULKY',
      vehicleType: 'MOTORBIKE',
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
      codAmount: 150000000,
    },
    {
      receiverName: 'Vũ Thanh Tùng',
      receiverPhone: '0966778899',
      originProvince: 'Hà Nội',
      destProvince: 'Nghệ An',
      receiverAddress: '20 Quang Trung, TP. Vinh',
      lengthCm: 35,
      widthCm: 25,
      heightCm: 20,
      actualWeightKg: 3.5,
      cargoType: 'NORMAL',
      vehicleType: 'TRUCK_2T',
      serviceSpeed: 'STANDARD',
      codAmount: 650000,
    },
  ];
}

export function downloadSampleTemplateXlsx(): void {
  const sample = [
    {
      'Người nhận': 'Trần Văn Bình',
      'Số điện thoại': '0981234567',
      'Mốc Tỉnh đi': 'Hà Nội',
      'Mốc Tỉnh đến': 'Đà Nẵng',
      'Địa chỉ chi tiết': '45 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
      'Dài (cm)': 30,
      'Rộng (cm)': 20,
      'Cao (cm)': 15,
      'Khối lượng (kg)': 2.5,
      'Loại hàng hóa': 'NORMAL',
      'Loại xe': 'TRUCK_2T',
      'Gói tốc độ': 'STANDARD',
      'Tiền COD': 850000,
    },
    {
      'Người nhận': 'Vũ Thanh Tùng',
      'Số điện thoại': '0966778899',
      'Mốc Tỉnh đi': 'Hà Nội',
      'Mốc Tỉnh đến': 'Nghệ An',
      'Địa chỉ chi tiết': '20 Quang Trung, TP. Vinh, Nghệ An',
      'Dài (cm)': 35,
      'Rộng (cm)': 25,
      'Cao (cm)': 20,
      'Khối lượng (kg)': 3.5,
      'Loại hàng hóa': 'FRAGILE',
      'Loại xe': 'VAN',
      'Gói tốc độ': 'FAST',
      'Tiền COD': 650000,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Don_SuperFast');
  XLSX.writeFile(wb, 'superfast_mau_nhap_van_don.xlsx');
}

export function downloadErrorRowsXlsx(rows: ValidatedImportRow[]): void {
  const errorRows = rows
    .filter((r) => r.errors.length > 0)
    .map((r) => ({
      Dòng: r.rowNumber,
      'Người nhận': r.receiverName,
      'Số điện thoại': r.receiverPhone,
      'Mốc Tỉnh đến': r.destProvinceText,
      'Địa chỉ chi tiết': r.receiverAddress,
      'Tiền COD': r.codAmount,
      'Lý do lỗi': r.errors.join('; '),
    }));
  const ws = XLSX.utils.json_to_sheet(errorRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dong_Loi');
  XLSX.writeFile(wb, 'superfast_danh_sach_dong_loi.xlsx');
}
