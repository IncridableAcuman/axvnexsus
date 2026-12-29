import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UserDetailsModal } from '../UserDetailsModal';
import type { UserDto } from '@/types';

const user: UserDto = {
  id: 12,
  username: 'a.karimov',
  email: 'a.karimov@axm.uz',
  fullName: 'Aziz Karimov',
  phone: '+998901234567',
  primaryRole: 'ADMIN',
  roles: ['ADMIN', 'MENTOR'],
  effectivePermissions: ['USER_READ', 'BRANCH_MANAGE'],
  enabled: true,
};

describe('UserDetailsModal', () => {
  it('renders nothing without a user', () => {
    const { container } = render(<UserDetailsModal user={null} isOpen onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing visible when closed', () => {
    render(<UserDetailsModal user={user} isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the user profile, roles and effective permissions', () => {
    render(<UserDetailsModal user={user} isOpen onClose={vi.fn()} onOpenRoleModal={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('ID: #12 — Aziz Karimov')).toBeInTheDocument();
    expect(screen.getByText('AZ')).toBeInTheDocument();
    expect(screen.getByText('a.karimov@axm.uz')).toBeInTheDocument();
    expect(screen.getByText('@a.karimov')).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.getByText('MENTOR')).toBeInTheDocument();
    expect(screen.getByText(/Effective Permissions — 2 ta/)).toBeInTheDocument();
    expect(screen.getByTitle('USER_READ')).toBeInTheDocument();
    expect(screen.getByTitle('BRANCH_MANAGE')).toBeInTheDocument();
  });

  it('handles missing optional fields gracefully', () => {
    render(
      <UserDetailsModal
        user={{ ...user, email: undefined, phone: undefined, roles: [], effectivePermissions: undefined }}
        isOpen
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Kiritilmagan')).toBeInTheDocument();
    // falls back to the primary role badge
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.getByText(/Effective Permissions — 0 ta/)).toBeInTheDocument();
    expect(screen.getByText(/hech qanday maxsus ruxsat biriktirilmagan/)).toBeInTheDocument();
  });

  it('opens the role modal after closing itself', () => {
    const onClose = vi.fn();
    const onOpenRoleModal = vi.fn();
    render(<UserDetailsModal user={user} isOpen onClose={onClose} onOpenRoleModal={onOpenRoleModal} />);
    fireEvent.click(screen.getByRole('button', { name: /Rollarni o‘zgartirish/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenRoleModal).toHaveBeenCalledTimes(1);
  });

  it('hides the role-change action when no handler is provided (no permission)', () => {
    render(<UserDetailsModal user={user} isOpen onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Rollarni o‘zgartirish/ })).not.toBeInTheDocument();
  });

  it('closes via the footer and header close buttons', () => {
    const onClose = vi.fn();
    render(<UserDetailsModal user={user} isOpen onClose={onClose} />);
    const closeButtons = screen.getAllByRole('button', { name: 'Yopish' });
    expect(closeButtons).toHaveLength(2);
    closeButtons.forEach((b) => fireEvent.click(b));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
