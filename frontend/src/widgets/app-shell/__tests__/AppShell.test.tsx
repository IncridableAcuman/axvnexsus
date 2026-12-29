import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppShell } from '../AppShell';
import { I18nProvider } from '@/shared/i18n';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

type SidebarProps = {
  activeTab: string;
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectTab: (t: string) => void;
};

vi.mock('../../sidebar/Sidebar', () => ({
  Sidebar: (p: SidebarProps) => (
    <aside data-testid="sidebar" data-collapsed={String(p.isCollapsed)} data-mobile-open={String(p.isMobileOpen)}>
      <button onClick={p.onToggleCollapse}>toggle-collapse</button>
      <button onClick={p.onCloseMobile}>close-mobile</button>
      <button onClick={() => p.onSelectTab('profile')}>select-profile</button>
    </aside>
  ),
}));

vi.mock('../../app-header/AppHeader', () => ({
  AppHeader: (p: { activeTab: string; onOpenMobileSidebar: () => void; onNavigateTab: (t: string) => void }) => (
    <header data-testid="header" data-active={p.activeTab}>
      <button onClick={p.onOpenMobileSidebar}>open-mobile</button>
      <button onClick={() => p.onNavigateTab('groups')}>nav-groups</button>
    </header>
  ),
}));

const renderShell = (locale: 'uz' | 'en' = 'uz') => {
  const onSelectTab = vi.fn();
  render(
    <I18nProvider initialLocale={locale}>
      <AppShell activeTab="dashboard" onSelectTab={onSelectTab}>
        <p>page content</p>
      </AppShell>
    </I18nProvider>
  );
  return { onSelectTab };
};

describe('AppShell', () => {
  beforeEach(() => localStorage.clear());

  it('renders sidebar, header, main content and footer', () => {
    renderShell();
    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('header')).toHaveAttribute('data-active', 'dashboard');
    expect(screen.getByRole('main')).toHaveTextContent('page content');
    expect(screen.getByRole('contentinfo')).toHaveTextContent('AXM Nexus');
  });

  it('has a skip link targeting a focusable main element', () => {
    renderShell();
    const skip = screen.getByRole('link', { name: 'Asosiy kontentga o‘tish' });
    expect(skip).toHaveAttribute('href', '#main-content');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
  });

  it('translates the skip link and footer', () => {
    renderShell('en');
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).not.toHaveTextContent('Har bir dars');
  });

  it('toggles sidebar collapse via callback and via Ctrl/Cmd+B', () => {
    renderShell();
    const sidebar = screen.getByTestId('sidebar');
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    fireEvent.click(screen.getByText('toggle-collapse'));
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    fireEvent.keyDown(window, { key: 'B', metaKey: true });
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    // plain "b" does nothing
    fireEvent.keyDown(window, { key: 'b' });
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
  });

  it('opens and closes the mobile sidebar', () => {
    renderShell();
    const sidebar = screen.getByTestId('sidebar');
    fireEvent.click(screen.getByText('open-mobile'));
    expect(sidebar).toHaveAttribute('data-mobile-open', 'true');
    fireEvent.click(screen.getByText('close-mobile'));
    expect(sidebar).toHaveAttribute('data-mobile-open', 'false');
  });

  it('forwards tab navigation from sidebar and header', () => {
    const { onSelectTab } = renderShell();
    fireEvent.click(screen.getByText('select-profile'));
    fireEvent.click(screen.getByText('nav-groups'));
    expect(onSelectTab).toHaveBeenNthCalledWith(1, 'profile');
    expect(onSelectTab).toHaveBeenNthCalledWith(2, 'groups');
  });
});
