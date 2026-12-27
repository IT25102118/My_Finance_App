import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { App } from '@/app/App';

describe('My Finance App UI', () => {
  it('renders empty dashboard with zero balances and supports language & theme switching', async () => {
    render(<App />);

    // If Supabase is configured via .env.local, App renders LoginPage first; enter Local Encrypted Mode for UI test
    const continueBtn = await screen.findByRole('button', { name: /continue in local encrypted mode/i }).catch(() => null);
    if (continueBtn) {
      await userEvent.click(continueBtn);
    }

    await waitFor(
      () => {
        expect(screen.getAllByText(/Rs\. 0/i).length).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );

    // Toggle to Sinhala
    const langBtn = screen.getByRole('button', { name: /toggle language/i });
    await userEvent.click(langBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/ශුද්ධ වත්කම/i).length).toBeGreaterThan(0);
    });

    // Toggle back to English
    await userEvent.click(langBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/Net Worth/i).length).toBeGreaterThan(0);
    });

    // Toggle theme
    const themeBtn = screen.getByRole('button', { name: /switch to light theme/i });
    await userEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
