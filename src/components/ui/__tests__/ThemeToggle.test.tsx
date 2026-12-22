import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../../store/ThemeContext';
import { ThemeToggle } from '../ThemeToggle';

describe('ThemeContext & ThemeToggle (Dual Light/Dark Mode)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('toggles between light and dark modes, updates html.dark and localStorage', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const btn = screen.getByRole('button', { name: /Chuyển sang chế độ tối/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(btn);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('sfd_theme')).toBe('dark');
    expect(
      screen.getByRole('button', { name: /Chuyển sang chế độ sáng/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores saved dark mode preference on initial mount', () => {
    localStorage.setItem('sfd_theme', 'dark');

    render(
      <ThemeProvider>
        <ThemeToggle variant="sidebar" />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      screen.getByRole('button', { name: /Chuyển sang chế độ sáng/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
