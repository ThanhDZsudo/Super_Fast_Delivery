import { describe, expect, it } from 'vitest';
import { PROVINCES_34 } from '../../data/provinces34';
import {
  parseOrderFromTextLocal,
  runOfflineAiChatFallback,
} from '../aiLocalParser';
import { createInitialSeedState } from '../../data/seed';

describe('AI Vietnamese Logistics NLP Parser & Offline Grounding', () => {
  it('extracts provinces, phone, weight, COD amount, speed, and cargoType from natural Vietnamese text', () => {
    const parsed = parseOrderFromTextLocal(
      'Giao gấp 3.5kg hàng dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 thu hộ 1tr2',
      PROVINCES_34,
    );
    expect(parsed.originProvinceId).toBe('prov-hn');
    expect(parsed.destProvinceId).toBe('prov-dn');
    expect(parsed.receiverName).toContain('Nam');
    expect(parsed.receiverAddress).toContain('123 Lê Duẩn');
    expect(parsed.receiverPhone).toBe('0987654321');
    expect(parsed.actualWeightKg).toBe(3.5);
    expect(parsed.cargoType).toBe('FRAGILE');
    expect(parsed.serviceSpeed).toBe('EXPRESS');
    expect(parsed.vehicleType).toBe('VAN');
    expect(parsed.codAmount).toBe(1_200_000);

    const intraMoto = parseOrderFromTextLocal(
      'Giao nhanh 3kg nội thành Hà Nội tới 15 Xuân Thủy Cầu Giấy cho chị Hoa 0912345678',
      PROVINCES_34,
    );
    expect(intraMoto.originProvinceId).toBe('prov-hn');
    expect(intraMoto.destProvinceId).toBe('prov-hn');
    expect(intraMoto.vehicleType).toBe('MOTORBIKE');

    const intraEco = parseOrderFromTextLocal(
      'Giao tiết kiệm 3kg nội thành Hà Nội tới 15 Xuân Thủy Cầu Giấy cho chị Hoa 0912345678',
      PROVINCES_34,
    );
    expect(intraEco.serviceSpeed).toBe('ECONOMY');
    expect(intraEco.vehicleType).toBe('VAN');
  });

  it('tracks seeded SFD waybill accurately in offline chatbot fallback', () => {
    const seed = createInitialSeedState();
    const res = runOfflineAiChatFallback('Tra đơn SFD-2612-88412 giúp mình', {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
    });
    expect(res.toolsInvoked).toContain('Tra vận đơn');
    expect(res.reply).toContain('SFD-2612-88412');
    expect(res.reply).toContain('LINEHAUL_IN_TRANSIT');
  });

  it('answers packaging/vehicle, policy/COD, route Hà Nội -> Hồ Chí Minh, and vague order prompts cleanly', () => {
    const seed = createInitialSeedState();
    const res = runOfflineAiChatFallback(
      'Tư vấn đóng gói hàng dễ vỡ, chính sách chiết khấu Shop và tin tức logistics mới nhất',
      {
        provinces: seed.provinces,
        hubs: seed.hubs,
        orders: seed.orders,
        newsArticles: seed.newsArticles,
      },
    );
    expect(res.toolsInvoked).toContain('Tư vấn xe & đóng gói');
    expect(res.toolsInvoked).toContain('Chính sách & hướng dẫn');
    expect(res.toolsInvoked).toContain('Tin tức Logistics');
    expect(res.reply).toContain('0368318206');

    const routeRes = runOfflineAiChatFallback('tuyến hà nội đến hồ chí minh', {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
    });
    expect(routeRes.reply).toContain('Hà Nội → TP. Hồ Chí Minh');

    const vagueOrderRes = runOfflineAiChatFallback('tạo đơn nhanh t tao', {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
    });
    expect(vagueOrderRes.extractedOrder).toBeNull();
    expect(vagueOrderRes.reply).toContain('Tỉnh đi → Tỉnh đến');

    const bareQuestionRes = runOfflineAiChatFallback('t muốn tạo đon ư', {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
      history: [{ role: 'user', content: 'tuyến hà nội đến hồ chí minh' }],
    });
    expect(bareQuestionRes.extractedOrder).toBeNull();
    expect(bareQuestionRes.reply).not.toContain('Hà Nội → TP. Hồ Chí Minh');
  });

  it('extracts multi-line Vietnamese order with city/typo aliases (Phan Thiến/Phan Thiết), hub address, 200kg, and deposit vs COD cleanly', () => {
    const seed = createInitialSeedState();
    const prompt = [
      'đơn từ Hà Nội đến Phan Thiến',
      'khách nhạn có số điện thoại 0827523505',
      'địa chỉ nhận là trung tâm bưu cục của Phan Thiết',
      'Hàng hóa 200kg',
      'gia hàng chuẩn',
      'cọc trước 2 triệu',
    ].join('\n');

    const parsed = parseOrderFromTextLocal(prompt, PROVINCES_34);
    expect(parsed.originProvinceId).toBe('prov-hn');
    expect(parsed.destProvinceId).toBe('prov-ld');
    expect(parsed.destProvinceName).toBe('Lâm Đồng');
    expect(parsed.receiverPhone).toBe('0827523505');
    expect(parsed.receiverAddress).toContain('Trung tâm bưu cục của Phan Thiết');
    expect(parsed.actualWeightKg).toBe(200);
    expect(parsed.cargoType).toBe('NORMAL');
    expect(parsed.serviceSpeed).toBe('STANDARD');
    expect(parsed.vehicleType).toBe('VAN');
    expect(parsed.depositAmount).toBe(2_000_000);
    expect(parsed.codAmount).toBe(0);

    const chatRes = runOfflineAiChatFallback(prompt, {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
    });
    expect(chatRes.toolsInvoked).toContain('Bóc tách tạo đơn');
    expect(chatRes.extractedOrder).not.toBeNull();
    expect(chatRes.reply).toContain('Lâm Đồng');
    expect(chatRes.reply).not.toContain('HIGH_VALUE');
    expect(chatRes.reply).not.toContain('0 điểm phù hợp');
  });

  it('handles multi-turn correction ("Phan thiết cơ mà") and 34-province legacy aliases (63 -> 34) cleanly', () => {
    const seed = createInitialSeedState();
    const corrected = runOfflineAiChatFallback('Phan thiết cơ mà', {
      provinces: seed.provinces,
      hubs: seed.hubs,
      orders: seed.orders,
      history: [
        {
          role: 'user',
          content: 'đơn từ Hà Nội đến TP. Hồ Chí Minh 200kg sđt 0827523505',
        },
        {
          role: 'assistant',
          content: 'Tuyến Hà Nội → TP. Hồ Chí Minh',
        },
      ],
    });
    expect(corrected.toolsInvoked).toContain('Bóc tách tạo đơn');
    expect(corrected.extractedOrder?.originProvinceId).toBe('prov-hn');
    expect(corrected.extractedOrder?.destProvinceId).toBe('prov-ld');
    expect(corrected.extractedOrder?.actualWeightKg).toBe(200);

    expect(parseOrderFromTextLocal('từ Đà Lạt đi Nha Trang 5kg', PROVINCES_34)).toMatchObject({
      originProvinceId: 'prov-ld',
      destProvinceId: 'prov-kh',
    });
    expect(parseOrderFromTextLocal('gửi hàng từ Vĩnh Long ra Phú Quốc 10kg', PROVINCES_34)).toMatchObject({
      originProvinceId: 'prov-vl',
      destProvinceId: 'prov-ag',
    });
    expect(parseOrderFromTextLocal('từ Bình Dương đi Hội An 3kg', PROVINCES_34)).toMatchObject({
      originProvinceId: 'prov-hcm',
      destProvinceId: 'prov-dn',
    });
  });
});
