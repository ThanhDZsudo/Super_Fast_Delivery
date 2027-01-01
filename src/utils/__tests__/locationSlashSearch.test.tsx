import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PROVINCES_34 } from '../../data/provinces34';
import { INITIAL_HUBS } from '../../data/hubs';
import {
  buildProvinceWardSuggestions,
  parseLocationSlashQuery,
  resolveSlashProvinceIds,
} from '../locationSlashSearch';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';

describe('Unified Tỉnh/TP / Phường/Xã/Thị xã Slash Search (Spec 27)', () => {
  it('parses Province / Ward queries safely with diacritics, spaces, and trailing slash', () => {
    expect(parseLocationSlashQuery('Hà Nội / Gia Thụy')).toEqual({
      hasSlash: true,
      rawProvinceQuery: 'Hà Nội',
      rawWardQuery: 'Gia Thụy',
      trimmedQuery: 'Hà Nội / Gia Thụy',
    });

    expect(parseLocationSlashQuery('Lâm Đồng/')).toEqual({
      hasSlash: true,
      rawProvinceQuery: 'Lâm Đồng',
      rawWardQuery: '',
      trimmedQuery: 'Lâm Đồng/',
    });

    expect(parseLocationSlashQuery('Cầu Giấy')).toEqual({
      hasSlash: false,
      rawProvinceQuery: '',
      rawWardQuery: '',
      trimmedQuery: 'Cầu Giấy',
    });
  });

  it('resolves both canonical 34 provinces and merged 63->34 aliases before slash', () => {
    expect(resolveSlashProvinceIds(PROVINCES_34, 'Hà Nội')).toContain('prov-hn');
    expect(resolveSlashProvinceIds(PROVINCES_34, 'Bình Thuận')).toContain('prov-ld');
    expect(resolveSlashProvinceIds(PROVINCES_34, 'Bình Dương')).toContain('prov-hcm');
  });

  it('suggests real wards for the resolved province as soon as user types "/"', () => {
    const suggestions = buildProvinceWardSuggestions(
      PROVINCES_34,
      INITIAL_HUBS,
      'Hà Nội / ',
    );
    expect(suggestions.length).toBeGreaterThanOrEqual(4);
    expect(
      suggestions.some(
        (s) => s.provinceId === 'prov-hn' && s.ward === 'Phường Gia Thụy',
      ),
    ).toBe(true);

    const narrowed = buildProvinceWardSuggestions(
      PROVINCES_34,
      INITIAL_HUBS,
      'Bình Thuận / Phan Thiết',
    );
    expect(narrowed.length).toBeGreaterThanOrEqual(1);
    expect(narrowed[0].provinceId).toBe('prov-ld');
    expect(narrowed[0].formattedValue).toContain('Lâm Đồng /');
    expect(narrowed[0].ward).toContain('Phan Thiết');
  });

  it('renders ProvinceWardSlashInput dropdown on "/" and notifies caller on ward selection', () => {
    const onChange = vi.fn();
    const onSelectSuggestion = vi.fn();

    render(
      <ProvinceWardSlashInput
        provinces={PROVINCES_34}
        hubs={INITIAL_HUBS}
        value="Hà Nội / "
        onChange={onChange}
        onSelectSuggestion={onSelectSuggestion}
        placeholder="Tìm theo Tỉnh/TP / Phường/Xã hoặc tên bưu cục..."
      />,
    );

    const input = screen.getByPlaceholderText(/Tỉnh\/TP \/ Phường\/Xã/i);
    fireEvent.focus(input);

    const option = screen.getByRole('button', {
      name: /Hà Nội \/ Phường Gia Thụy/i,
    });
    fireEvent.mouseDown(option);

    expect(onChange).toHaveBeenCalledWith('Hà Nội / Phường Gia Thụy');
    expect(onSelectSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        provinceId: 'prov-hn',
        ward: 'Phường Gia Thụy',
        formattedValue: 'Hà Nội / Phường Gia Thụy',
      }),
    );
  });
});
