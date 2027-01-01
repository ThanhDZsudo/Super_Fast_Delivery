import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../../store/ThemeContext';
import { ThemeToggle } from '../../ui/ThemeToggle';
import { INITIAL_HUBS } from '../../../data/hubs';
import { getMapStyle } from '../mapStyles';
import { VietnamHubMap } from '../VietnamHubMap';
import { VietnamCorridorMap } from '../VietnamCorridorMap';
import { DispatchClusterMap } from '../DispatchClusterMap';

describe('Map Dark Mode Synchronization & CSS Layer Cohesion (Spec 30)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('uses an inline unwatermarked Google Maps StyleSpecification for both Light and Dark Mode', () => {
    const light = getMapStyle(false);
    const dark = getMapStyle(true);

    expect(typeof light).toBe('object');
    expect(typeof dark).toBe('object');
    if (typeof dark === 'object') {
      const json = JSON.stringify(dark);
      expect(json).toContain('mt0.google.com/vt');
      expect(json).toContain('apistyle=');
      expect(json).toContain('gl=VN');
      expect(json).not.toContain('cartocdn.com/dark_all');
      expect(dark.version).toBe(8);
    }
  });

  it('switches VietnamHubMap, VietnamCorridorMap, and DispatchClusterMap immediately when toggling ThemeToggle', () => {
    const sampleHubs = INITIAL_HUBS.slice(0, 6);
    const matchedIds = new Set(sampleHubs.map((h) => h.id));

    render(
      <ThemeProvider>
        <ThemeToggle />
        <VietnamHubMap
          allHubs={sampleHubs}
          filteredHubIds={matchedIds}
          selectedHubId={sampleHubs[0].id}
          onSelectHub={() => {}}
        />
        <VietnamCorridorMap
          originName="Hà Nội"
          destName="Đà Nẵng"
          originPoint={[105.8542, 21.0285]}
          destPoint={[108.2022, 16.0544]}
        />
        <DispatchClusterMap
          pendingLegs={[]}
          activeDistrictFilter="ALL"
          onSelectCluster={() => {}}
        />
      </ThemeProvider>,
    );

    const hubMap = screen.getByTestId('vietnam-hub-map');
    const corridorMap = screen.getByTestId('vietnam-corridor-map');
    const dispatchMap = screen.getByTestId('dispatch-cluster-map');

    expect(hubMap).toHaveAttribute('data-map-theme', 'light');
    expect(corridorMap).toHaveAttribute('data-map-theme', 'light');
    expect(dispatchMap).toHaveAttribute('data-map-theme', 'light');

    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang chế độ tối/i }));

    expect(hubMap).toHaveAttribute('data-map-theme', 'dark');
    expect(corridorMap).toHaveAttribute('data-map-theme', 'dark');
    expect(dispatchMap).toHaveAttribute('data-map-theme', 'dark');

    // Popup detail card & SVG backdrop adapt cleanly in dark mode
    const hubDialog = screen.getByRole('dialog', { name: sampleHubs[0].name });
    expect(hubDialog.className).toContain('dark:bg-[#111827]');
  });

  it('places dark fallback overrides inside @layer utilities with :where(html.dark) + :not([class*="dark:..."]) guards', async () => {
    const fsMod = 'node:fs';
    const pathMod = 'node:path';
    const fs = await import(/* @vite-ignore */ fsMod);
    const path = await import(/* @vite-ignore */ pathMod);
    const indexCssRaw: string = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    expect(indexCssRaw).toContain('@layer utilities');
    expect(indexCssRaw).toContain(':where(html.dark) .bg-white:not([class*="dark:bg-"])');
    expect(indexCssRaw).toContain('bg-emerald-100');
    expect(indexCssRaw).toContain('bg-amber-100');
    expect(indexCssRaw).toContain('bg-red-100');
    expect(indexCssRaw).toContain('bg-slate-200');
    expect(indexCssRaw).toContain('bg-\\[\\#E8F1FA\\]');
    expect(indexCssRaw).toContain('text-\\[\\#9A3412\\]');
  });
});
