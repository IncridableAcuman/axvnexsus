import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { queryClient } from '@/app/providers/QueryProvider';
import { analyticsApi } from '@/api';
import { useAdminDashboard, useMentorDashboard, useStudentDashboard } from '../useDashboardAnalytics';

vi.mock('@/api', () => ({
  analyticsApi: {
    getAdminDashboard: vi.fn(),
    getMentorDashboard: vi.fn(),
    getStudentDashboard: vi.fn(),
  },
}));

type AuthLike = {
  isAuthenticated: boolean;
  isAdmin: boolean;
  isMentor: boolean;
  isStudent: boolean;
  user: { id?: number } | null;
} | null;

const auth: { current: AuthLike } = { current: null };

vi.mock('@/features/auth/AuthContext', () => ({
  useOptionalAuth: () => auth.current,
}));

const api = vi.mocked(analyticsApi);
const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

const setAuth = (a: Partial<NonNullable<AuthLike>>) => {
  auth.current = { isAuthenticated: true, isAdmin: false, isMentor: false, isStudent: false, user: { id: 1 }, ...a };
};

describe('useDashboardAnalytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    // keep retry predicates from the hooks but make retries instant
    queryClient.setDefaultOptions({ queries: { retryDelay: 0, refetchOnWindowFocus: false } });
    auth.current = null;
  });

  describe('useAdminDashboard', () => {
    it('is disabled without an auth provider / for non-admins', async () => {
      const { result } = renderHook(() => useAdminDashboard());
      expect(result.current.data).toBeNull();
      expect(api.getAdminDashboard).not.toHaveBeenCalled();

      setAuth({ isMentor: true });
      renderHook(() => useAdminDashboard());
      await new Promise((r) => setTimeout(r, 10));
      expect(api.getAdminDashboard).not.toHaveBeenCalled();
    });

    it('loads data for admins and passes filters', async () => {
      setAuth({ isAdmin: true });
      api.getAdminDashboard.mockResolvedValue({ data: { totalStudents: 12 } } as never);
      const filters = { from: '2026-01-01', to: '2026-01-31', groupId: 3 };
      const { result } = renderHook(() => useAdminDashboard(filters));
      expect(result.current.isLoading).toBe(true);
      await waitFor(() => expect(result.current.data).toEqual({ totalStudents: 12 }));
      expect(api.getAdminDashboard).toHaveBeenCalledWith(filters);
      expect(result.current.isError).toBe(false);
    });

    it.each([403, 404])('maps %i to null data without error', async (status) => {
      setAuth({ isAdmin: true });
      api.getAdminDashboard.mockRejectedValue(httpError(status));
      const { result } = renderHook(() => useAdminDashboard());
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeNull();
      expect(result.current.isError).toBe(false);
    });

    it('does not retry 401 and exposes the error', async () => {
      setAuth({ isAdmin: true });
      api.getAdminDashboard.mockRejectedValue(httpError(401));
      const { result } = renderHook(() => useAdminDashboard());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(api.getAdminDashboard).toHaveBeenCalledTimes(1);
      expect((result.current.error as Error).message).toBe('HTTP 401');
    });

    it('retries server errors twice before failing', async () => {
      setAuth({ isAdmin: true });
      api.getAdminDashboard.mockRejectedValue(httpError(500));
      const { result } = renderHook(() => useAdminDashboard());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(api.getAdminDashboard).toHaveBeenCalledTimes(3);
    });

    it('recovers when a retry succeeds', async () => {
      setAuth({ isAdmin: true });
      api.getAdminDashboard
        .mockRejectedValueOnce(httpError(503))
        .mockResolvedValueOnce({ data: { totalStudents: 1 } } as never);
      const { result } = renderHook(() => useAdminDashboard());
      await waitFor(() => expect(result.current.data).toEqual({ totalStudents: 1 }));
    });
  });

  describe('useMentorDashboard', () => {
    it('requires mentor role and a user id', async () => {
      setAuth({ isMentor: true, user: {} });
      renderHook(() => useMentorDashboard());
      await new Promise((r) => setTimeout(r, 10));
      expect(api.getMentorDashboard).not.toHaveBeenCalled();
    });

    it('loads mentor data', async () => {
      setAuth({ isMentor: true, user: { id: 5 } });
      api.getMentorDashboard.mockResolvedValue({ data: { mentorId: 5 } } as never);
      const { result } = renderHook(() => useMentorDashboard({ from: 'a', to: 'b' }));
      await waitFor(() => expect(result.current.data).toEqual({ mentorId: 5 }));
      expect(api.getMentorDashboard).toHaveBeenCalledWith({ from: 'a', to: 'b' });
    });

    it('maps 404 to null', async () => {
      setAuth({ isMentor: true });
      api.getMentorDashboard.mockRejectedValue(httpError(404));
      const { result } = renderHook(() => useMentorDashboard());
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeNull();
      expect(result.current.isError).toBe(false);
    });
  });

  describe('useStudentDashboard', () => {
    it('is disabled for unauthenticated users', async () => {
      setAuth({ isAuthenticated: false, isStudent: true });
      const { result } = renderHook(() => useStudentDashboard());
      await new Promise((r) => setTimeout(r, 10));
      expect(api.getStudentDashboard).not.toHaveBeenCalled();
      expect(result.current.hasProfile).toBe(false);
    });

    it('loads data and reports hasProfile', async () => {
      setAuth({ isStudent: true, user: { id: 9 } });
      api.getStudentDashboard.mockResolvedValue({ data: { studentId: 77 } } as never);
      const { result } = renderHook(() => useStudentDashboard());
      await waitFor(() => expect(result.current.hasProfile).toBe(true));
      expect(result.current.data).toEqual({ studentId: 77 });
    });

    it('404 means "no student profile" (null, hasProfile false)', async () => {
      setAuth({ isStudent: true });
      api.getStudentDashboard.mockRejectedValue(httpError(404));
      const { result } = renderHook(() => useStudentDashboard());
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeNull();
      expect(result.current.hasProfile).toBe(false);
    });

    it.each([401, 403])('surfaces %i as an error without retrying', async (status) => {
      setAuth({ isStudent: true });
      api.getStudentDashboard.mockRejectedValue(httpError(status));
      const { result } = renderHook(() => useStudentDashboard());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(api.getStudentDashboard).toHaveBeenCalledTimes(1);
    });
  });
});
