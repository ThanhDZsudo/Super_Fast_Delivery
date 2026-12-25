import { memo, useEffect, useMemo, useRef, useState } from 'react';
import lottie, { type AnimationItem } from 'lottie-web/build/player/lottie_light';
import truckAnimationRaw from '../../assets/lottie/logistics-trucks.json';
import { useTheme } from '../../store/ThemeContext';

export type LottieTruckSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<LottieTruckSize, string> = {
  xs: 'h-8 w-8',
  sm: 'h-12 w-12',
  md: 'h-28 w-28',
  lg: 'h-40 w-40',
  xl: 'h-56 w-56',
};

const ACCENT_LAYER_NAMES = new Set(['box', 'wind_blow', 'eind_blow2']);

type RgbaTuple = [number, number, number, number];

interface LottieShapeNode {
  ty?: string;
  c?: { a?: number; k?: unknown };
  it?: LottieShapeNode[];
}

interface LottieLayerNode {
  nm?: string;
  shapes?: LottieShapeNode[];
}

interface LottiePayload {
  layers?: LottieLayerNode[];
  [key: string]: unknown;
}

export function hexToLottieRgba(hex: string): RgbaTuple {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b, 1];
}

function applyStrokeColor(nodes: LottieShapeNode[] | undefined, rgba: RgbaTuple): void {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    if (
      (node.ty === 'st' || node.ty === 'fl') &&
      node.c &&
      Array.isArray(node.c.k) &&
      typeof node.c.k[0] === 'number'
    ) {
      node.c.k = [...rgba];
    }
    if (Array.isArray(node.it)) {
      applyStrokeColor(node.it, rgba);
    }
  }
}

/**
 * Clones the local LottieFiles truck JSON and aligns layer strokes with
 * Super Fast Delivery brand colors in both Light and Dark themes.
 */
export function recolorTruckAnimation<T extends Record<string, unknown>>(
  source: T,
  isDark: boolean,
): T {
  const cloned = JSON.parse(JSON.stringify(source)) as LottiePayload;
  const accentColor = hexToLottieRgba(isDark ? '#FB923C' : '#F97316');
  const chassisColor = hexToLottieRgba(isDark ? '#38BDF8' : '#0F4C81');

  for (const layer of cloned.layers ?? []) {
    const layerName = (layer.nm ?? '').toLowerCase();
    const targetRgba = ACCENT_LAYER_NAMES.has(layerName) ? accentColor : chassisColor;
    applyStrokeColor(layer.shapes, targetRgba);
  }

  return cloned as T;
}

interface LogisticsTruckLottieProps {
  size?: LottieTruckSize;
  speed?: number;
  className?: string;
  ariaLabel?: string;
}

export const LogisticsTruckLottie = memo(function LogisticsTruckLottie({
  size = 'md',
  speed = 1.2,
  className = '',
  ariaLabel = 'Hoạt ảnh xe tải Super Fast Delivery đang vận chuyển',
}: LogisticsTruckLottieProps) {
  const { isDark } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [svgFallback, setSvgFallback] = useState(false);

  const animationData = useMemo(
    () => recolorTruckAnimation(truckAnimationRaw as Record<string, unknown>, isDark),
    [isDark],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canMeasurePaths =
      typeof SVGPathElement !== 'undefined' &&
      typeof SVGPathElement.prototype.getTotalLength === 'function';

    if (!canMeasurePaths) {
      setSvgFallback(true);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let anim: AnimationItem | null = null;
    try {
      const player =
        typeof lottie?.loadAnimation === 'function'
          ? lottie
          : (lottie as unknown as { default?: typeof lottie })?.default;

      if (!player || typeof player.loadAnimation !== 'function') {
        setSvgFallback(true);
        return;
      }

      setSvgFallback(false);
      container.innerHTML = '';
      anim = player.loadAnimation({
        container,
        renderer: 'svg',
        loop: !prefersReducedMotion,
        autoplay: !prefersReducedMotion,
        animationData,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
        },
      });
      anim.setSpeed(speed);
      if (prefersReducedMotion) {
        anim.goToAndStop(90, true);
      }
    } catch {
      setSvgFallback(true);
    }

    return () => {
      try {
        anim?.destroy();
      } catch {
        // Ignore teardown errors during unmount
      }
    };
  }, [animationData, speed]);

  return (
    <div
      data-testid="logistics-truck-lottie"
      data-theme-variant={isDark ? 'dark' : 'light'}
      role="img"
      aria-label={ariaLabel}
      className={`relative flex shrink-0 items-center justify-center overflow-visible ${SIZE_CLASSES[size]} ${className}`.trim()}
    >
      <div
        ref={containerRef}
        className={`h-full w-full ${svgFallback ? 'hidden' : 'block'}`}
      />
      {svgFallback && (
        <svg
          viewBox="0 0 64 48"
          fill="none"
          aria-hidden="true"
          className="h-full w-full p-1"
        >
          <path
            d="M4 38h56"
            stroke={isDark ? '#38BDF8' : '#0F4C81'}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="6 4"
          />
          <rect
            x="8"
            y="12"
            width="28"
            height="19"
            rx="3"
            stroke={isDark ? '#FB923C' : '#F97316'}
            strokeWidth="2.8"
          />
          <path
            d="M36 17h12l7 7v7H36V17Z"
            stroke={isDark ? '#38BDF8' : '#0F4C81'}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle
            cx="18"
            cy="33"
            r="4.5"
            fill={isDark ? '#0B1120' : '#FFFFFF'}
            stroke={isDark ? '#38BDF8' : '#0F4C81'}
            strokeWidth="2.6"
          />
          <circle
            cx="47"
            cy="33"
            r="4.5"
            fill={isDark ? '#0B1120' : '#FFFFFF'}
            stroke={isDark ? '#38BDF8' : '#0F4C81'}
            strokeWidth="2.6"
          />
        </svg>
      )}
    </div>
  );
});
