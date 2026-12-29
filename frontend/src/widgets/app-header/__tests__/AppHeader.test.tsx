import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AppHeader, type AppHeaderProps } from '../AppHeader';
import { I18nProvider } from '@/shared/i18n';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

type MockAuth = {
  user: { fullName: string; username: string; email?: string; roles: string[] } | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isMentor: boolean;
  logout: ReturnType<typeof vi.fn>;
};

const authState: { current: MockAuth } = {
  current: { user: null, isAuthenticated: false, isAdmin: false, isMentor: false, logout: vi.fn() },
};

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => authState.current,
}));

vi.mock('@/widgets/health-badge/HealthBadge', () => ({
  HealthBadge: () => <div data-testid="health-badge" />,
}));

vi.mock('@/features/notifications', () => ({
  NotificationDropdown: () => <div data-testid="notifications" />,
}));

vi.mock('@/features/search/GlobalSearchModal', () => ({
  GlobalSearchModal: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <div role="dialog" aria-label="search">
        <button onClick={onClose}>close-search</button>
      </div>
    ) : null,
}));

const LocationProbe = () => {
  const loc = useLocation();
  return <span data-testid="path">{loc.pathname}</span>;
};

const setAuth = (partial: Partial<MockAuth>) => {
  authState.current = { ...authState.current, ...partial };
};

const renderHeader = (props: Partial<AppHeaderProps> = {}) => {
  const defaults: AppHeaderProps = {
    activeTab: 'dashboard',
    onOpenMobileSidebar: vi.fn(),
    onNavigateTab: vi.fn(),
    onOpenManualModal: vi.fn(),
    onOpenAiModal: vi.fn(),
  };
  const merged = { ...defaults, ...props };
  render(
    <ThemeProvider defaultTheme="light">
      <I18nProvider>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route path="*" element={<><AppHeader {...merged} /><LocationProbe /></>} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </ThemeProvider>
  );
  return merged;
};

const adminUser = { fullName: 'Ali Valiyev', username: 'ali', email: 'ali@axm.uz', roles: ['ROLE_ADMIN'] };

describe('AppHeader', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.current = { user: null, isAuthenticated: false, isAdmin: false, isMentor: false, logout: vi.fn() };
  });

  it('every icon-only button has an accessible name', () => {
    setAuth({ user: adminUser, isAuthenticated: true, isAdmin: true });
    renderHeader();
    for (const button of screen.getAllByRole('button')) {
      const name = button.getAttribute('aria-label') || button.textContent?.trim();
      expect(name, button.outerHTML).toBeTruthy();
    }
  });

  it('opens the mobile sidebar via the labelled menu button', () => {
    const props = renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Navigatsiya menyusini ochish' }));
    expect(props.onOpenMobileSidebar).toHaveBeenCalledTimes(1);
  });

  it('shows the translated active tab label', () => {
    renderHeader({ activeTab: 'students' });
    expect(screen.getAllByText('O‘quvchilar').length).toBeGreaterThan(0);
  });

  it('falls back to the app name for unknown tabs', () => {
    renderHeader({ activeTab: 'nope' });
    expect(screen.getAllByText('AXM Nexus').length).toBeGreaterThan(0);
  });

  it('opens global search from button and with Ctrl+K / Cmd+K toggles it', () => {
    renderHeader();
    expect(screen.queryByRole('dialog', { name: 'search' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Tezkor qidiruv...' })[0]);
    expect(screen.getByRole('dialog', { name: 'search' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('close-search'));
    expect(screen.queryByRole('dialog', { name: 'search' })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'search' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'K', metaKey: true });
    expect(screen.queryByRole('dialog', { name: 'search' })).not.toBeInTheDocument();
  });

  describe('guest', () => {
    it('shows login/register and navigates to the auth pages', () => {
      renderHeader();
      fireEvent.click(screen.getByRole('button', { name: /Kirish|Tizimga kirish/ }));
      expect(screen.getByTestId('path')).toHaveTextContent('/login');
    });

    it('register button navigates to /register', () => {
      renderHeader();
      const register = screen.getAllByRole('button').find((b) => b.textContent?.includes('Ro‘yxatdan'));
      expect(register).toBeDefined();
      fireEvent.click(register!);
      expect(screen.getByTestId('path')).toHaveTextContent('/register');
    });

    it('hides schedule quick actions for guests', () => {
      renderHeader();
      expect(screen.queryByText('AI Import')).not.toBeInTheDocument();
      expect(screen.queryByText('Qo‘shish')).not.toBeInTheDocument();
    });
  });

  describe('role-based actions', () => {
    it('admin sees Add and AI Import actions wired to callbacks', () => {
      setAuth({ user: adminUser, isAuthenticated: true, isAdmin: true });
      const props = renderHeader();
      fireEvent.click(screen.getByText('Qo‘shish'));
      fireEvent.click(screen.getByText('AI Import'));
      expect(props.onOpenManualModal).toHaveBeenCalled();
      expect(props.onOpenAiModal).toHaveBeenCalled();
    });

    it('mentor sees quick actions', () => {
      setAuth({ user: { ...adminUser, roles: ['ROLE_MENTOR'] }, isAuthenticated: true, isMentor: true });
      renderHeader();
      expect(screen.getByText('AI Import')).toBeInTheDocument();
    });

    it('student does not see quick actions', () => {
      setAuth({ user: { ...adminUser, roles: ['ROLE_STUDENT'] }, isAuthenticated: true });
      renderHeader();
      expect(screen.queryByText('AI Import')).not.toBeInTheDocument();
      expect(screen.queryByText('Qo‘shish')).not.toBeInTheDocument();
    });

    it('hides actions when callbacks are not provided even for admins', () => {
      setAuth({ user: adminUser, isAuthenticated: true, isAdmin: true });
      renderHeader({ onOpenAiModal: undefined, onOpenManualModal: undefined });
      expect(screen.queryByText('AI Import')).not.toBeInTheDocument();
    });
  });

  describe('user menu', () => {
    it.each([
      [['ROLE_SUPER_ADMIN'], 'Bosh Administrator'],
      [['ADMIN'], 'Administrator'],
      [['role_mentor'], 'Mentor'],
      [['ROLE_ENGLISH_MENTOR'], 'Ingliz Tili Mentori'],
      [['ROLE_COORDINATOR'], 'Hududiy Muvofiqlashtiruvchi'],
      [[], 'O‘quvchi'],
    ])('shows role label for %j', (roles, label) => {
      setAuth({ user: { ...adminUser, roles }, isAuthenticated: true });
      renderHeader();
      expect(screen.getByText(label)).toBeInTheDocument();
    });

    it('renders initials and an accessible trigger', () => {
      setAuth({ user: adminUser, isAuthenticated: true, isAdmin: true });
      renderHeader();
      const trigger = screen.getByRole('button', { name: 'Foydalanuvchi menyusi: Ali Valiyev' });
      expect(within(trigger).getByText('AV')).toBeInTheDocument();
    });

    it('uses first two letters for single-word names', () => {
      setAuth({ user: { ...adminUser, fullName: 'admin' }, isAuthenticated: true });
      renderHeader();
      expect(screen.getByText('AD')).toBeInTheDocument();
    });

    it('navigates to profile and logs out from the dropdown', async () => {
      const user = userEvent.setup();
      const logout = vi.fn();
      setAuth({ user: adminUser, isAuthenticated: true, isAdmin: true, logout });
      const props = renderHeader();

      await user.click(screen.getByRole('button', { name: /Foydalanuvchi menyusi/ }));
      expect(await screen.findByText('ali@axm.uz')).toBeInTheDocument();
      await user.click(screen.getByRole('menuitem', { name: /Mening profilim/ }));
      expect(props.onNavigateTab).toHaveBeenCalledWith('profile');

      await user.click(screen.getByRole('button', { name: /Foydalanuvchi menyusi/ }));
      await user.click(await screen.findByRole('menuitem', { name: /Chiqish|chiqish/i }));
      expect(logout).toHaveBeenCalled();
    });
  });

  it('header left side can shrink (min-w-0) so it does not overflow on narrow screens', () => {
    renderHeader();
    const menuBtn = screen.getByRole('button', { name: 'Navigatsiya menyusini ochish' });
    expect(menuBtn.parentElement).toHaveClass('min-w-0');
  });
});
