import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DashboardRoleSwitcher } from '../DashboardRoleSwitcher';
import { I18nProvider } from '@/shared/i18n';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

type Props = React.ComponentProps<typeof DashboardRoleSwitcher>;

const renderSwitcher = (props: Partial<Props> = {}) => {
  const onSelectRoleView = vi.fn();
  render(
    <I18nProvider>
      <DashboardRoleSwitcher
        activeRoleView="mentor"
        onSelectRoleView={onSelectRoleView}
        userFullName="Ali Valiyev"
        userRole="ROLE_MENTOR"
        {...props}
      />
    </I18nProvider>
  );
  return { onSelectRoleView };
};

const tab = (name: string) => screen.queryByRole('button', { name });

describe('DashboardRoleSwitcher', () => {
  it('shows the user name, localized role and active view badge', () => {
    renderSwitcher({ isMentor: true });
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText(/\(Mentor\)/)).toBeInTheDocument();
    expect(screen.getByText('Mentor Ko‘rinishi')).toBeInTheDocument();
  });

  it('falls back to the raw role (not "roles.X") for unknown roles', () => {
    renderSwitcher({ userRole: 'ROLE_ALIEN' });
    expect(screen.getByText(/\(ROLE_ALIEN\)/)).toBeInTheDocument();
    expect(screen.queryByText(/roles\./)).not.toBeInTheDocument();
  });

  it('falls back to a generic label when no name is given', () => {
    renderSwitcher({ userFullName: undefined });
    expect(screen.queryByText('Ali Valiyev')).not.toBeInTheDocument();
  });

  it('admin can switch between all three views', () => {
    const { onSelectRoleView } = renderSwitcher({ isAdmin: true, activeRoleView: 'admin', userRole: 'ROLE_ADMIN' });
    expect(tab('Mentor')).toBeInTheDocument();
    expect(tab('O‘quvchi')).toBeInTheDocument();
    expect(tab('Administrator')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(tab('Mentor')!);
    fireEvent.click(tab('O‘quvchi')!);
    expect(onSelectRoleView).toHaveBeenNthCalledWith(1, 'mentor');
    expect(onSelectRoleView).toHaveBeenNthCalledWith(2, 'student');
  });

  it('mentor sees mentor + student views but not admin', () => {
    renderSwitcher({ isMentor: true });
    expect(tab('Mentor')).toHaveAttribute('aria-pressed', 'true');
    expect(tab('O‘quvchi')).toHaveAttribute('aria-pressed', 'false');
    expect(tab('Administrator')).not.toBeInTheDocument();
  });

  it('pure student sees no switching tabs', () => {
    renderSwitcher({ isStudent: true, activeRoleView: 'student', userRole: 'ROLE_STUDENT' });
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByText('O‘quvchi Ko‘rinishi')).toBeInTheDocument();
  });

  it('a student who is also a mentor still gets the switcher', () => {
    renderSwitcher({ isStudent: true, isMentor: true });
    expect(screen.getByRole('group')).toBeInTheDocument();
  });
});
