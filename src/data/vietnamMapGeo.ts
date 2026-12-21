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
  [105.9130, 20.5450], // Phủ Lý (Hà Nam)
  [105.9300, 20.2100], // Ninh Bình / Tam Điệp
  [105.8500, 20.0600], // Bỉm Sơn (Thanh Hóa)
  [105.7500, 19.7900], // Đông Sơn (TP. Thanh Hóa — inland CT01)
  [105.6300, 19.4200], // Nghi Sơn Tây (CT01 inland)
  [105.6100, 19.2200], // Hoàng Mai inland
  [105.5450, 18.9700], // Diễn Châu (Nghệ An — inland CT01)
  [105.6150, 18.6700], // Tây TP. Vinh / Hưng Nguyên
  [105.6350, 18.5100], // Bãi Vọt (Đức Thọ)
  [105.8200, 18.3400], // Tây TP. Hà Tĩnh
  [106.0100, 18.2100], // Cẩm Xuyên inland
  [106.2700, 18.0600], // TX Kỳ Anh (inland bypass Vũng Áng)
  [106.3900, 17.9200], // Đèo Ngang
  [106.3800, 17.7500], // Ba Đồn / Bố Trạch inland
  [106.5400, 17.4600], // Vạn Ninh / Tây Đồng Hới
  [106.7500, 17.2200], // Lệ Thủy inland
  [106.9800, 17.0400], // Vĩnh Linh (Quảng Trị)
  [107.0600, 16.8100], // Tây Đông Hà (Cam Lộ)
  [107.3500, 16.5800], // Cam Lộ – La Sơn
  [107.6200, 16.3600], // La Sơn – Tây Huế
  [107.8200, 16.1800], // Bạch Mã / Nam Đông (west of Hải Vân)
  [108.1100, 16.0300], // Hòa Liên / Túy Loan (Đà Nẵng)
  [108.3500, 15.6200], // Tây Tam Kỳ (CT01)
  [108.7300, 15.1300], // Tây Quảng Ngãi (CT01)
  [108.9100, 14.8000], // Đức Phổ inland
  [108.9900, 14.4300], // Hoài Nhơn / Bồng Sơn
  [109.0400, 13.8400], // Diêu Trì / Tây Quy Nhơn
  [109.1400, 13.4300], // Sông Cầu Tây (Phú Yên)
  [109.2300, 13.0600], // Tây Tuy Hòa
  [109.3300, 12.8800], // Hầm Đèo Cả
  [109.2000, 12.7100], // Vạn Ninh (Khánh Hòa)
  [109.1200, 12.5000], // Ninh Hòa
  [109.0800, 12.2500], // Diên Khánh (Tây Nha Trang)
  [109.1000, 11.9800], // Cam Lâm (west of Cam Ranh Bay)
  [108.9200, 11.5800], // Tây Phan Rang (Ninh Thuận)
  [108.7300, 11.3300], // Tuy Phong (west of Cà Ná Bay)
  [108.5300, 11.2100], // Vĩnh Hảo
  [108.3000, 11.0900], // Bắc Bình inland
  [108.0100, 10.9700], // Tây Phan Thiết (Bình Thuận)
  [107.4600, 10.9100], // Xuân Lộc (Đồng Nai)
  [107.1200, 10.9400], // Dầu Giây
  [106.8427, 10.9574], // Long Thành / Biên Hòa
  [106.6297, 10.8231], // TP. Hồ Chí Minh
  [106.4800, 10.6400], // Bến Lức (Long An)
  [106.3500, 10.3700], // Trung Lương / Mỹ Tho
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

export const INDOCHINA_BACKDROP_POLYGON: RoutePoint[] = [
  [99.5, 24.4],
  [110.2, 24.4],
  [108.05, 21.53],
  [107.65, 21.58],
  [107.18, 21.85],
  [106.76, 22.02],
  [106.66, 22.86],
  [105.75, 23.02],
  [105.33, 23.39],
  [104.22, 22.79],
  [103.95, 22.52],
  [103.05, 22.78],
  [102.14, 22.4],
  [102.85, 21.45],
  [103.85, 21.02],
  [104.65, 20.68],
  [104.88, 19.72],
  [104.12, 19.25],
  [105.12, 18.62],
  [105.75, 17.68],
  [106.48, 16.95],
  [107.38, 16.18],
  [107.56, 15.15],
  [107.45, 13.85],
  [107.55, 12.62],
  [107.12, 11.95],
  [106.12, 11.58],
  [105.85, 10.95],
  [105.05, 10.72],
  [104.48, 10.38],
  [103.4, 10.65],
  [101.8, 12.4],
  [100.5, 13.5],
  [99.5, 10.5],
  [99.5, 24.4],
];

export const VIETNAM_BOUNDS = {
  minLng: 101.2,
  maxLng: 118.2,
  minLat: 6.8,
  maxLat: 24.2,
};

/**
 * Generates a realistic S-curve road polyline hugging Vietnam's expressway /
 * National Route 1A / Ho Chi Minh Highway corridor instead of drawing a straight
 * chord across Laos or Cambodia.
 */
export function buildVietnamCorridorPolyline(
  originPoint: RoutePoint,
  destPoint: RoutePoint,
  variant: 'CT01' | 'QL1A' | 'HCM' = 'CT01',
): RoutePoint[] {
  const [oLng, oLat] = originPoint;
  const [dLng, dLat] = destPoint;
  const latSpan = Math.abs(oLat - dLat);
  const lngSpan = Math.abs(oLng - dLng);

  // Local / intra-province or nearby delta hops
  if (latSpan < 0.55 && lngSpan < 0.75) {
    const midLng = (oLng + dLng) / 2;
    const midLat = (oLat + dLat) / 2;
    const bump = variant === 'QL1A' ? 0.04 : variant === 'HCM' ? -0.04 : 0.015;
    return [originPoint, [midLng + bump, midLat + bump * 0.4], destPoint];
  }

  // East-West Northern / Delta corridor without deep North-South backbone
  if (latSpan < 0.85 && lngSpan >= 0.75) {
    const isNorth = oLat > 19.5;
    const anchor: RoutePoint = isNorth
      ? [105.8542, 21.0285] // Hà Nội hub
      : [106.6297, 10.8231]; // TP.HCM hub
    const bend = variant === 'QL1A' ? 0.06 : variant === 'HCM' ? -0.08 : 0;
    return [
      originPoint,
      [anchor[0] + bend, anchor[1] + bend * 0.5],
      destPoint,
    ];
  }

  const goingSouth = oLat >= dLat;
  const minLat = Math.min(oLat, dLat);
  const maxLat = Math.max(oLat, dLat);

  // Filter backbone points strictly between endpoint latitudes
  const backboneSlice = VIETNAM_EXPRESSWAY_BACKBONE.filter(
    ([, lat]) => lat < maxLat - 0.12 && lat > minLat + 0.12,
  );
  const ordered = goingSouth ? backboneSlice : [...backboneSlice].reverse();

  const shiftPoint = ([lng, lat]: RoutePoint): RoutePoint => {
    if (variant === 'QL1A') {
      // Slightly east of CT01 inland expressway while staying strictly west of beaches/bays
      return [Number((lng + 0.025).toFixed(4)), lat];
    }
    if (variant === 'HCM') {
      // Shift west along Vietnam's inland foothills/Truong Son & Central Highlands, strictly inside VN borders
      const westShift =
        lat >= 16.0 ? -0.07 : lat >= 11.8 ? -0.26 : -0.14;
      return [Number((lng + westShift).toFixed(4)), lat];
    }
    return [lng, lat];
  };

  const points: RoutePoint[] = [originPoint];
  for (const wp of ordered) {
    const shifted = shiftPoint(wp);
    const prev = points[points.length - 1];
    if (
      Math.abs(prev[0] - shifted[0]) > 0.05 ||
      Math.abs(prev[1] - shifted[1]) > 0.05
    ) {
      points.push(shifted);
    }
  }
  points.push(destPoint);
  return points;
}
