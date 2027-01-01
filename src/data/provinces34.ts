import type { Province } from '../types/domain';

// Cơ cấu 34 đơn vị hành chính cấp tỉnh Việt Nam (cập nhật 2026 theo Nghị quyết 202/2025/QH15:
// 9 Thành phố trực thuộc Trung ương + 25 Tỉnh; bỏ cấp huyện -> cấp dưới tỉnh là Phường/Xã/Đặc khu).
export const PROVINCES_34: Province[] = [
  // 9 THÀNH PHỐ TRỰC THUỘC TRUNG ƯƠNG
  { id: 'prov-hn', code: 'HN', name: 'Hà Nội', region: 'NORTH', unitType: 'CITY', centerLat: 21.0285, centerLng: 105.8542, isRemote: false, active: true },
  { id: 'prov-hp', code: 'HP', name: 'Hải Phòng', region: 'NORTH', unitType: 'CITY', centerLat: 20.8449, centerLng: 106.6881, isRemote: false, active: true },
  { id: 'prov-qn', code: 'QN', name: 'Quảng Ninh', region: 'NORTH', unitType: 'CITY', centerLat: 20.9712, centerLng: 107.0448, isRemote: false, active: true },
  { id: 'prov-bn', code: 'BN', name: 'Bắc Ninh', region: 'NORTH', unitType: 'CITY', centerLat: 21.1861, centerLng: 106.0763, isRemote: false, active: true },
  { id: 'prov-hue', code: 'HUE', name: 'Huế', region: 'CENTRAL', unitType: 'CITY', centerLat: 16.4637, centerLng: 107.5909, isRemote: false, active: true },
  { id: 'prov-dn', code: 'DN', name: 'Đà Nẵng', region: 'CENTRAL', unitType: 'CITY', centerLat: 16.0544, centerLng: 108.2022, isRemote: false, active: true },
  { id: 'prov-hcm', code: 'HCM', name: 'TP. Hồ Chí Minh', region: 'SOUTH', unitType: 'CITY', centerLat: 10.8231, centerLng: 106.6297, isRemote: false, active: true },
  { id: 'prov-dna', code: 'DNA', name: 'Đồng Nai', region: 'SOUTH', unitType: 'CITY', centerLat: 10.9574, centerLng: 106.8427, isRemote: false, active: true },
  { id: 'prov-ct', code: 'CT', name: 'Cần Thơ', region: 'SOUTH', unitType: 'CITY', centerLat: 10.0452, centerLng: 105.7469, isRemote: false, active: true },

  // 25 TỈNH
  { id: 'prov-tq', code: 'TQ', name: 'Tuyên Quang', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.8236, centerLng: 105.2142, isRemote: false, active: true },
  { id: 'prov-cb', code: 'CB', name: 'Cao Bằng', region: 'NORTH', unitType: 'PROVINCE', centerLat: 22.6657, centerLng: 106.2579, isRemote: true, active: true },
  { id: 'prov-lch', code: 'LCH', name: 'Lai Châu', region: 'NORTH', unitType: 'PROVINCE', centerLat: 22.3964, centerLng: 103.4582, isRemote: true, active: true },
  { id: 'prov-lc', code: 'LC', name: 'Lào Cai', region: 'NORTH', unitType: 'PROVINCE', centerLat: 22.4856, centerLng: 103.9707, isRemote: true, active: true },
  { id: 'prov-tn', code: 'TN', name: 'Thái Nguyên', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.5672, centerLng: 105.8252, isRemote: false, active: true },
  { id: 'prov-db', code: 'DB', name: 'Điện Biên', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.386, centerLng: 103.023, isRemote: true, active: true },
  { id: 'prov-ls', code: 'LS', name: 'Lạng Sơn', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.8537, centerLng: 106.7615, isRemote: true, active: true },
  { id: 'prov-sl', code: 'SL', name: 'Sơn La', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.3256, centerLng: 103.9188, isRemote: true, active: true },
  { id: 'prov-pt', code: 'PT', name: 'Phú Thọ', region: 'NORTH', unitType: 'PROVINCE', centerLat: 21.3227, centerLng: 105.402, isRemote: false, active: true },
  { id: 'prov-hy', code: 'HY', name: 'Hưng Yên', region: 'NORTH', unitType: 'PROVINCE', centerLat: 20.6464, centerLng: 106.0511, isRemote: false, active: true },
  { id: 'prov-nb', code: 'NB', name: 'Ninh Bình', region: 'NORTH', unitType: 'PROVINCE', centerLat: 20.2506, centerLng: 105.9745, isRemote: false, active: true },
  { id: 'prov-th', code: 'TH', name: 'Thanh Hóa', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 19.8067, centerLng: 105.7852, isRemote: false, active: true },
  { id: 'prov-na', code: 'NA', name: 'Nghệ An', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 18.6796, centerLng: 105.6813, isRemote: false, active: true },
  { id: 'prov-ht', code: 'HT', name: 'Hà Tĩnh', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 18.3559, centerLng: 105.8877, isRemote: false, active: true },
  { id: 'prov-qt', code: 'QT', name: 'Quảng Trị', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 17.4689, centerLng: 106.6223, isRemote: false, active: true },
  { id: 'prov-qng', code: 'QNG', name: 'Quảng Ngãi', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 15.1214, centerLng: 108.8044, isRemote: false, active: true },
  { id: 'prov-gl', code: 'GL', name: 'Gia Lai', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 13.7829, centerLng: 109.2197, isRemote: false, active: true },
  { id: 'prov-kh', code: 'KH', name: 'Khánh Hòa', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 12.2388, centerLng: 109.1967, isRemote: false, active: true },
  { id: 'prov-dl', code: 'DL', name: 'Đắk Lắk', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 12.6667, centerLng: 108.05, isRemote: false, active: true },
  { id: 'prov-ld', code: 'LD', name: 'Lâm Đồng', region: 'CENTRAL', unitType: 'PROVINCE', centerLat: 11.9404, centerLng: 108.4583, isRemote: false, active: true },
  { id: 'prov-tni', code: 'TNI', name: 'Tây Ninh', region: 'SOUTH', unitType: 'PROVINCE', centerLat: 11.3105, centerLng: 106.0983, isRemote: false, active: true },
  { id: 'prov-dt', code: 'DT', name: 'Đồng Tháp', region: 'SOUTH', unitType: 'PROVINCE', centerLat: 10.4592, centerLng: 105.6329, isRemote: false, active: true },
  { id: 'prov-vl', code: 'VL', name: 'Vĩnh Long', region: 'SOUTH', unitType: 'PROVINCE', centerLat: 10.2537, centerLng: 105.9722, isRemote: false, active: true },
  { id: 'prov-ag', code: 'AG', name: 'An Giang', region: 'SOUTH', unitType: 'PROVINCE', centerLat: 10.3864, centerLng: 105.4352, isRemote: false, active: true },
  { id: 'prov-cm', code: 'CM', name: 'Cà Mau', region: 'SOUTH', unitType: 'PROVINCE', centerLat: 9.1769, centerLng: 105.1524, isRemote: true, active: true },
];

// Ánh xạ tương thích ngược 63 ID cũ (FE + BE legacy) -> 34 ID chuẩn 2026
export const LEGACY_TO_NEW_PROVINCE_ID: Record<string, string> = {
  'prov-hd': 'prov-hp',
  'prov-bg': 'prov-bn',
  'prov-tth': 'prov-hue',
  'prov-qnm': 'prov-dn',
  'prov-qna': 'prov-dn',
  'prov-bdg': 'prov-hcm',
  'prov-bdu': 'prov-hcm',
  'prov-brvt': 'prov-hcm',
  'prov-bp': 'prov-dna',
  'prov-hgia': 'prov-ct',
  'prov-hg2': 'prov-ct',
  'prov-st': 'prov-ct',
  'prov-hg': 'prov-tq',
  'prov-yb': 'prov-lc',
  'prov-bk': 'prov-tn',
  'prov-vp': 'prov-pt',
  'prov-hb': 'prov-pt',
  'prov-tb': 'prov-hy',
  'prov-hnam': 'prov-nb',
  'prov-nd': 'prov-nb',
  'prov-qb': 'prov-qt',
  'prov-qtr': 'prov-qt',
  'prov-kt': 'prov-qng',
  'prov-bdi': 'prov-gl',
  'prov-bd': 'prov-gl',
  'prov-nt': 'prov-kh',
  'prov-py': 'prov-dl',
  'prov-dno': 'prov-ld',
  'prov-bth': 'prov-ld',
  'prov-la': 'prov-tni',
  'prov-tnin': 'prov-tni',
  'prov-tg': 'prov-dt',
  'prov-btr': 'prov-vl',
  'prov-bt': 'prov-vl',
  'prov-tv': 'prov-vl',
  'prov-kg': 'prov-ag',
  'prov-bl': 'prov-cm',
};

export function resolveProvinceId(rawId: string | undefined | null): string {
  if (!rawId) return 'prov-hn';
  return LEGACY_TO_NEW_PROVINCE_ID[rawId] ?? rawId;
}
