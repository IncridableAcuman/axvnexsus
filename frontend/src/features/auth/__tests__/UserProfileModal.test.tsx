import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UserProfileModal } from '../UserProfileModal';
import { I18nProvider } from '@/shared/i18n';
import type { AuthUser } from '@/types';

const auth = vi.hoisted(() => ({
  user: null as AuthUser | null,
  isProfileModalOpen: true,
  closeProfileModal: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../AuthContext', () => ({
  useAuth: () => auth,
}));

const baseUser: AuthUser = {
  id: 15,
  username: 'd.rahimov',
  email: 'd.rahimov@axm.uz',
  fullName: 'Dilshod  Rahimov',
  roles: ['STUDENT'],
  accessToken: 't',
  tokenType: 'Bearer',
  emailVerified: true,
};

const renderModal = (user: Partial<AuthUser> | null = {}) => {
  auth.user = user === null ? null : { ...baseUser, ...user };
  return render(
    <I18nProvider initialLocale="uz">
      <UserProfileModal />
    </I18nProvider>
  );
};

describe('UserProfileModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.isProfileModalOpen = true;
    localStorage.clear();
  });

  it('renders nothing when there is no user', () => {
    renderModal(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders nothing visible when the profile modal is closed', () => {
    auth.isProfileModalOpen = false;
    renderModal();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the user details', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Foydalanuvchi Profili' })).toBeInTheDocument();
    expect(screen.getByText('DR')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dilshod Rahimov' })).toBeInTheDocument();
    expect(screen.getByText('d.rahimov@axm.uz')).toBeInTheDocument();
    expect(screen.getByText('d.rahimov')).toBeInTheDocument();
    expect(screen.getByText('#15')).toBeInTheDocument();
    expect(screen.getByText('O‘quvchi')).toBeInTheDocument();
  });

  it('shows placeholders for missing e-mail / id and pending verification', () => {
    renderModal({ email: undefined, id: undefined, emailVerified: false });
    expect(screen.getByText('Kiritilmagan')).toBeInTheDocument();
    expect(screen.queryByText(/^#/)).not.toBeInTheDocument();
    expect(screen.queryByText('#15')).not.toBeInTheDocument();
  });

  it('uses the first two letters of a single-word name as initials', () => {
    renderModal({ fullName: 'aziz' });
    expect(screen.getByText('AZ')).toBeInTheDocument();
  });

  it('falls back to "U" and the username when fullName is empty', () => {
    renderModal({ fullName: '' });
    expect(screen.getByText('U')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'd.rahimov' })).toBeInTheDocument();
  });

  it.each([
    [['ADMIN'], 'Administrator'],
    [['ROLE_ADMIN'], 'Administrator'],
    [['SUPER_ADMIN', 'ADMIN'], 'Bosh Administrator'],
    [['ROLE_SUPER_ADMIN'], 'Bosh Administrator'],
    [['PROGRAM_ADMIN'], 'Dastur Ma’muri'],
    [['MENTOR'], 'Mentor'],
    [['ROLE_ENGLISH_MENTOR'], 'Ingliz Tili Mentori'],
    [['STUDENT', 'MENTOR'], 'Mentor'],
    [[], 'O‘quvchi'],
  ])('labels roles %j as "%s" (bare and ROLE_-prefixed names)', (roles, label) => {
    renderModal({ roles });
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('does not crash when roles are missing', () => {
    renderModal({ roles: undefined as any });
    expect(screen.getByText('O‘quvchi')).toBeInTheDocument();
  });

  it('logout closes the profile and starts logout', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Hisobdan chiqish' }));
    expect(auth.closeProfileModal).toHaveBeenCalledTimes(1);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('close buttons call closeProfileModal without logging out', () => {
    renderModal();
    const closers = screen.getAllByRole('button', { name: 'Yopish' });
    closers.forEach((b) => fireEvent.click(b));
    expect(auth.closeProfileModal).toHaveBeenCalledTimes(closers.length);
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
