import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfilePage } from '../ProfilePage';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { authApi, mentorProfileApi } from '@/api';

vi.mock('@/api', () => ({
  authApi: {
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    refreshToken: vi.fn(),
  },
  mentorProfileApi: {
    getMyProfile: vi.fn(),
  },
}));

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
vi.mock('@/shared/ui/toast/ToastContext', () => ({
  useToast: () => toast,
}));

vi.mock('@/components/mentors/MentorEditProfileModal', () => ({
  MentorEditProfileModal: ({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) => (
    <div role="dialog" aria-label="mentor-edit">
      <button onClick={() => { onSuccess(); onClose(); }}>save-mentor</button>
    </div>
  ),
}));

type AuthMock = {
  user: Record<string, unknown> | null;
  logout: ReturnType<typeof vi.fn>;
  isAdmin: boolean;
  isMentor: boolean;
  isStudent: boolean;
};

const auth: { current: AuthMock } = {
  current: { user: null, logout: vi.fn(), isAdmin: false, isMentor: false, isStudent: false },
};
vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => auth.current,
}));

const api = vi.mocked(authApi);
const mentorApi = vi.mocked(mentorProfileApi);

const baseUser = {
  id: 7,
  username: 'ali',
  fullName: 'Ali Valiyev',
  email: 'ali@axm.uz',
  roles: ['ROLE_ADMIN'],
  accessToken: 'access-token-value-0123456789-abcdefghijklmnop',
  refreshToken: 'refresh-1',
  tokenType: 'Bearer',
};

const setAuth = (partial: Partial<AuthMock>) => {
  auth.current = { ...auth.current, ...partial };
};

const renderPage = () =>
  render(
    <ThemeProvider defaultTheme="light">
      <ProfilePage />
    </ThemeProvider>
  );

const openTab = async (name: RegExp) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name }));
  return user;
};

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.current = { user: baseUser, logout: vi.fn(), isAdmin: true, isMentor: false, isStudent: false };
    mentorApi.getMyProfile.mockResolvedValue({ data: { data: null } } as never);
  });

  describe('overview', () => {
    it('shows identity, initials, role label and user id', () => {
      renderPage();
      expect(screen.getByRole('heading', { level: 1, name: 'Ali Valiyev' })).toBeInTheDocument();
      expect(screen.getAllByText('AV').length).toBeGreaterThan(0);
      expect(screen.getByText('Tizim Administratori')).toBeInTheDocument();
      expect(screen.getByText('#7')).toBeInTheDocument();
    });

    it('prefills the form from the user and never from demo data', () => {
      setAuth({ user: { ...baseUser, fullName: '', email: undefined, id: undefined } });
      renderPage();
      expect(screen.getByLabelText(/F\.I\.Sh/)).toHaveValue('');
      expect(screen.getByLabelText(/Elektron pochta/)).toHaveValue('');
      expect(screen.getByLabelText('Telefon raqam')).toHaveValue('');
      expect(screen.getByLabelText(/Bio/)).toHaveValue('');
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('uses proper autocomplete / input types for personal data', () => {
      renderPage();
      expect(screen.getByLabelText(/F\.I\.Sh/)).toHaveAttribute('autocomplete', 'name');
      expect(screen.getByLabelText(/Elektron pochta/)).toHaveAttribute('autocomplete', 'email');
      expect(screen.getByLabelText('Telefon raqam')).toHaveAttribute('type', 'tel');
    });

    it('saves the profile, updates stored user and shows success toast', async () => {
      const user = userEvent.setup();
      localStorage.setItem('axm_nexus_user', JSON.stringify(baseUser));
      api.updateProfile.mockResolvedValue({ data: { data: { fullName: 'Ali V.', email: 'new@axm.uz' } } } as never);
      renderPage();

      const name = screen.getByLabelText(/F\.I\.Sh/);
      await user.clear(name);
      await user.type(name, 'Ali V.');
      await user.type(screen.getByLabelText('Telefon raqam'), '+998901112233');
      await user.click(screen.getByRole('button', { name: /O‘zgarishlarni saqlash/ }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(api.updateProfile).toHaveBeenCalledWith({ fullName: 'Ali V.', phone: '+998901112233', email: 'ali@axm.uz' });
      const stored = JSON.parse(localStorage.getItem('axm_nexus_user')!);
      expect(stored.fullName).toBe('Ali V.');
      expect(stored.email).toBe('new@axm.uz');
    });

    it('shows a loading label and blocks double submit while saving', async () => {
      let resolve!: (v: unknown) => void;
      api.updateProfile.mockReturnValue(new Promise((r) => (resolve = r)) as never);
      renderPage();
      const form = screen.getByLabelText(/F\.I\.Sh/).closest('form')!;
      fireEvent.submit(form);
      expect(await screen.findByRole('button', { name: /Saqlanmoqda/ })).toBeDisabled();
      fireEvent.submit(form);
      expect(api.updateProfile).toHaveBeenCalledTimes(1);
      resolve({ data: { data: null } });
      await waitFor(() => expect(screen.getByRole('button', { name: /O‘zgarishlarni saqlash/ })).toBeEnabled());
    });

    it('shows server error message on save failure', async () => {
      api.updateProfile.mockRejectedValue({ response: { data: { message: 'Email band' } } });
      renderPage();
      fireEvent.submit(screen.getByLabelText(/F\.I\.Sh/).closest('form')!);
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Email band'));
    });

    it('falls back to a generic error message', async () => {
      api.updateProfile.mockRejectedValue(new Error('network'));
      renderPage();
      fireEvent.submit(screen.getByLabelText(/F\.I\.Sh/).closest('form')!);
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Profilni saqlashda xatolik yuz berdi')
      );
    });

    it('logs out from the hero button', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: /Tizimdan chiqish/ }));
      expect(auth.current.logout).toHaveBeenCalled();
    });
  });

  describe('role-based tabs', () => {
    it('admin sees mentor tab and token management, not student tab', async () => {
      renderPage();
      expect(screen.getByRole('tab', { name: /IT Murabbiy Profili/ })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /O‘quvchi Profili/ })).not.toBeInTheDocument();
      await openTab(/Xavfsizlik & Tokenlar/);
      expect(screen.getByText('Autentifikatsiya Tokenlari Boshqaruvi')).toBeInTheDocument();
    });

    it('mentor sees mentor tab but no token management', async () => {
      setAuth({ isAdmin: false, isMentor: true, user: { ...baseUser, roles: ['ROLE_MENTOR'] } });
      renderPage();
      expect(screen.getByText('IT Mentor & Murabbiy')).toBeInTheDocument();
      await openTab(/Xavfsizlik & Parol/);
      expect(screen.queryByText('Autentifikatsiya Tokenlari Boshqaruvi')).not.toBeInTheDocument();
      expect(screen.getByText('Parolni Yangilash')).toBeInTheDocument();
    });

    it('pure student sees student tab, no mentor tab, and never loads a mentor profile', async () => {
      setAuth({ isAdmin: false, isStudent: true, user: { ...baseUser, roles: ['ROLE_STUDENT'] } });
      renderPage();
      expect(screen.queryByRole('tab', { name: /IT Murabbiy Profili/ })).not.toBeInTheDocument();
      await openTab(/O‘quvchi Profili/);
      expect(screen.getByText('Akademik Yo‘nalish')).toBeInTheDocument();
      expect(mentorApi.getMyProfile).not.toHaveBeenCalled();
    });

    it('loads the mentor profile for staff and reloads it after editing', async () => {
      mentorApi.getMyProfile.mockResolvedValue({
        data: { data: { id: 1, displayName: 'Ustoz Ali', headline: 'Senior Frontend' } },
      } as never);
      renderPage();
      await waitFor(() => expect(mentorApi.getMyProfile).toHaveBeenCalledTimes(1));
      const user = await openTab(/IT Murabbiy Profili/);
      expect(await screen.findByText('Senior Frontend')).toBeInTheDocument();

      await user.click(screen.getAllByRole('button', { name: /Tahrirlash|To‘ldirish|Profilni/ })[0]);
      await user.click(screen.getByText('save-mentor'));
      await waitFor(() => expect(mentorApi.getMyProfile).toHaveBeenCalledTimes(2));
      expect(toast.success).toHaveBeenCalledWith('Muvaffaqiyatli saqlandi', 'Mentor profili muvaffaqiyatli yangilandi.');
    });

    it('does not crash when the mentor profile request fails', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mentorApi.getMyProfile.mockRejectedValue(new Error('404'));
      renderPage();
      await waitFor(() => expect(consoleSpy).toHaveBeenCalled());
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      consoleSpy.mockRestore();
    });
  });

  describe('change password', () => {
    const fill = async (current: string, next: string, confirm: string) => {
      const user = await openTab(/Xavfsizlik/);
      if (current) await user.type(screen.getByLabelText(/Joriy parol/), current);
      if (next) await user.type(screen.getByLabelText(/^Yangi parol \*/), next);
      if (confirm) await user.type(screen.getByLabelText(/Yangi parolni tasdiqlash/), confirm);
      return user;
    };
    const submit = () => fireEvent.submit(screen.getByLabelText(/Joriy parol/).closest('form')!);

    it('password inputs have autocomplete hints and labelled visibility toggles', async () => {
      renderPage();
      await openTab(/Xavfsizlik/);
      expect(screen.getByLabelText(/Joriy parol/)).toHaveAttribute('autocomplete', 'current-password');
      expect(screen.getByLabelText(/^Yangi parol \*/)).toHaveAttribute('autocomplete', 'new-password');
      expect(screen.getByLabelText(/Yangi parolni tasdiqlash/)).toHaveAttribute('autocomplete', 'new-password');

      const toggles = screen.getAllByRole('button', { name: 'Parolni ko‘rsatish' });
      expect(toggles).toHaveLength(3);
      fireEvent.click(toggles[0]);
      expect(screen.getByLabelText(/Joriy parol/)).toHaveAttribute('type', 'text');
      expect(screen.getByRole('button', { name: 'Parolni yashirish' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('requires the current password', async () => {
      renderPage();
      await openTab(/Xavfsizlik/);
      submit();
      expect(await screen.findByText('Joriy parolni kiriting')).toBeInTheDocument();
      expect(api.changePassword).not.toHaveBeenCalled();
    });

    it('enforces minimum length', async () => {
      renderPage();
      await fill('oldpass', '123', '123');
      submit();
      expect(await screen.findByText(/kamida 6 ta belgidan/)).toBeInTheDocument();
      expect(api.changePassword).not.toHaveBeenCalled();
    });

    it('detects confirmation mismatch', async () => {
      renderPage();
      await fill('oldpass', 'newpass1', 'newpass2');
      submit();
      expect(await screen.findByText('Yangi parollar bir-biriga mos kelmadi')).toBeInTheDocument();
      expect(api.changePassword).not.toHaveBeenCalled();
    });

    it('changes the password, clears fields and shows success', async () => {
      api.changePassword.mockResolvedValue({ data: {} } as never);
      renderPage();
      await fill('oldpass', 'newpass1', 'newpass1');
      submit();
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Parol yangilandi', expect.any(String)));
      expect(api.changePassword).toHaveBeenCalledWith({ currentPassword: 'oldpass', newPassword: 'newpass1' });
      expect(screen.getByLabelText(/Joriy parol/)).toHaveValue('');
      expect(screen.getByLabelText(/^Yangi parol \*/)).toHaveValue('');
    });

    it('shows the server error inline and in a toast', async () => {
      api.changePassword.mockRejectedValue({ response: { data: { message: 'Joriy parol noto‘g‘ri' } } });
      renderPage();
      await fill('wrong', 'newpass1', 'newpass1');
      submit();
      expect(await screen.findByText('Joriy parol noto‘g‘ri')).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Joriy parol noto‘g‘ri');
    });

    it('prevents double submit while the request is pending', async () => {
      let resolve!: (v: unknown) => void;
      api.changePassword.mockReturnValue(new Promise((r) => (resolve = r)) as never);
      renderPage();
      await fill('oldpass', 'newpass1', 'newpass1');
      submit();
      expect(await screen.findByRole('button', { name: 'Yangilanmoqda...' })).toBeDisabled();
      submit();
      expect(api.changePassword).toHaveBeenCalledTimes(1);
      resolve({ data: {} });
      await waitFor(() => expect(toast.success).toHaveBeenCalled());
    });
  });

  describe('tokens (admin)', () => {
    it('copies the access token to the clipboard', async () => {
      renderPage();
      await openTab(/Xavfsizlik & Tokenlar/);
      // userEvent.setup() installs its own clipboard stub, so override it afterwards
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      fireEvent.click(screen.getByRole('button', { name: /Tokendan nusxa olish/ }));
      await waitFor(() => expect(screen.getByText('Nusxalandi!')).toBeInTheDocument());
      expect(writeText).toHaveBeenCalledWith(baseUser.accessToken);
      expect(toast.info).toHaveBeenCalled();
    });

    it('reports clipboard failures instead of throwing', async () => {
      renderPage();
      await openTab(/Xavfsizlik & Tokenlar/);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
        configurable: true,
      });
      fireEvent.click(screen.getByRole('button', { name: /Tokendan nusxa olish/ }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Xatolik', expect.stringContaining('nusxalab')));
      expect(screen.queryByText('Nusxalandi!')).not.toBeInTheDocument();
    });

    it('refreshes the token and persists the rotated pair', async () => {
      localStorage.setItem('axm_nexus_user', JSON.stringify(baseUser));
      api.refreshToken.mockResolvedValue({ data: { data: { accessToken: 'new-access', refreshToken: 'refresh-2' } } } as never);
      renderPage();
      await openTab(/Xavfsizlik & Tokenlar/);
      fireEvent.click(screen.getByRole('button', { name: /Tokenni hozir majburiy yangilash/ }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Token yangilandi', expect.any(String)));
      expect(api.refreshToken).toHaveBeenCalledWith({ refreshToken: 'refresh-1' });
      const stored = JSON.parse(localStorage.getItem('axm_nexus_user')!);
      expect(stored.accessToken).toBe('new-access');
      expect(stored.refreshToken).toBe('refresh-2');
    });

    it('shows an error when refresh fails or no refresh token exists', async () => {
      api.refreshToken.mockRejectedValue(new Error('expired'));
      const { unmount } = renderPage();
      await openTab(/Xavfsizlik & Tokenlar/);
      fireEvent.click(screen.getByRole('button', { name: /Tokenni hozir majburiy yangilash/ }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Token yangilash xatosi', expect.any(String)));
      unmount();

      setAuth({ user: { ...baseUser, refreshToken: undefined } });
      renderPage();
      await openTab(/Xavfsizlik & Tokenlar/);
      fireEvent.click(screen.getByRole('button', { name: /Tokenni hozir majburiy yangilash/ }));
      expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Refresh token topilmadi');
    });
  });

  describe('preferences & sessions', () => {
    it('notification switches are labelled and toggle', async () => {
      renderPage();
      await openTab(/Tizim sozlamalari/);
      const email = screen.getByRole('checkbox', { name: 'Email orqali dars xabarnomalari' });
      const updates = screen.getByRole('checkbox', { name: 'Tizim yangilanishlari xabarlari' });
      expect(email).toBeChecked();
      expect(updates).not.toBeChecked();
      fireEvent.click(email);
      fireEvent.click(updates);
      expect(email).not.toBeChecked();
      expect(updates).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Davomat hisoboti ogohlantirishlari' })).toBeChecked();
    });

    it('shows the current session', async () => {
      renderPage();
      await openTab(/Faol sessiyalar/);
      expect(screen.getByText('Joriy Qurilma (Brauzer)')).toBeInTheDocument();
    });
  });
});
