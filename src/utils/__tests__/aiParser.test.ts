import { describe, expect, it } from 'vitest';
import { PROVINCES_63 } from '../../data/provinces63';
import {
  parseOrderFromTextLocal,
  runOfflineAiChatFallback,
} from '../aiLocalParser';
import { createInitialSeedState } from '../../data/seed';

describe('AI Vietnamese Logistics NLP Parser & Offline Grounding', () => {
  it('extracts provinces, phone, weight, COD amount, speed, and cargoType from natural Vietnamese text', () => {
    const parsed = parseOrderFromTextLocal(
      'Giao gấp 3.5kg hàng dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 thu hộ 1tr2',
      PROVINCES_63,
    );
    expect(parsed.originProvinceId).toBe('prov-hn');
    expect(parsed.destProvinceId).toBe('prov-dn');
    expect(parsed.receiverName).toContain('Nam');
    expect(parsed.receiverAddress).toContain('123 Lê Duẩn');
    expect(parsed.receiverPhone).toBe('0987654321');
    expect(parsed.actualWeightKg).toBe(3.5);
    expect(parsed.cargoType).toBe('FRAGILE');
    expect(parsed.serviceSpeed).toBe('EXPRESS');
    expect(parsed.codAmount).toBe(1_200_000);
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
  });
});
