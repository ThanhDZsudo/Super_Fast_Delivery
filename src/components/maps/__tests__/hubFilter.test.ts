import { describe, expect, it } from 'vitest';
import { INITIAL_HUBS } from '../../../data/hubs';
import {
  extractDistrictsForProvince,
  filterHubs,
  isInsideVietnamBbox,
  sortHubsByDistance,
} from '../hubFilter';

describe('GHN-Style Vietnam Hub Filter & BBox Validation', () => {
  it('filters hubs accent-insensitively across names and addresses', () => {
    const matched = filterHubs(INITIAL_HUBS, {
      query: 'cau giay',
      provinceId: 'ALL',
      district: 'ALL',
    });
    expect(matched.some((h) => h.id === 'bc-hn-cg')).toBe(true);
  });

  it('cascades wards/areas per selected province and filters accurately', () => {
    const districts = extractDistrictsForProvince(INITIAL_HUBS, 'prov-hn');
    expect(districts).toContain('Phường Dịch Vọng Hậu');
    expect(districts).toContain('Phường Hoàn Kiếm');

    const cauGiayOnly = filterHubs(INITIAL_HUBS, {
      query: '',
      provinceId: 'prov-hn',
      district: 'Phường Dịch Vọng Hậu',
    });
    expect(cauGiayOnly.length).toBeGreaterThanOrEqual(1);
    expect(cauGiayOnly.every((h) => h.provinceId === 'prov-hn' && h.district === 'Phường Dịch Vọng Hậu')).toBe(true);
  });

  it('validates Vietnam GPS bbox strictly (8..24 lat, 102..110 lng) and sorts nearest hubs', () => {
    expect(isInsideVietnamBbox(21.0368, 105.7824)).toBe(true);
    expect(isInsideVietnamBbox(35.0, 120.0)).toBe(false);

    const nearest = sortHubsByDistance(INITIAL_HUBS, 21.0368, 105.7824, 5);
    expect(nearest).toHaveLength(5);
    expect(nearest[0].hub.id).toBe('bc-hn-cg');
    expect(nearest[0].distanceKm).toBeLessThanOrEqual(nearest[1].distanceKm);
  });

  it('filters hubs cleanly using unified "Tỉnh/TP / Phường/Xã" slash syntax including 63->34 aliases', () => {
    const hnGiaThuy = filterHubs(INITIAL_HUBS, {
      query: 'Hà Nội / Gia Thụy',
      provinceId: 'ALL',
      district: 'ALL',
    });
    expect(hnGiaThuy.length).toBeGreaterThanOrEqual(1);
    expect(hnGiaThuy.every((h) => h.provinceId === 'prov-hn')).toBe(true);
    expect(hnGiaThuy.some((h) => h.district === 'Phường Gia Thụy')).toBe(true);

    const phanThietAlias = filterHubs(INITIAL_HUBS, {
      query: 'Bình Thuận / Phan Thiết',
      provinceId: 'ALL',
      district: 'ALL',
    });
    expect(phanThietAlias.length).toBeGreaterThanOrEqual(1);
    expect(phanThietAlias.every((h) => h.provinceId === 'prov-ld')).toBe(true);
  });
});
