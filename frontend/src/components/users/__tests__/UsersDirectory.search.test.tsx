import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { AuthProvider } from '@/features/auth/AuthContext';
import { UsersDirectory } from '../UsersDirectory';
import { userApi } from '@/api';

vi.mock('@/api', () => ({
  userApi: {
    getUsers: vi.fn(),
    updateStatus: vi.fn(),
    assignRoles: vi.fn(),
  },
  rbacApi: {
    getAllRoles: vi.fn().mockResolvedValue({ data: [] }),
    getAllPermissions: vi.fn().mockResolvedValue({ data: [] }),
    getRoles: vi.fn().mockResolvedValue({ data: { data: [] } }),
  },
}));

const page = (names: string[]) => ({
  data: {
    data: {
      content: names.map((fullName, i) => ({
        id: i + 1,
        username: `u${i}`,
        email: `u${i}@axm.uz`,
        fullName,
        primaryRole: 'MENTOR',
        roles: ['MENTOR'],
        enabled: true,
        effectivePermissions: [],
      })),
      page: 0,
      size: 8,
      totalElements: names.length,
      totalPages: 1,
      last: true,
    },
  },
});

const renderDirectory = () =>
  render(
    <ToastProvider>
      <AuthProvider>
        <UsersDirectory />
      </AuthProvider>
    </ToastProvider>
  );

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('UsersDirectory search', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(userApi.getUsers).mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces typing into a single request with the final query', async () => {
    vi.mocked(userApi.getUsers).mockResolvedValue(page(['Initial User']) as any);
    renderDirectory();
    await flush();
    expect(userApi.getUsers).toHaveBeenCalledTimes(1);

    const input = screen.getByLabelText('Foydalanuvchilarni qidirish');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'al' } });
    fireEvent.change(input, { target: { value: 'ali ' } });
    expect(userApi.getUsers).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await flush();

    expect(userApi.getUsers).toHaveBeenCalledTimes(2);
    expect(vi.mocked(userApi.getUsers).mock.calls[1][0]).toMatchObject({ query: 'ali', page: 0 });
  });

  it('ignores a slow stale response that resolves after a newer one', async () => {
    let resolveSlow: (v: unknown) => void = () => {};
    vi.mocked(userApi.getUsers)
      .mockImplementationOnce(() => new Promise((r) => { resolveSlow = r; }) as any)
      .mockResolvedValueOnce(page(['Fresh Result']) as any);

    renderDirectory();
    const input = screen.getByLabelText('Foydalanuvchilarni qidirish');
    fireEvent.change(input, { target: { value: 'fresh' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await flush();
    expect(screen.getByText('Fresh Result')).toBeInTheDocument();

    await act(async () => {
      resolveSlow(page(['Stale Result']));
    });
    await flush();

    expect(screen.queryByText('Stale Result')).not.toBeInTheDocument();
    expect(screen.getByText('Fresh Result')).toBeInTheDocument();
  });
});
