import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RoleAssignmentModal } from '../RoleAssignmentModal';
import { userApi, rbacApi } from '@/api';
import type { RoleDto, UserDto } from '@/types';

vi.mock('@/api', () => ({
  userApi: { assignRoles: vi.fn() },
  rbacApi: { getRoles: vi.fn() },
}));

const toast = vi.hoisted(() => ({
  toast: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('@/shared/ui/toast/ToastContext', () => ({ useToast: () => toast }));

const roles: RoleDto[] = [
  { id: 1, name: 'SUPER_ADMIN', description: 'Bosh admin', isSystem: true },
  { id: 2, name: 'ADMIN', description: 'Administrator', isSystem: true },
  { id: 3, name: 'MENTOR', isSystem: false },
];

const user: UserDto = {
  id: 7,
  username: 'd.rahimov',
  fullName: 'Dilshod Rahimov',
  primaryRole: 'ADMIN',
  roles: ['ADMIN'],
  enabled: true,
};

const renderModal = (props: Partial<React.ComponentProps<typeof RoleAssignmentModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const ui = (p: Partial<React.ComponentProps<typeof RoleAssignmentModal>>) => (
    <RoleAssignmentModal user={user} isOpen onClose={onClose} onSuccess={onSuccess} {...p} />
  );
  const utils = render(ui(props));
  return { ...utils, onClose, onSuccess, rerenderWith: (p: typeof props) => utils.rerender(ui(p)) };
};

describe('RoleAssignmentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rbacApi.getRoles).mockResolvedValue({ data: { success: true, data: roles } } as any);
  });

  it('renders nothing without a user', () => {
    const { container } = renderModal({ user: null });
    expect(container).toBeEmptyDOMElement();
  });

  it('does not fetch roles while closed', () => {
    renderModal({ isOpen: false });
    expect(rbacApi.getRoles).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a loading state, then the role catalogue with current roles pre-selected', async () => {
    renderModal();
    expect(screen.getByText('Rollar katalogi yuklanmoqda...')).toBeInTheDocument();
    expect(screen.getByText(/Dilshod Rahimov \(@d\.rahimov\)/)).toBeInTheDocument();

    const admin = await screen.findByRole('checkbox', { name: 'ADMIN' });
    expect(admin).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: 'MENTOR' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getAllByText('Tizimiy')).toHaveLength(2);
    expect(screen.getByText('Standart tizim huquqlar to‘plami')).toBeInTheDocument();
    expect(rbacApi.getRoles).toHaveBeenCalledTimes(1);
  });

  it('falls back to primaryRole when the user has an empty roles array', async () => {
    renderModal({ user: { ...user, roles: [], primaryRole: 'MENTOR' } });
    expect(await screen.findByRole('checkbox', { name: 'MENTOR' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeEnabled();
  });

  it('toggles roles by click and keyboard (Space / Enter)', async () => {
    renderModal();
    const mentor = await screen.findByRole('checkbox', { name: 'MENTOR' });
    fireEvent.click(mentor);
    expect(mentor).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(mentor, { key: ' ' });
    expect(mentor).toHaveAttribute('aria-checked', 'false');
    fireEvent.keyDown(mentor, { key: 'Enter' });
    expect(mentor).toHaveAttribute('aria-checked', 'true');
    expect(mentor).toHaveAttribute('tabindex', '0');
  });

  it('disables save when every role is deselected', async () => {
    renderModal();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'ADMIN' }));
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeDisabled();
  });

  it('warns when removing SUPER_ADMIN', async () => {
    renderModal({ user: { ...user, roles: ['SUPER_ADMIN'] } });
    const sa = await screen.findByRole('checkbox', { name: 'SUPER_ADMIN' });
    expect(screen.queryByText(/Super Administrator rolini olib tashlamoqchisiz/)).not.toBeInTheDocument();
    fireEvent.click(sa);
    expect(screen.getByText(/Super Administrator rolini olib tashlamoqchisiz/)).toBeInTheDocument();
  });

  it('saves the selected roles, toasts success and closes', async () => {
    vi.mocked(userApi.assignRoles).mockResolvedValueOnce({ data: { success: true } } as any);
    const { onClose, onSuccess } = renderModal();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'MENTOR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(userApi.assignRoles).toHaveBeenCalledWith(7, ['ADMIN', 'MENTOR']);
    expect(toast.success).toHaveBeenCalledWith('Muvaffaqiyatli', 'Dilshod Rahimov rollari yangilandi');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the backend error and stays open when saving fails', async () => {
    vi.mocked(userApi.assignRoles).mockRejectedValueOnce({
      response: { data: { message: 'Oxirgi Super Adminni o‘chirib bo‘lmaydi' } },
    });
    const { onClose, onSuccess } = renderModal();
    await screen.findByRole('checkbox', { name: 'ADMIN' });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Oxirgi Super Adminni o‘chirib bo‘lmaydi')
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeEnabled();
  });

  it('disables buttons and ignores repeated clicks while saving', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(userApi.assignRoles).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    await screen.findByRole('checkbox', { name: 'ADMIN' });
    const save = screen.getByRole('button', { name: 'Saqlash' });
    fireEvent.click(save);
    await waitFor(() => expect(save).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.click(save);
    expect(userApi.assignRoles).toHaveBeenCalledTimes(1);
    resolve({ data: { success: true } });
    await waitFor(() => expect(save).toBeEnabled());
  });

  it('toasts an error and shows an empty state when the catalogue fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(rbacApi.getRoles).mockRejectedValueOnce(new Error('500'));
    renderModal();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Xatolik', 'Rollarni yuklashda xatolik yuz berdi')
    );
    expect(await screen.findByText('Rollar katalogi bo‘sh yoki yuklanmadi')).toBeInTheDocument();
  });

  it('re-syncs the selection when a different user is opened', async () => {
    const { rerenderWith } = renderModal();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'MENTOR' }));
    rerenderWith({ user: { ...user, id: 8, username: 'x', fullName: 'X', roles: ['SUPER_ADMIN'] } });
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'SUPER_ADMIN' })).toHaveAttribute('aria-checked', 'true')
    );
    expect(screen.getByRole('checkbox', { name: 'MENTOR' })).toHaveAttribute('aria-checked', 'false');
  });

  it('cancel calls onClose without saving', async () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalled();
    expect(userApi.assignRoles).not.toHaveBeenCalled();
  });
});
