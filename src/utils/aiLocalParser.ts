import type {
  CargoType,
  NewsArticle,
  Order,
  Province,
  RoadVehicleType,
  ServiceSpeed,
  Hub,
} from '../types/domain';
import { removeAccents, formatVnd } from './format';

export interface ParsedOrderSuggestion {
  originProvinceId: string;
  originProvinceName: string;
  destProvinceId: string;
  destProvinceName: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  actualWeightKg: number;
  cargoType: CargoType;
  serviceSpeed: ServiceSpeed;
  vehicleType: RoadVehicleType;
  codAmount: number;
}

export function parseOrderFromTextLocal(
  rawText: string,
  provinces: Province[],
): ParsedOrderSuggestion {
  const text = rawText.trim();
  const norm = removeAccents(text);

  const phoneMatch = text.match(/0\d{9}/);
  const receiverPhone = phoneMatch ? phoneMatch[0] : '0987654321';

  let actualWeightKg = 2.5;
  const weightMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|ki|kí|can|cân)/i);
  if (weightMatch) {
    const parsedW = Number(weightMatch[1].replace(',', '.'));
    if (Number.isFinite(parsedW) && parsedW > 0) actualWeightKg = parsedW;
  }

  let codAmount = 0;
  const trMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu)(?:\s*(\d+))?/i);
  if (trMatch) {
    codAmount = Math.round(Number(trMatch[1].replace(',', '.')) * 1_000_000);
    if (trMatch[2]) {
      const tail = trMatch[2];
      codAmount += Math.round(Number(tail) * Math.pow(10, 6 - tail.length));
    }
  } else {
    const kMatch = text.match(/(?:cod|thu\s*h[ộo])\D{0,10}(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|vnđ|vnd|đ)?/i);
    if (kMatch) {
      const v = Number(kMatch[1].replace(',', '.'));
      const unit = (kMatch[2] || '').toLowerCase();
      codAmount =
        unit.startsWith('k') || unit.startsWith('ng') || v < 10_000
          ? Math.round(v * 1000)
          : Math.round(v);
    }
  }

  let cargoType: CargoType = 'NORMAL';
  if (norm.includes('de vo') || norm.includes('thuy tinh')) cargoType = 'FRAGILE';
  else if (norm.includes('lanh') || norm.includes('thuc pham')) cargoType = 'COLD_CHAIN';
  else if (norm.includes('cong kenh') || norm.includes('qua kho')) cargoType = 'BULKY';
  else if (norm.includes('gia tri cao') || norm.includes('laptop')) cargoType = 'HIGH_VALUE';

  let serviceSpeed: ServiceSpeed = 'STANDARD';
  if (norm.includes('hoa toc') || norm.includes('gap')) serviceSpeed = 'EXPRESS';
  else if (norm.includes('nhanh')) serviceSpeed = 'FAST';
  else if (norm.includes('tiet kiem')) serviceSpeed = 'ECONOMY';

  const findIndex = (p: Province): number => {
    const pNorm = removeAccents(p.name);
    const idx = norm.indexOf(pNorm);
    if (idx >= 0) return idx;
    if (p.code === 'HCM') {
      const s = norm.indexOf('sai gon');
      if (s >= 0) return s;
      const h = norm.indexOf('hcm');
      if (h >= 0) return h;
    }
    if (p.code === 'HN') {
      const h = norm.indexOf(' hn');
      if (h >= 0) return h;
    }
    return Number.MAX_SAFE_INTEGER;
  };

  const matched = provinces
    .map((p) => ({ p, idx: findIndex(p) }))
    .filter((x) => x.idx < Number.MAX_SAFE_INTEGER)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.p);

  const origin =
    matched[0] ?? provinces.find((p) => p.id === 'prov-hn') ?? provinces[0];
  const dest =
    matched.length >= 2
      ? matched[matched.length - 1]
      : provinces.find((p) => p.id === 'prov-dn') ?? provinces[1];

  const nameMatch = text.match(/(?:cho|nguoi nhan|gửi cho|gui cho)\s+([^\d,\n]{2,35})/i);
  const receiverName = nameMatch
    ? nameMatch[1].replace(/\b(?:sđt|sdt)\b/gi, '').trim()
    : 'Khách nhận hàng';

  // Strip phone, weight, and COD suffixes first so weight numerals (e.g. "3.5kg") never shadow the street number
  const addrSource = text
    .replace(/0\d{9}/g, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:kg|kí|ki|cân|can)\b/gi, ' ')
    .replace(/(?:cod|thu\s*h[ộo])[\s\S]*$/i, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:tr|triệu|trieu)\b(?:\s*\d+)?/gi, ' ');
  const addrMatch = addrSource.match(
    /(?:\b(?:vào|vao|đến|den|tại|tai)\s+|địa\s*chỉ[:\s]+)?(\d{1,5}(?:\/\d{1,4})?\s+[^\d,\n;]{3,65}?)(?=\s+(?:cho|người nhận|nguoi nhan|sđt|sdt)\b|$)/i,
  );
  const receiverAddress =
    addrMatch && addrMatch[1].trim().length >= 6
      ? addrMatch[1].replace(/[,\s]+$/, '').trim()
      : `Trung tâm ${dest.name}`;

  const vehicleType: RoadVehicleType =
    cargoType === 'BULKY' || actualWeightKg > 50
      ? actualWeightKg > 800
        ? 'TRUCK_2T'
        : 'VAN'
      : 'TRUCK_2T';

  return {
    originProvinceId: origin.id,
    originProvinceName: origin.name,
    destProvinceId: dest.id,
    destProvinceName: dest.name,
    receiverName,
    receiverPhone,
    receiverAddress,
    actualWeightKg,
    cargoType,
    serviceSpeed,
    vehicleType,
    codAmount,
  };
}

export function runOfflineAiChatFallback(
  message: string,
  opts: {
    provinces: Province[];
    hubs: Hub[];
    orders: Order[];
    newsArticles?: NewsArticle[];
  },
): {
  reply: string;
  toolsInvoked: string[];
  extractedOrder: Record<string, unknown> | null;
} {
  const norm = removeAccents(message);
  const toolsInvoked: string[] = [];
  let extractedOrder: Record<string, unknown> | null = null;
  const parts: string[] = [];

  const wb = message.match(/SFD-\d{4}-\d{4,6}/i);
  if (wb) {
    toolsInvoked.push('track_waybill (Local Cache)');
    const found = opts.orders.find(
      (o) => o.waybillCode.toUpperCase() === wb[0].toUpperCase(),
    );
    parts.push(
      found
        ? `📦 Vận đơn ${found.waybillCode}: trạng thái ${found.status} • Phí ${formatVnd(found.totalShippingFee)} • COD ${formatVnd(found.codAmount)} • ETA: ${found.etaLabel}.`
        : `Không tìm thấy vận đơn ${wb[0].toUpperCase()}.`,
    );
  }

  if (
    norm.includes('tao don') ||
    norm.includes('giao gap') ||
    norm.includes('gui hang') ||
    /0\d{9}/.test(message)
  ) {
    toolsInvoked.push('parse_order_from_text');
    const parsed = parseOrderFromTextLocal(message, opts.provinces);
    extractedOrder = parsed as unknown as Record<string, unknown>;
    parts.push(
      `📝 Bóc tách đơn: ${parsed.originProvinceName} → ${parsed.destProvinceName}, ${parsed.receiverName} (${parsed.receiverPhone}), ${parsed.actualWeightKg} kg (${parsed.cargoType}), COD ${formatVnd(parsed.codAmount)}.`,
    );
  }

  if (
    norm.includes('buu cuc') ||
    norm.includes('diem gui') ||
    (norm.includes('kho ') && !norm.includes('kho ngoai quan'))
  ) {
    toolsInvoked.push('search_hubs (RAM)');
    const hub = opts.hubs.find((h) =>
      norm.includes(removeAccents(h.provinceName)),
    );
    if (hub) {
      parts.push(
        `🏢 ${hub.hubCode}: ${hub.name} — ${hub.address} (${hub.workingHours}).`,
      );
    }
  }

  if (
    norm.includes('chon xe') ||
    norm.includes('loai xe') ||
    norm.includes('xe may') ||
    norm.includes('xe van') ||
    norm.includes('xe tai') ||
    norm.includes('container') ||
    norm.includes('dong goi') ||
    norm.includes('de vo') ||
    norm.includes('cong kenh') ||
    norm.includes('so sanh xe')
  ) {
    toolsInvoked.push('compare_vehicles_and_packaging');
    parts.push(
      '🚚 Đội xe 5 loại & Đóng gói: Xe máy (≤50kg, tự chặn BULKY/>50kg/>80cm); Xe Van (≤800kg) hợp hàng dễ vỡ/nội đô; Tải 2T/5–10T/Container cho hàng nặng/FTL. Hàng dễ vỡ cần quấn xốp nổ 2–3 lớp + thùng carton 5 lớp.',
    );
  }

  if (
    norm.includes('chinh sach') ||
    norm.includes('chiet khau') ||
    norm.includes('uu dai') ||
    norm.includes('cod') ||
    norm.includes('excel') ||
    norm.includes('import') ||
    norm.includes('hoan hang') ||
    norm.includes('sua don') ||
    norm.includes('huy don')
  ) {
    toolsInvoked.push('get_platform_policies_and_guides');
    parts.push(
      '📋 Chính sách: Cá nhân (0%), Shop TMĐT (8%), B2B Enterprise (15% + công nợ tháng). Sửa/hủy đơn trước khi lấy hàng (FR-09), giao lại tối đa 3 lần, Import Excel 500 dòng/lượt. Hotline 0368318206.',
    );
  }

  if (
    norm.includes('tin tuc') ||
    norm.includes('bai bao') ||
    norm.includes('kho ngoai quan') ||
    norm.includes('lich tet') ||
    norm.includes('acfta')
  ) {
    toolsInvoked.push('search_logistics_news');
    const items = (opts.newsArticles ?? []).filter((n) => n.active).slice(0, 3);
    if (items.length > 0) {
      parts.push(
        `📰 Tin mới (${(opts.newsArticles ?? []).length} bài): ${items.map((n) => `"${n.title}" (${n.publishedDate})`).join(' • ')}. Xem thêm tại /tin-tuc.`,
      );
    }
  }

  if (parts.length === 0) {
    parts.push(
      'Mình là Trợ lý AI Super Fast Delivery (8 kỹ năng: Tra đơn, Tính 4 gói cước, Chọn xe & Đóng gói, Chính sách Shop/COD, Tin tức Logistics, Tìm ~1.000 bưu cục, Bóc tách đơn, Vận hành). Gắn Gemini API Key 3.8 Flash ở nút 🔑 phía trên để mở khóa tư vấn chuyên sâu không giới hạn!',
    );
  }

  return {
    reply: parts.join('\n\n'),
    toolsInvoked,
    extractedOrder,
  };
}
