import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { PermissionOverviewModal } from '../PermissionOverviewModal';
import { rbacApi } from '@/api';
import type { PermissionDto, RoleDto } from '@/types';

vi.mock('@/api', () => ({
  rbacApi: { getRoles: vi.fn(), getPermissions: vi.fn() },
}));

const permissions: PermissionDto[] = [
  { id: 1, name: 'USER_READ', category: 'USERS', description: 'Foydalanuvchilarni ko‘rish' },
  { id: 2, name: 'USER_WRITE', category: 'USERS' },
  { id: 3, name: 'BRANCH_MANAGE', category: 'BRANCHES', description: 'Filiallarni boshqarish' },
];

const roles: RoleDto[] = [
  { id: 1, name: 'ADMIN', isSystem: true, permissions: [permissions[0], permissions[1], permissions[2]] },
  { id: 2, name: 'MENTOR', isSystem: false, permissions: [permissions[0]] },
  { id: 3, name: 'OBSERVER', isSystem: false },
];

const mockOk = () => {
  vi.mocked(rbacApi.getRoles).mockResolvedValue({ data: { success: true, data: roles } } as any);
  vi.mocked(rbacApi.getPermissions).mockResolvedValue({ data: { success: true, data: permissions } } as any);
};

describe('PermissionOverviewModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOk();
  });

  it('does not render or fetch while closed', () => {
    render(<PermissionOverviewModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(rbacApi.getRoles).not.toHaveBeenCalled();
  });

  it('shows a loading indicator, then the grouped permission matrix', async () => {
    render(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('Ruxsatlar matritsasi yuklanmoqda...')).toBeInTheDocument();

    expect(await screen.findByText('Kategoriya: USERS')).toBeInTheDocument();
    expect(screen.getByText('Kategoriya: BRANCHES')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Ruxsat (Permission)',
      'Ta’rif',
      'ADMINTizimiy',
      'MENTOR',
      'OBSERVER',
    ]);
    expect(rbacApi.getRoles).toHaveBeenCalledTimes(1);
    expect(rbacApi.getPermissions).toHaveBeenCalledTimes(1);
  });

  it('marks granted permissions per role and shows a dash otherwise / for missing descriptions', async () => {
    render(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    const readRow = (await screen.findByText('USER_READ')).closest('tr')!;
    const cells = within(readRow).getAllByRole('cell');
    // [name, description, ADMIN, MENTOR, OBSERVER]
    expect(cells[1]).toHaveTextContent('Foydalanuvchilarni ko‘rish');
    expect(cells[2].querySelector('svg')).not.toBeNull();
    expect(cells[3].querySelector('svg')).not.toBeNull();
    expect(cells[4]).toHaveTextContent('—');

    const writeRow = screen.getByText('USER_WRITE').closest('tr')!;
    const writeCells = within(writeRow).getAllByRole('cell');
    expect(writeCells[1]).toHaveTextContent('—');
    expect(writeCells[3]).toHaveTextContent('—');
  });

  it('shows an error message when loading fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(rbacApi.getPermissions).mockRejectedValueOnce(new Error('403'));
    render(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/yuklashda xatolik/);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no permissions', async () => {
    vi.mocked(rbacApi.getPermissions).mockResolvedValue({ data: { success: true, data: [] } } as any);
    render(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    expect(await screen.findByText('Ruxsatlar ro‘yxati bo‘sh')).toBeInTheDocument();
  });

  it('reloads every time the modal is opened', async () => {
    const { rerender } = render(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    await screen.findByText('USER_READ');
    rerender(<PermissionOverviewModal isOpen={false} onClose={vi.fn()} />);
    rerender(<PermissionOverviewModal isOpen onClose={vi.fn()} />);
    await waitFor(() => expect(rbacApi.getRoles).toHaveBeenCalledTimes(2));
  });

  it('closes via the footer button and the dialog close button', async () => {
    const onClose = vi.fn();
    render(<PermissionOverviewModal isOpen onClose={onClose} />);
    await screen.findByText('USER_READ');
    fireEvent.click(screen.getByRole('button', { name: 'Tushunarli' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
