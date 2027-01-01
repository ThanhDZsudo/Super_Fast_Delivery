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
import {
  findMentionedProvincesOrdered,
  normalizeGeoText,
} from './provinceAliases';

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
  depositAmount?: number;
  hasPhone?: boolean;
  hasWeight?: boolean;
  hasStreetAddress?: boolean;
  hasReceiverName?: boolean;
  hasEnoughInfo?: boolean;
  provinceMentionCount?: number;
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

const PHONE_REGEX = /(?<!\d)(?:\+?84|0)[235789](?:[\s.]?\d){8}(?!\d)/;
const WEIGHT_REGEX = /(\d+(?:[.,]\d+)?)\s*(?:kg|ki|kí|can|cân|ky|ký)\b/i;
const MONEY_HINT_REGEX = /(?:cod|thu\s*h[ộo]|c[ọo]c|\d+\s*(?:tr|tri[ệe]u|k\b))/i;

function parseMoneyExpr(expr: string): number {
  const clean = expr.trim();
  const trM = clean.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|tri[ệe]u|trieu)(?:\s*(\d+))?/i);
  if (trM) {
    let vnd = Math.round(Number(trM[1].replace(',', '.')) * 1_000_000);
    if (trM[2]) {
      const tail = trM[2];
      vnd += Math.round(Number(tail) * Math.pow(10, 6 - tail.length));
    }
    return vnd;
  }
  const kM = clean.match(/(\d+(?:[.,]\d+)?)\s*(k|ngh[ìi]n|ng[àa]n)\b/i);
  if (kM) {
    return Math.round(Number(kM[1].replace(',', '.')) * 1_000);
  }
  const fullM = clean.match(/(\d{1,3}(?:[.,]\d{3})+)/);
  if (fullM) {
    return Number(fullM[1].replace(/[.,]/g, ''));
  }
  const digits = clean.replace(/[^0-9.,]/g, '').replace(',', '.');
  if (!digits) return 0;
  const val = Number(digits);
  if (!Number.isFinite(val)) return 0;
  return val < 1_000 ? Math.round(val * 1_000) : Math.round(val);
}

export function selectVehicleForOrder(
  weightKg: number,
  cargoType: CargoType,
  isSameProvince = false,
  serviceSpeed: ServiceSpeed = 'STANDARD',
): RoadVehicleType {
  if (weightKg > 10_000) return 'TRUCK_CONTAINER';
  if (weightKg > 2_000) return 'TRUCK_5T';
  if (weightKg > 800) return 'TRUCK_2T';
  if (
    !isSameProvince ||
    cargoType === 'BULKY' ||
    cargoType === 'COLD_CHAIN' ||
    serviceSpeed === 'ECONOMY' ||
    weightKg > 30
  ) {
    return 'VAN';
  }
  return 'MOTORBIKE';
}

function detectCargoFromText(norm: string): CargoType {
  const safe = norm
    .replace(/\b(?:so|sdt)\s*dien\s*thoai\b/g, ' ')
    .replace(/\bdien\s*thoai\s*(?:lien\s*he|nguoi\s*nhan|khach)\b/g, ' ');
  if (
    safe.includes('de vo') ||
    safe.includes('thuy tinh') ||
    safe.includes('gom su') ||
    safe.includes('my pham')
  ) {
    return 'FRAGILE';
  }
  if (
    safe.includes('dong lanh') ||
    safe.includes('thuc pham') ||
    safe.includes('hai san') ||
    safe.includes('hang lanh') ||
    safe.includes('chuoi lanh')
  ) {
    return 'COLD_CHAIN';
  }
  if (
    safe.includes('cong kenh') ||
    safe.includes('qua kho') ||
    safe.includes('noi that') ||
    safe.includes('pallet')
  ) {
    return 'BULKY';
  }
  if (
    safe.includes('gia tri cao') ||
    safe.includes('laptop') ||
    safe.includes('macbook') ||
    safe.includes('iphone') ||
    safe.includes('dien thoai')
  ) {
    return 'HIGH_VALUE';
  }
  return 'NORMAL';
}

function detectSpeedFromText(norm: string): ServiceSpeed {
  if (
    norm.includes('hoa toc') ||
    norm.includes('giao gap') ||
    norm.includes('sieu toc')
  ) {
    return 'EXPRESS';
  }
  if (
    norm.includes('tieu chuan') ||
    norm.includes('goi chuan') ||
    norm.includes('giao chuan') ||
    norm.includes('gia hang chuan') ||
    norm.includes('hang chuan')
  ) {
    return 'STANDARD';
  }
  if (
    norm.includes('tiet kiem') ||
    norm.includes('gia re') ||
    norm.includes('goi cham')
  ) {
    return 'ECONOMY';
  }
  if (norm.includes('nhanh')) return 'FAST';
  return 'STANDARD';
}

export function parseOrderFromTextLocal(
  rawText: string,
  provinces: Province[],
): ParsedOrderSuggestion {
  const text = rawText.trim();
  const norm = removeAccents(text);

  const phoneMatch = text.match(PHONE_REGEX);
  let receiverPhone = '0987654321';
  let hasPhone = false;
  if (phoneMatch) {
    let digits = phoneMatch[0].replace(/\D/g, '');
    if (digits.startsWith('84') && digits.length === 11) {
      digits = `0${digits.slice(2)}`;
    }
    receiverPhone = digits;
    hasPhone = true;
  }

  let actualWeightKg = 2.5;
  let hasWeight = false;
  const weightMatch = text.match(WEIGHT_REGEX);
  if (weightMatch) {
    const parsedW = Number(weightMatch[1].replace(',', '.'));
    if (Number.isFinite(parsedW) && parsedW > 0) {
      actualWeightKg = parsedW;
      hasWeight = true;
    }
  }

  let depositAmount = 0;
  let textWithoutDeposit = text;
  const depositM = text.match(
    /(?:[đd][ặa]t\s*)?c[ọo]c(?:\s*tr[ưu][ớo]c)?\s*[:\-]?\s*(\d+(?:[.,]\d+)?\s*(?:tr|tri[ệe]u|trieu|k|ngh[ìi]n|ng[àa]n|vn[đd]|[đd])?(?:\s*\d{1,3})?)/i,
  );
  if (depositM && depositM.index !== undefined) {
    depositAmount = parseMoneyExpr(depositM[1]);
    textWithoutDeposit =
      text.slice(0, depositM.index) +
      ' ' +
      text.slice(depositM.index + depositM[0].length);
  }

  let codAmount = 0;
  const explicitCodM = textWithoutDeposit.match(
    /(?:cod|thu\s*h[ộo]|thu\s*ti[ềe]n|ph[ảa]i\s*thu)\s*[:\-]?\s*(\d+(?:[.,]\d+)?\s*(?:tr|tri[ệe]u|trieu|k|ngh[ìi]n|ng[àa]n|vn[đd]|[đd])?(?:\s*\d{1,3})?)/i,
  );
  if (explicitCodM) {
    codAmount = parseMoneyExpr(explicitCodM[1]);
  } else {
    const trMatch = textWithoutDeposit.match(
      /(\d+(?:[.,]\d+)?)\s*(?:tr|tri[ệe]u|trieu)(?:\s*(\d+))?/i,
    );
    if (trMatch) {
      codAmount = parseMoneyExpr(trMatch[0]);
    } else {
      const kMatch = textWithoutDeposit.match(
        /(?:cod|thu\s*h[ộo])\D{0,10}(\d+(?:[.,]\d+)?)\s*(k|ngh[ìi]n|ng[àa]n|vnđ|vnd|đ)?/i,
      );
      if (kMatch) {
        const v = Number(kMatch[1].replace(',', '.'));
        const unit = (kMatch[2] || '').toLowerCase();
        codAmount =
          unit.startsWith('k') || unit.startsWith('ng') || v < 10_000
            ? Math.round(v * 1000)
            : Math.round(v);
      }
    }
  }

  const cargoType = detectCargoFromText(norm);
  const serviceSpeed = detectSpeedFromText(norm);

  const defaultOrigin =
    provinces.find((p) => p.id === 'prov-hn') ?? provinces[0];
  const defaultDest =
    provinces.find((p) => p.id === 'prov-dn') ?? provinces[1];
  const hcm = provinces.find((p) => p.id === 'prov-hcm') ?? defaultDest;

  let origin = defaultOrigin;
  let dest = defaultDest;
  let matched: Province[] = [];

  const routeClause = text.match(
    /(?:^|\b)(?:t[ừu]|tu|tuy[ếe]n|g[ửu]i\s*t[ừu]|[đd]i\s*t[ừu])\s+(.+?)\s+(?:[đd][ếe]n|den|v[àa]o|vao|t[ớo]i|toi|[đd]i|di|sang|ra|l[êe]n|xu[ốo]ng|->|→)\s+([^\n]+)/i,
  );
  if (routeClause) {
    const fromP = findMentionedProvincesOrdered(routeClause[1], provinces);
    const toP = findMentionedProvincesOrdered(routeClause[2], provinces);
    if (fromP.length > 0 && toP.length > 0) {
      origin = fromP[0];
      dest = toP[0];
      matched =
        origin.id === dest.id ? [origin] : [origin, dest];
    }
  }

  if (matched.length === 0) {
    matched = findMentionedProvincesOrdered(text, provinces);
    if (matched.length >= 2) {
      origin = matched[0];
      dest = matched[matched.length - 1];
    } else if (matched.length === 1) {
      const single = matched[0];
      const looksIntraCity = /\b(?:noi thanh|noi tinh|cung tinh)\b/.test(norm);
      const looksDestOnly =
        /\b(?:vao|den|toi|giao di|gui di|nhan o|nhan tai)\b/.test(norm) &&
        !/\b(?:tu|di tu|gui tu)\b/.test(norm);
      if (looksIntraCity) {
        origin = single;
        dest = single;
      } else if (looksDestOnly) {
        dest = single;
        origin = single.id === 'prov-hn' ? hcm : defaultOrigin;
      } else {
        origin = single;
        dest = single.id === 'prov-dn' ? hcm : defaultDest;
      }
    }
  }

  let receiverName = 'Khách nhận hàng';
  let hasReceiverName = false;
  const nameMatch = text.match(
    /(?:t[êe]n\s*ng[ưu][ờo]i\s*nh[ậa]n|ng[ưu][ờo]i\s*nh[ậa]n|g[ửu]i\s*cho|cho)\s*(?:l[àa]|:)?\s*((?:anh|ch[ịi]|b[ạa]n|c[ôo]|ch[úu]|em)?\s*[^\d,\n]{2,35})/i,
  );
  if (nameMatch) {
    const candidate = nameMatch[1].replace(/\b(?:s[đd]t|c[óo]|l[àa])\b/gi, '').trim();
    const normCand = removeAccents(candidate);
    if (
      candidate.length >= 2 &&
      !normCand.startsWith('co so') &&
      !normCand.startsWith('so dien') &&
      !normCand.startsWith('dia chi') &&
      !normCand.startsWith('hang hoa')
    ) {
      receiverName = candidate;
      hasReceiverName = true;
    }
  }

  const addrSource = text
    .replace(new RegExp(PHONE_REGEX.source, 'g'), ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:kg|kí|ki|cân|can|ky|ký)\b/gi, ' ');

  let receiverAddress = `Trung tâm ${dest.name}`;
  let hasStreetAddress = false;
  const labeledAddr = addrSource.match(
    /(?:^|\n)\s*(?:[đd][ịi]a\s*ch[ỉi](?:\s*nh[ậa]n(?:\s*h[àa]ng)?|\s*giao(?:\s*h[àa]ng)?)?|giao\s*(?:t[ạa]i|[đd][ếe]n|t[ớo]i)|nh[ậa]n\s*(?:h[àa]ng\s*)?t[ạa]i)\s*(?:l[àa]|:|-)?\s*([^\n;]+)/i,
  );
  if (labeledAddr) {
    const cleanAddr = labeledAddr[1]
      .replace(/\s+(?:cho|ng[ưu][ờo]i\s*nh[ậa]n|s[đd]t|sdt)\b[\s\S]*$/i, '')
      .replace(/^[\s:,-]+|[\s.,;:-]+$/g, '')
      .trim();
    if (cleanAddr.length >= 4) {
      receiverAddress = cleanAddr.charAt(0).toUpperCase() + cleanAddr.slice(1);
      hasStreetAddress = true;
    }
  } else {
    const stripTail = addrSource
      .replace(/(?:cod|thu\s*h[ộo]|c[ọo]c)[\s\S]*$/i, ' ')
      .replace(/\d+(?:[.,]\d+)?\s*(?:tr|triệu|trieu)\b(?:\s*\d+)?/gi, ' ');
    const addrMatch = stripTail.match(
      /(?:\b(?:vào|vao|đến|den|tại|tai)\s+)?(\d{1,5}(?:\/\d{1,4})?\s+[^\d,\n;]{3,65}?)(?=\s+(?:cho|người nhận|nguoi nhan|sđt|sdt)\b|$)/i,
    );
    if (addrMatch && addrMatch[1].trim().length >= 6) {
      receiverAddress = addrMatch[1].replace(/[,\s]+$/, '').trim();
      hasStreetAddress = true;
    }
  }

  const vehicleType = selectVehicleForOrder(
    actualWeightKg,
    cargoType,
    origin.id === dest.id,
    serviceSpeed,
  );
  const hasEnoughInfo =
    hasPhone ||
    hasWeight ||
    hasStreetAddress ||
    hasReceiverName ||
    codAmount > 0 ||
    depositAmount > 0 ||
    matched.length >= 2;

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
    depositAmount,
    hasPhone,
    hasWeight,
    hasStreetAddress,
    hasReceiverName,
    hasEnoughInfo,
    provinceMentionCount: matched.length,
  };
}

function isBareCreateOrderIntent(raw: string, norm: string, provinces: Province[]): boolean {
  const mentionsOrder =
    norm.includes('tao don') ||
    norm.includes('muon gui hang') ||
    norm.includes('dat don') ||
    norm.includes('len don');
  if (!mentionsOrder) return false;
  const hasAnySlot =
    findMentionedProvincesOrdered(raw, provinces).length > 0 ||
    PHONE_REGEX.test(raw) ||
    WEIGHT_REGEX.test(raw) ||
    MONEY_HINT_REGEX.test(raw) ||
    norm.includes('dia chi') ||
    norm.includes('cho anh') ||
    norm.includes('cho chi') ||
    /SFD-\d{4}-\d{4,6}/i.test(raw);
  return !hasAnySlot;
}

function isCreateOrderTurn(raw: string, norm: string): boolean {
  if (
    (norm.includes('tra don') ||
      norm.includes('huy don') ||
      norm.includes('sua don') ||
      /SFD-\d{4}-\d{4,6}/i.test(raw)) &&
    !PHONE_REGEX.test(raw)
  ) {
    return false;
  }
  return (
    norm.includes('tao don') ||
    norm.includes('gui hang') ||
    norm.includes('giao gap') ||
    norm.includes('tach don') ||
    norm.includes('boc tach') ||
    norm.includes('len don') ||
    norm.includes('dat don') ||
    norm.includes('don tu ') ||
    norm.includes('don di ') ||
    PHONE_REGEX.test(raw) ||
    (WEIGHT_REGEX.test(raw) &&
      (norm.includes('dia chi') || norm.includes('nguoi nhan')))
  );
}

export function runOfflineAiChatFallback(
  message: string,
  opts: {
    provinces: Province[];
    hubs: Hub[];
    orders: Order[];
    newsArticles?: NewsArticle[];
    history?: ChatTurnInput[];
  },
): {
  reply: string;
  toolsInvoked: string[];
  extractedOrder: Record<string, unknown> | null;
} {
  const rawMessage = message.trim();
  const normRaw = removeAccents(rawMessage);
  const isBareOrder = isBareCreateOrderIntent(rawMessage, normRaw, opts.provinces);

  let effectiveMessage = rawMessage;
  let correctionNote: string | null = null;

  if (!isBareOrder && opts.history && opts.history.length > 0) {
    const currentProvs = findMentionedProvincesOrdered(rawMessage, opts.provinces);
    const hasCorrectionCue =
      normRaw.includes('co ma') ||
      normRaw.includes('chu khong phai') ||
      normRaw.includes('nham roi') ||
      normRaw.includes('sai roi') ||
      normRaw.includes('y minh') ||
      normRaw.includes('doi thanh') ||
      normRaw.includes('sua thanh');
    const wordCount = normRaw ? normRaw.split(/\s+/).length : 0;
    const isShortSlotFollowUp =
      wordCount <= 10 &&
      !isCreateOrderTurn(rawMessage, normRaw) &&
      (currentProvs.length === 1 ||
        WEIGHT_REGEX.test(rawMessage) ||
        PHONE_REGEX.test(rawMessage) ||
        MONEY_HINT_REGEX.test(rawMessage));

    if (hasCorrectionCue || isShortSlotFollowUp) {
      let priorUserText: string | null = null;
      for (let i = opts.history.length - 1; i >= 0; i--) {
        const turn = opts.history[i];
        if (turn.role !== 'user' || !turn.content) continue;
        const cand = turn.content.trim();
        if (cand.toLowerCase() === rawMessage.toLowerCase()) continue;
        const candNorm = removeAccents(cand);
        if (isBareCreateOrderIntent(cand, candNorm, opts.provinces)) continue;
        if (
          findMentionedProvincesOrdered(cand, opts.provinces).length > 0 ||
          PHONE_REGEX.test(cand) ||
          WEIGHT_REGEX.test(cand)
        ) {
          priorUserText = cand;
          break;
        }
      }

      if (priorUserText) {
        if (currentProvs.length === 1) {
          const replacement = currentProvs[0];
          const priorProvs = findMentionedProvincesOrdered(priorUserText, opts.provinces);
          const explicitOrig =
            /\b(?:tu|di tu|gui tu)\b/.test(normRaw) &&
            !/\b(?:den|vao|toi|co ma)\b/.test(normRaw);
          const origName = explicitOrig
            ? replacement.name
            : priorProvs[0]?.name ??
              (replacement.name === 'Hà Nội' ? 'TP. Hồ Chí Minh' : 'Hà Nội');
          const destName = explicitOrig
            ? priorProvs[priorProvs.length - 1]?.name ?? 'TP. Hồ Chí Minh'
            : replacement.name;
          const strippedPrior = priorUserText
            .replace(
              /(?:t[ừu]|tu|tuy[ếe]n|g[ửu]i\s*t[ừu]|[đd]i\s*t[ừu])\s+[^,\n;]{2,32}?\s+(?:[đd][ếe]n|den|v[àa]o|vao|t[ớo]i|toi|->|→)\s+(?:tp\.?\s*)?[^,\n;\d]{2,32}/i,
              '',
            )
            .trim();
          const verb = isCreateOrderTurn(priorUserText, removeAccents(priorUserText))
            ? 'tạo đơn từ'
            : 'tuyến từ';
          effectiveMessage = `${verb} ${origName} đến ${destName}\n${strippedPrior}\n${rawMessage}`.trim();
          correctionNote = `🔄 Đã cập nhật điểm đến thành ${destName} (${rawMessage}):`;
        } else if (currentProvs.length === 0) {
          effectiveMessage = `${priorUserText}\n${rawMessage}`;
        }
      }
    }
  }

  const norm = removeAccents(effectiveMessage);
  const toolsInvoked: string[] = [];
  let extractedOrder: Record<string, unknown> | null = null;
  const parts: string[] = [];
  if (correctionNote) parts.push(correctionNote);

  const wb = effectiveMessage.match(/SFD-\d{4}-\d{4,6}/i);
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

  const parsed = parseOrderFromTextLocal(effectiveMessage, opts.provinces);
  const looksLikeCreateOrder = isCreateOrderTurn(effectiveMessage, norm);

  if (isBareOrder) {
    toolsInvoked.push('Hướng dẫn tạo đơn');
    parts.push(
      'Mình sẵn sàng hỗ trợ bạn tạo đơn nhanh! Bạn vui lòng nhắn rõ Tỉnh đi → Tỉnh đến, khối lượng (kg), địa chỉ và SĐT người nhận.\nVí dụ: "Đơn từ Hà Nội đến Phan Thiết, SĐT 0827523505, địa chỉ trung tâm Phan Thiết, 5kg, chuẩn, COD 1tr2".',
    );
  } else if (looksLikeCreateOrder) {
    if (parsed.hasEnoughInfo) {
      toolsInvoked.push('Bóc tách tạo đơn');
      extractedOrder = parsed as unknown as Record<string, unknown>;
      const depositLine =
        parsed.depositAmount && parsed.depositAmount > 0 && parsed.codAmount === 0
          ? `Cọc trước ${formatVnd(parsed.depositAmount)} • COD 0 ₫`
          : `COD ${formatVnd(parsed.codAmount)}`;
      parts.push(
        `📝 Đã bóc tách đơn: ${parsed.originProvinceName} → ${parsed.destProvinceName}, ${parsed.receiverName} (${parsed.receiverPhone}), ${parsed.receiverAddress}, ${parsed.actualWeightKg} kg (${parsed.cargoType} • ${parsed.serviceSpeed} • ${parsed.vehicleType}), ${depositLine}.`,
      );
    } else {
      toolsInvoked.push('Hướng dẫn tạo đơn');
      parts.push(
        'Mình sẵn sàng hỗ trợ bạn tạo đơn nhanh! Bạn vui lòng nhắn rõ Tỉnh đi → Tỉnh đến, khối lượng (kg), địa chỉ và SĐT người nhận.',
      );
    }
  } else if (
    norm.includes('tuyen') ||
    norm.includes('cuoc') ||
    norm.includes('bao nhieu') ||
    (parsed.provinceMentionCount ?? 0) >= 2 ||
    ((parsed.provinceMentionCount ?? 0) === 1 &&
      (Boolean(correctionNote) || normRaw.includes('co ma')))
  ) {
    toolsInvoked.push('Tư vấn tuyến & cước');
    const isInter = parsed.originProvinceId !== parsed.destProvinceId;
    parts.push(
      `🚚 Tuyến ${parsed.originProvinceName} → ${parsed.destProvinceName} (${isInter ? 'Liên miền / Liên tỉnh đường bộ' : 'Nội tỉnh'} • Hàng ${parsed.actualWeightKg} kg • Xe gợi ý: ${parsed.vehicleType}):\n${
        isInter
          ? '• Tuyến liên tỉnh hỗ trợ 4 gói tốc độ (Hỏa tốc, Nhanh, Chuẩn, Tiết kiệm) với đội xe Van/Tải 2T/Tải 5T/Container; gói Thuê nguyên chuyến áp dụng bảng giá cố định Vận Tải Lưu Lê.'
          : '• Tuyến nội tỉnh: Xe máy áp dụng bán kính ≤ 20 km (3 gói Chuẩn / Nhanh / Hỏa tốc); hàng > 50kg, cồng kềnh hoặc > 20 km dùng Xe Van / Xe tải.'
      }`,
    );
  }

  const explicitHubQuery =
    normRaw.includes('tim buu cuc') ||
    normRaw.includes('tra buu cuc') ||
    normRaw.includes('buu cuc o') ||
    normRaw.includes('buu cuc gan') ||
    normRaw.includes('buu cuc nao') ||
    normRaw.includes('diem gui') ||
    ((normRaw.includes('buu cuc') ||
      (normRaw.includes('kho ') && !normRaw.includes('kho ngoai quan'))) &&
      !extractedOrder);

  if (explicitHubQuery) {
    toolsInvoked.push('Tìm bưu cục');
    const matchedProvs = findMentionedProvincesOrdered(
      effectiveMessage,
      opts.provinces,
    );
    const matchedHubs = opts.hubs
      .filter((h) =>
        matchedProvs.length > 0
          ? matchedProvs.some(
              (p) =>
                p.id === h.provinceId ||
                normalizeGeoText(p.name) === normalizeGeoText(h.provinceName),
            )
          : normRaw.includes(normalizeGeoText(h.provinceName)),
      )
      .slice(0, 4);
    if (matchedHubs.length > 0) {
      parts.push(
        matchedHubs
          .map(
            (h) => `🏢 [${h.hubCode}] ${h.name} — ${h.address} (${h.workingHours})`,
          )
          .join('\n'),
      );
    }
  }

  if (
    normRaw.includes('chon xe') ||
    normRaw.includes('loai xe') ||
    normRaw.includes('xe may') ||
    normRaw.includes('xe van') ||
    normRaw.includes('xe tai') ||
    normRaw.includes('container') ||
    normRaw.includes('dong goi') ||
    normRaw.includes('de vo') ||
    normRaw.includes('cong kenh') ||
    normRaw.includes('so sanh xe')
  ) {
    toolsInvoked.push('Tư vấn xe & đóng gói');
    parts.push(
      '🚚 Đội xe 5 loại & Đóng gói: Xe máy (≤50kg, tự chặn BULKY/>50kg/>80cm); Xe Van (≤800kg) hợp hàng dễ vỡ/nội đô; Tải 2T/5–10T/Container cho hàng nặng/FTL. Hàng dễ vỡ cần quấn xốp nổ 2–3 lớp + thùng carton 5 lớp.',
    );
  }

  const looksLikePolicy =
    normRaw.includes('chinh sach') ||
    normRaw.includes('chiet khau') ||
    normRaw.includes('uu dai') ||
    normRaw.includes('excel') ||
    normRaw.includes('import') ||
    normRaw.includes('hoan hang') ||
    normRaw.includes('sua don') ||
    normRaw.includes('huy don') ||
    (normRaw.includes('cod') && !looksLikeCreateOrder);

  if (looksLikePolicy) {
    toolsInvoked.push('Chính sách & hướng dẫn');
    parts.push(
      '📋 Chính sách: Cá nhân (0%), Shop TMĐT (8%), B2B Enterprise (15% + công nợ tháng). Bưu kiện quy đổi /5000 (Hàng nhẹ <20kg từ 15.500đ; Hàng nặng ≥20kg: 4.000đ/kg 20kg đầu + 3.500đ/kg tiếp theo), miễn phí khai giá ≤ 1tr. Sửa/hủy FR-09, Import 500 dòng/lượt. Hotline 0368318206.',
    );
  }

  if (
    normRaw.includes('tin tuc') ||
    normRaw.includes('bai bao') ||
    normRaw.includes('kho ngoai quan') ||
    normRaw.includes('lich tet') ||
    normRaw.includes('acfta')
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
      'Mình là Trợ lý AI Super Fast Delivery. Bạn có thể hỏi mình về: tra cứu vận đơn (SFD-...), xem tuyến & cước đường bộ giữa 34 Tỉnh/TP (hỗ trợ tên địa danh cũ như Phan Thiết, Bình Dương, Quy Nhơn...), tạo đơn nhanh nhiều dòng, tìm bưu cục thực tế hoặc chính sách dịch vụ!',
    );
  }

  return {
    reply: parts.join('\n\n'),
    toolsInvoked,
    extractedOrder,
  };
}
