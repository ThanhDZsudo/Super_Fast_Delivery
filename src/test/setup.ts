import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

vi.mock('lottie-web/build/player/lottie_light', () => ({
  default: {
    loadAnimation: vi.fn(() => ({
      setSpeed: vi.fn(),
      goToAndStop: vi.fn(),
      destroy: vi.fn(),
    })),
  },
}));
