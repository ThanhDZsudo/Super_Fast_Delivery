import type { RoutePoint } from '../types/domain';

// Accurate simplified Vietnam mainland outline ([lng, lat])
export const VIETNAM_MAINLAND_POLYGON: RoutePoint[] = [
  [108.05, 21.53], // Móng Cái
  [107.65, 21.58],
  [107.18, 21.85], // Lạng Sơn
  [106.76, 22.02],
  [106.66, 22.86], // Cao Bằng
  [105.75, 23.02],
  [105.33, 23.39], // Hà Giang
  [104.22, 22.79],
  [103.95, 22.52], // Lào Cai
  [103.05, 22.78], // Lai Châu
  [102.14, 22.4],  // Apachai
  [102.85, 21.45], // Điện Biên
  [103.85, 21.02], // Sơn La
  [104.65, 20.68],
  [104.88, 19.72], // Thanh Hóa border
  [104.12, 19.25],
  [105.12, 18.62], // Nghệ An border
  [105.75, 17.68],
  [106.48, 16.95], // Quảng Bình/Quảng Trị
  [107.38, 16.18],
  [107.56, 15.15], // Kon Tum border
  [107.45, 13.85], // Gia Lai
  [107.55, 12.62], // Đắk Lắk
  [107.12, 11.95], // Đắk Nông / Bình Phước
  [106.12, 11.58], // Tây Ninh
  [105.85, 10.95], // Long An
  [105.05, 10.72], // An Giang
  [104.48, 10.38], // Hà Tiên
  [105.08, 9.95],  // Rạch Giá
  [104.85, 9.18],
  [104.78, 8.62],  // Mũi Cà Mau
  [105.28, 8.75],
  [105.85, 9.25],  // Bạc Liêu
  [106.58, 9.95],  // Trà Vinh / Bến Tre
  [106.82, 10.38], // Cần Giờ / Vũng Tàu
  [107.48, 10.58],
  [108.15, 10.92], // Phan Thiết
  [109.02, 11.56], // Ninh Thuận
  [109.25, 12.25], // Nha Trang
  [109.38, 13.08], // Phú Yên
  [109.25, 13.82], // Quy Nhơn
  [108.95, 15.12], // Quảng Ngãi
  [108.28, 16.08], // Đà Nẵng
  [107.98, 16.32],
  [107.52, 16.65], // Huế
  [106.68, 17.52], // Đồng Hới
  [106.05, 18.38], // Hà Tĩnh
  [105.78, 18.92], // Vinh
  [105.95, 19.75], // Thanh Hóa
  [106.18, 20.32], // Nam Định / Thái Bình
  [106.76, 20.82], // Hải Phòng
  [107.18, 20.98], // Hạ Long
  [108.05, 21.53],
];

export const PHU_QUOC_POLYGON: RoutePoint[] = [
  [103.92, 10.42],
  [104.06, 10.4],
  [104.05, 10.12],
  [103.96, 10.02],
  [103.88, 10.18],
  [103.92, 10.42],
];

export const HOANG_SA_ISLANDS: { name: string; lng: number; lat: number }[] = [
  { name: 'Đảo Hoàng Sa', lng: 111.61, lat: 16.53 },
  { name: 'Đảo Phú Lâm', lng: 112.34, lat: 16.83 },
  { name: 'Đảo Quang Hòa', lng: 111.71, lat: 16.45 },
  { name: 'Đảo Tri Tôn', lng: 111.2, lat: 15.78 },
  { name: 'Đảo Linh Côn', lng: 112.73, lat: 16.66 },
];

export const TRUONG_SA_ISLANDS: { name: string; lng: number; lat: number }[] = [
  { name: 'Đảo Trường Sa', lng: 111.92, lat: 8.64 },
  { name: 'Đảo Song Tử Tây', lng: 114.33, lat: 11.43 },
  { name: 'Đảo Sinh Tồn', lng: 114.33, lat: 9.88 },
  { name: 'Đảo Nam Yết', lng: 114.36, lat: 10.18 },
  { name: 'Đảo Phan Vinh', lng: 113.68, lat: 8.98 },
  { name: 'Đảo An Bang', lng: 112.9, lat: 7.89 },
];

export const VIETNAM_EXPRESSWAY_BACKBONE: RoutePoint[] = [
  [105.8542, 21.0285], // Hà Nội
  [105.9745, 20.2506], // Ninh Bình
  [105.7852, 19.8067], // Thanh Hóa
  [105.6813, 18.6796], // Nghệ An
  [105.8877, 18.3559], // Hà Tĩnh
  [106.6223, 17.4689], // Quảng Bình
  [107.1003, 16.8163], // Quảng Trị
  [107.5909, 16.4637], // Huế
  [108.2022, 16.0544], // Đà Nẵng
  [108.8044, 15.1214], // Quảng Ngãi
  [109.2197, 13.7829], // Bình Định
  [109.0929, 13.0882], // Phú Yên
  [109.1967, 12.2388], // Khánh Hòa
  [108.9886, 11.5643], // Ninh Thuận
  [108.1021, 10.9289], // Bình Thuận
  [106.8427, 10.9574], // Đồng Nai
  [106.6297, 10.8231], // TP.HCM
  [106.36, 10.36],     // Tiền Giang
  [105.7469, 10.0452], // Cần Thơ
  [105.1524, 9.1769],  // Cà Mau
];

export interface GeoLabelPoint {
  text: string;
  lng: number;
  lat: number;
  kind: 'COUNTRY' | 'SEA' | 'ARCHIPELAGO';
}

export const VIETNAM_SOVEREIGNTY_LABELS: GeoLabelPoint[] = [
  { text: 'VIỆT NAM', lng: 105.4, lat: 19.8, kind: 'COUNTRY' },
  { text: 'VIỆT NAM', lng: 107.6, lat: 13.4, kind: 'COUNTRY' },
  { text: 'Vịnh Bắc Bộ', lng: 107.9, lat: 19.6, kind: 'SEA' },
  { text: 'BIỂN ĐÔNG', lng: 112.2, lat: 13.6, kind: 'SEA' },
  { text: 'Vịnh Thái Lan', lng: 103.1, lat: 9.6, kind: 'SEA' },
  { text: 'Quần đảo Hoàng Sa (Việt Nam)', lng: 112.1, lat: 16.5, kind: 'ARCHIPELAGO' },
  { text: 'Quần đảo Trường Sa (Việt Nam)', lng: 114.2, lat: 9.6, kind: 'ARCHIPELAGO' },
];

export const VIETNAM_BOUNDS = {
  minLng: 101.2,
  maxLng: 118.2,
  minLat: 6.8,
  maxLat: 24.2,
};
