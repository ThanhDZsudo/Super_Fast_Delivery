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
    let best = Number.MAX_SAFE_INTEGER;
    const idx = norm.indexOf(pNorm);
    if (idx >= 0) best = Math.min(best, idx);
    if (p.code === 'HCM') {
      for (const alias of ['tp ho chi minh', 'tp. ho chi minh', 'ho chi minh', 'sai gon', 'tphcm']) {
        const i = norm.indexOf(alias);
        if (i >= 0) best = Math.min(best, i);
      }
      const h = norm.match(/(?<![a-z0-9])hcm(?![a-z0-9])/);
      if (h?.index !== undefined) best = Math.min(best, h.index);
    } else if (p.code === 'HN') {
      const i = norm.indexOf('ha noi');
      if (i >= 0) best = Math.min(best, i);
      const h = norm.match(/(?<![a-z0-9])hn(?![a-z0-9])/);
      if (h?.index !== undefined) best = Math.min(best, h.index);
    } else if (p.code === 'DN') {
      const i = norm.indexOf('da nang');
      if (i >= 0) best = Math.min(best, i);
    } else if (p.code === 'HP') {
      const i = norm.indexOf('hai phong');
      if (i >= 0) best = Math.min(best, i);
    } else if (p.code === 'CT') {
      const i = norm.indexOf('can tho');
      if (i >= 0) best = Math.min(best, i);
    }
    return best;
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

  const hasEnoughInfo =
    matched.length > 0 ||
    Boolean(phoneMatch) ||
    Boolean(weightMatch) ||
    Boolean(addrMatch && addrMatch[1].trim().length >= 6) ||
    Boolean(nameMatch);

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
    hasEnoughInfo,
    provinceMentionCount: matched.length,
  } as ParsedOrderSuggestion & { hasEnoughInfo: boolean; provinceMentionCount: number };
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
    toolsInvoked.push('Tra vận đơn');
    const found = opts.orders.find(
      (o) => o.waybillCode.toUpperCase() === wb[0].toUpperCase(),
    );
    parts.push(
      found
        ? `📦 Vận đơn ${found.waybillCode}: trạng thái ${found.status} • Phí ${formatVnd(found.totalShippingFee)} • COD ${formatVnd(found.codAmount)} • ETA: ${found.etaLabel}.`
        : `Không tìm thấy vận đơn ${wb[0].toUpperCase()}.`,
    );
  }

  const parsed = parseOrderFromTextLocal(message, opts.provinces) as ParsedOrderSuggestion & {
    hasEnoughInfo?: boolean;
    provinceMentionCount?: number;
  };
  const looksLikeCreateOrder =
    norm.includes('tao don') ||
    norm.includes('giao gap') ||
    norm.includes('gui hang') ||
    norm.includes('boc tach') ||
    /0\d{9}/.test(message);

  if (looksLikeCreateOrder) {
    if (parsed.hasEnoughInfo) {
      toolsInvoked.push('Bóc tách tạo đơn');
      extractedOrder = parsed as unknown as Record<string, unknown>;
      parts.push(
        `📝 Đã bóc tách đơn: ${parsed.originProvinceName} → ${parsed.destProvinceName}, ${parsed.receiverName} (${parsed.receiverPhone}), ${parsed.actualWeightKg} kg (${parsed.cargoType}), COD ${formatVnd(parsed.codAmount)}.`,
      );
    } else {
      toolsInvoked.push('Hướng dẫn tạo đơn');
      parts.push(
        'Mình sẵn sàng hỗ trợ bạn tạo đơn nhanh! Bạn vui lòng nhắn rõ Tỉnh đi → Tỉnh đến, khối lượng (kg), địa chỉ và SĐT người nhận.\nVí dụ: "Gửi 5kg hàng dễ vỡ từ Hà Nội vào 120 Lê Lợi TP. Hồ Chí Minh cho anh Nam 0987654321 COD 1tr2".',
      );
    }
  } else if (
    norm.includes('tuyen') ||
    norm.includes('cuoc') ||
    norm.includes('bao nhieu') ||
    (parsed.provinceMentionCount ?? 0) >= 2
  ) {
    toolsInvoked.push('Tư vấn tuyến & cước');
    const isInter = parsed.originProvinceId !== parsed.destProvinceId;
    parts.push(
      `🚚 Tuyến ${parsed.originProvinceName} → ${parsed.destProvinceName} (${isInter ? 'Liên miền / Liên tỉnh đường bộ' : 'Nội tỉnh'} • Hàng ${parsed.actualWeightKg} kg):\n• Hỗ trợ cả 4 gói tốc độ (Hỏa tốc, Nhanh, Chuẩn, Tiết kiệm) và đội xe 5 phân khúc từ Xe máy đến Container FTL.\n• Bạn có thể nhắn thêm khối lượng, loại hàng hoặc địa chỉ + SĐT người nhận để mình báo cước và tạo đơn ngay trên tuyến này.`,
    );
  }

  if (
    norm.includes('buu cuc') ||
    norm.includes('diem gui') ||
    (norm.includes('kho ') && !norm.includes('kho ngoai quan'))
  ) {
    toolsInvoked.push('Tìm bưu cục');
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
    toolsInvoked.push('Tư vấn xe & đóng gói');
    parts.push(
      '🚚 Đội xe 5 loại & Đóng gói: Xe máy (≤50kg, tự chặn BULKY/>50kg/>80cm); Xe Van (≤800kg) hợp hàng dễ vỡ/nội đô; Tải 2T/5–10T/Container cho hàng nặng/FTL. Hàng dễ vỡ cần quấn xốp nổ 2–3 lớp + thùng carton 5 lớp.',
    );
  }

  const looksLikePolicy =
    norm.includes('chinh sach') ||
    norm.includes('chiet khau') ||
    norm.includes('uu dai') ||
    norm.includes('excel') ||
    norm.includes('import') ||
    norm.includes('hoan hang') ||
    norm.includes('sua don') ||
    norm.includes('huy don') ||
    (norm.includes('cod') && !looksLikeCreateOrder);

  if (looksLikePolicy) {
    toolsInvoked.push('Chính sách & hướng dẫn');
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
    toolsInvoked.push('Tin tức Logistics');
    const items = (opts.newsArticles ?? []).filter((n) => n.active).slice(0, 3);
    if (items.length > 0) {
      parts.push(
        `📰 Tin mới (${(opts.newsArticles ?? []).length} bài): ${items.map((n) => `"${n.title}" (${n.publishedDate})`).join(' • ')}. Xem thêm tại /tin-tuc.`,
      );
    }
  }

  if (parts.length === 0) {
    parts.push(
      'Mình là Trợ lý AI Super Fast Delivery. Bạn có thể hỏi mình về: tra cứu vận đơn (SFD-...), xem tuyến & cước đường bộ giữa 63 Tỉnh/TP, tạo đơn nhanh, tìm bưu cục gần nhất, tư vấn chọn xe/đóng gói hoặc chính sách dịch vụ!',
    );
  }

  return {
    reply: parts.join('\n\n'),
    toolsInvoked,
    extractedOrder,
  };
}
