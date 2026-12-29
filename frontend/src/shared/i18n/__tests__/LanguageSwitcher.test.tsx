import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider, useTranslation } from '../I18nContext';
import { LanguageSwitcher } from '../LanguageSwitcher';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

const LocaleProbe = () => {
  const { locale } = useTranslation();
  return <span data-testid="locale">{locale}</span>;
};

const renderSwitcher = (props: React.ComponentProps<typeof LanguageSwitcher> = {}) =>
  render(
    <I18nProvider>
      <div data-testid="outside">outside</div>
      <LanguageSwitcher {...props} />
      <LocaleProbe />
    </I18nProvider>
  );

describe('LanguageSwitcher', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders a labelled, collapsed trigger showing the current locale code', () => {
    renderSwitcher();
    const trigger = screen.getByRole('button', { name: "Tilni o'zgartirish" });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('uz');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows the full label when compact is false', () => {
    renderSwitcher({ compact: false });
    expect(screen.getByRole('button', { name: "Tilni o'zgartirish" })).toHaveTextContent("O'zbekcha");
  });

  it('opens the menu with all three languages and marks the active one', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    await user.click(screen.getByRole('button', { name: "Tilni o'zgartirish" }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(3);
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining("O'zbekcha"),
      expect.stringContaining('Русский'),
      expect.stringContaining('English'),
    ]);
    expect(items[0]).toHaveAttribute('aria-current', 'true');
    expect(items[1]).not.toHaveAttribute('aria-current');
  });

  it('switches language, closes the menu and persists the choice', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    await user.click(screen.getByRole('button', { name: "Tilni o'zgartirish" }));
    await user.click(screen.getByRole('menuitem', { name: /English/ }));

    await waitFor(() => expect(screen.getByTestId('locale')).toHaveTextContent('en'));
    expect(localStorage.getItem('axm_nexus_locale')).toBe('en');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    // trigger label is translated now
    expect(screen.getByRole('button', { name: 'Change language' })).toHaveTextContent('en');
  });

  it('keeps the persisted choice after remount', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSwitcher();
    await user.click(screen.getByRole('button', { name: "Tilni o'zgartirish" }));
    await user.click(screen.getByRole('menuitem', { name: /Русский/ }));
    await waitFor(() => expect(localStorage.getItem('axm_nexus_locale')).toBe('ru'));
    unmount();

    renderSwitcher();
    expect(screen.getByTestId('locale')).toHaveTextContent('ru');
  });

  it('closes on Escape and on outside click', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    const trigger = screen.getByRole('button', { name: "Tilni o'zgartirish" });

    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('toggles closed when the trigger is clicked again', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    const trigger = screen.getByRole('button', { name: "Tilni o'zgartirish" });
    await user.click(trigger);
    await user.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
