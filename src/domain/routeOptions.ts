import type { Province, RouteOption, RoutePoint } from '../types/domain';
import { buildVietnamCorridorPolyline } from '../data/vietnamMapGeo';
import { HANOI_LONG_BIEN_TO_CAU_GIAY_ROUTE } from './trackingTelemetry';
import { computeStandardDistanceKm } from './pricing';

function formatDurationLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h <= 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}

export function generateAlternativeRoutes(
  origin: Province,
  dest: Province,
  isLocal: boolean,
): RouteOption[] {
  const oPt: RoutePoint = [origin.centerLng, origin.centerLat];
  const dPt: RoutePoint = [dest.centerLng, dest.centerLat];

  if (isLocal || origin.id === dest.id) {
    const centerLng = origin.centerLng;
    const centerLat = origin.centerLat;
    return [
      {
        id: 'route-local-1',
        name: 'Trục Đại lộ / Đường vành đai nhanh nhất',
        tag: 'Nhanh nhất',
        tagTone: 'green',
        distanceKm: 11.4,
        etaMinutes: 26,
        etaLabel: '26 phút',
        description: 'Ưu tiên đường thông thoáng, ít ngã tư giờ cao điểm.',
        polyline:
          origin.code === 'HN'
            ? HANOI_LONG_BIEN_TO_CAU_GIAY_ROUTE
            : [
                [centerLng + 0.04, centerLat + 0.015],
                [centerLng + 0.028, centerLat + 0.014],
                [centerLng + 0.014, centerLat + 0.011],
                [centerLng - 0.005, centerLat + 0.01],
                [centerLng - 0.026, centerLat + 0.009],
                [centerLng - 0.05, centerLat + 0.008],
              ],
      },
      {
        id: 'route-local-2',
        name: 'Tuyến Phố chính trung tâm',
        tag: 'Quãng ngắn nhất',
        tagTone: 'slate',
        distanceKm: 9.8,
        etaMinutes: 34,
        etaLabel: '34 phút',
        description: 'Đi xuyên nội đô, chú ý đèn tín hiệu giờ tan tầm.',
        polyline: [
          [centerLng + 0.04, centerLat + 0.015],
          [centerLng + 0.024, centerLat + 0.006],
          [centerLng + 0.008, centerLat - 0.002],
          [centerLng - 0.008, centerLat - 0.004],
          [centerLng - 0.029, centerLat + 0.002],
          [centerLng - 0.05, centerLat + 0.008],
        ],
      },
      {
        id: 'route-local-3',
        name: 'Đường tránh khu cấm tải',
        tag: 'An toàn xe tải',
        tagTone: 'blue',
        distanceKm: 14.2,
        etaMinutes: 32,
        etaLabel: '32 phút',
        description: 'Tránh tuyến cấm xe tải theo khung giờ nội thành.',
        polyline: [
          [centerLng + 0.04, centerLat + 0.015],
          [centerLng + 0.032, centerLat - 0.008],
          [centerLng + 0.018, centerLat - 0.024],
          [centerLng - 0.006, centerLat - 0.022],
          [centerLng - 0.032, centerLat - 0.008],
          [centerLng - 0.05, centerLat + 0.008],
        ],
      },
    ];
  }

  const baseKm = computeStandardDistanceKm(origin, dest);

  const isHNtoDN =
    (origin.code === 'HN' && dest.code === 'DN') ||
    (origin.code === 'DN' && dest.code === 'HN');

  const route1Km = isHNtoDN ? 764 : Math.max(30, Math.round(baseKm * 0.99));
  const route2Km = isHNtoDN ? 778 : Math.max(35, Math.round(baseKm * 1.02));
  const route3Km = isHNtoDN ? 812 : Math.max(40, Math.round(baseKm * 1.07));

  const eta1Min = isHNtoDN ? 800 : Math.round((route1Km / 58) * 60);
  const eta2Min = isHNtoDN ? 910 : Math.round((route2Km / 50) * 60);
  const eta3Min = isHNtoDN ? 965 : Math.round((route3Km / 48) * 60);

  return [
    {
      id: 'route-ct01',
      name: 'Tuyến 1: Cao tốc Bắc – Nam (CT01)',
      tag: 'Nhanh nhất',
      tagTone: 'green',
      distanceKm: route1Km,
      etaMinutes: eta1Min,
      etaLabel: formatDurationLabel(eta1Min),
      description: 'Có trạm thu phí • Đường cao tốc chuẩn xe tải chạy thẳng.',
      polyline: buildVietnamCorridorPolyline(oPt, dPt, 'CT01'),
    },
    {
      id: 'route-ql1a',
      name: 'Tuyến 2: Quốc lộ 1A (QL1A)',
      tag: 'Tránh phí cao tốc',
      tagTone: 'slate',
      distanceKm: route2Km,
      etaMinutes: eta2Min,
      etaLabel: formatDurationLabel(eta2Min),
      description: 'Đường quốc lộ truyền thống • Dễ tiếp nhiên liệu và nghỉ trạm.',
      polyline: buildVietnamCorridorPolyline(oPt, dPt, 'QL1A'),
    },
    {
      id: 'route-hcm',
      name: 'Tuyến 3: Đường Hồ Chí Minh',
      tag: 'Thoáng xe tải',
      tagTone: 'blue',
      distanceKm: route3Km,
      etaMinutes: eta3Min,
      etaLabel: formatDurationLabel(eta3Min),
      description: 'Tránh khu dân cư đông & trạm cân quốc lộ.',
      polyline: buildVietnamCorridorPolyline(oPt, dPt, 'HCM'),
    },
  ];
}
