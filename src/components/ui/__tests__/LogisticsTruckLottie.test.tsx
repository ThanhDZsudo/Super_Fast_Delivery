import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import truckJson from '../../../assets/lottie/logistics-trucks.json';
import { ThemeProvider } from '../../../store/ThemeContext';
import {
  LogisticsTruckLottie,
  recolorTruckAnimation,
} from '../LogisticsTruckLottie';
import { PageLoadingScreen } from '../PageLoadingScreen';

describe('LogisticsTruckLottie & PageLoadingScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('recolors truck Lottie layers cleanly for Light and Dark modes without mutating source JSON', () => {
    const rawBoxLayer = truckJson.layers.find((l) => l.nm === 'box');
    const rawColorBefore = JSON.stringify(rawBoxLayer);

    const lightColored = recolorTruckAnimation(truckJson, false) as typeof truckJson;
    const darkColored = recolorTruckAnimation(truckJson, true) as typeof truckJson;

    expect(JSON.stringify(rawBoxLayer)).toBe(rawColorBefore);

    const findStrokeColor = (shapes: unknown): number[] | undefined => {
      if (!Array.isArray(shapes)) return undefined;
      for (const s of shapes) {
        if (!s || typeof s !== 'object') continue;
        const node = s as { ty?: string; c?: { k?: number[] }; it?: unknown };
        if (node.ty === 'st' && Array.isArray(node.c?.k)) return node.c.k;
        const nested = findStrokeColor(node.it);
        if (nested) return nested;
      }
      return undefined;
    };

    const lightBoxStroke = findStrokeColor(
      lightColored.layers.find((l) => l.nm === 'box')?.shapes,
    );
    const lightChassisStroke = findStrokeColor(
      lightColored.layers.find((l) => l.nm === 'chassis')?.shapes,
    );
    const darkChassisStroke = findStrokeColor(
      darkColored.layers.find((l) => l.nm === 'chassis')?.shapes,
    );

    expect(lightBoxStroke?.[0]).toBeCloseTo(249 / 255, 2);
    expect(lightBoxStroke?.[1]).toBeCloseTo(115 / 255, 2);
    expect(lightChassisStroke?.[0]).toBeCloseTo(15 / 255, 2);
    expect(lightChassisStroke?.[2]).toBeCloseTo(129 / 255, 2);
    expect(darkChassisStroke?.[0]).toBeCloseTo(56 / 255, 2);
    expect(darkChassisStroke?.[2]).toBeCloseTo(248 / 255, 2);
  });

  it('renders LogisticsTruckLottie cleanly in jsdom without throwing and reflects active theme', () => {
    localStorage.setItem('sfd_theme', 'dark');
    render(
      <ThemeProvider>
        <LogisticsTruckLottie size="lg" ariaLabel="Xe tải đang di chuyển" />
      </ThemeProvider>,
    );

    const player = screen.getByTestId('logistics-truck-lottie');
    expect(player).toBeInTheDocument();
    expect(player).toHaveAttribute('data-theme-variant', 'dark');
    expect(player).toHaveAttribute('aria-label', 'Xe tải đang di chuyển');
  });

  it('renders bare PageLoadingScreen animation without wrapper text or boxes across variants', () => {
    const { rerender } = render(
      <ThemeProvider>
        <PageLoadingScreen
          variant="route"
          label="Đang tải bản đồ mạng lưới bưu cục..."
        />
      </ThemeProvider>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveAttribute('aria-label', 'Đang tải bản đồ mạng lưới bưu cục...');
    expect(
      screen.queryByText('Đang tải bản đồ mạng lưới bưu cục...'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('logistics-truck-lottie')).toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <PageLoadingScreen variant="inline" label="Đang đồng bộ..." />
      </ThemeProvider>,
    );

    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Đang đồng bộ...');
    expect(screen.queryByText('Đang đồng bộ...')).not.toBeInTheDocument();
  });
});
