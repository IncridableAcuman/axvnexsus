import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { queryClient } from '@/app/providers/QueryProvider';
import { gradingApi } from '@/api';
import {
  GAMIFICATION_KEYS,
  invalidateGamificationQueries,
  useGamificationProfile,
  useStudentStreak,
  useLeaderboard,
  useGroupLeaderboard,
  useAchievements,
  useMyAchievements,
  useXpTransactions,
  useXpSummary,
  useStreakFreezeHistory,
  useGamificationConfigs,
  useGamificationMetrics,
  useMyTotalPoints,
  useCheckInStreakMutation,
  useUseStreakFreezeMutation,
  useAdjustStreakFreezeMutation,
  useAwardPointsMutation,
  useAdjustPointsMutation,
  useUpdateConfigMutation,
  useCreateAchievementMutation,
  useUpdateAchievementMutation,
  useToggleAchievementMutation,
} from '../useGamification';

vi.mock('@/api', () => ({
  gradingApi: {
    getMyProfile: vi.fn(),
    getStudentProfile: vi.fn(),
    getMyStreak: vi.fn(),
    getStudentStreak: vi.fn(),
    getLeaderboard: vi.fn(),
    getGroupLeaderboard: vi.fn(),
    getAllAchievements: vi.fn(),
    getMyAchievements: vi.fn(),
    getStudentAchievements: vi.fn(),
    getMyTransactionsPaged: vi.fn(),
    getStudentTransactionsPaged: vi.fn(),
    getXpSummary: vi.fn(),
    getStreakFreezeHistory: vi.fn(),
    getConfigurations: vi.fn(),
    getGamificationMetrics: vi.fn(),
    getMyTotalPoints: vi.fn(),
    checkInStreak: vi.fn(),
    useStreakFreeze: vi.fn(),
    adjustStreakFreeze: vi.fn(),
    awardPoints: vi.fn(),
    adjustPoints: vi.fn(),
    updateConfiguration: vi.fn(),
    createAchievement: vi.fn(),
    updateAchievement: vi.fn(),
    toggleAchievement: vi.fn(),
  },
}));

const api = vi.mocked(gradingApi);
const ok = <T,>(data: T) => ({ data }) as never;

describe('useGamification hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false, refetchOnWindowFocus: false } });
  });

  describe('query keys', () => {
    it('builds stable, namespaced keys', () => {
      expect(GAMIFICATION_KEYS.all).toEqual(['gamification']);
      expect(GAMIFICATION_KEYS.leaderboard('WEEKLY', 1, 2)).toEqual(['gamification', 'leaderboard', 'WEEKLY', 1, 2]);
      expect(GAMIFICATION_KEYS.transactions(5, 0, 15, 'QUIZ')).toEqual(['gamification', 'transactions', 5, 0, 15, 'QUIZ']);
    });
  });

  describe('useGamificationProfile', () => {
    it('uses the "my" endpoint for students', async () => {
      api.getMyProfile.mockResolvedValue(ok({ totalXp: 100 }));
      const { result } = renderHook(() => useGamificationProfile(undefined, true));
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual({ totalXp: 100 });
      expect(api.getStudentProfile).not.toHaveBeenCalled();
    });

    it('uses the student endpoint for staff with a selected student', async () => {
      api.getStudentProfile.mockResolvedValue(ok({ totalXp: 7 }));
      const { result } = renderHook(() => useGamificationProfile(42));
      await waitFor(() => expect(result.current.data).toEqual({ totalXp: 7 }));
      expect(api.getStudentProfile).toHaveBeenCalledWith(42);
    });

    it('returns null with no student and swallows errors', async () => {
      const { result } = renderHook(() => useGamificationProfile());
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toBeNull();

      queryClient.clear();
      api.getMyProfile.mockRejectedValue(new Error('500'));
      const { result: r2 } = renderHook(() => useGamificationProfile(undefined, true));
      await waitFor(() => expect(r2.current.isSuccess).toBe(true));
      expect(r2.current.data).toBeNull();
      expect(r2.current.isError).toBe(false);
    });
  });

  describe('useStudentStreak', () => {
    it('loads my streak / student streak and tolerates errors', async () => {
      api.getMyStreak.mockResolvedValue(ok({ currentStreak: 3 }));
      const { result } = renderHook(() => useStudentStreak(undefined, true));
      await waitFor(() => expect(result.current.data).toEqual({ currentStreak: 3 }));

      api.getStudentStreak.mockRejectedValue(new Error('x'));
      const { result: r2 } = renderHook(() => useStudentStreak(9));
      await waitFor(() => expect(r2.current.isSuccess).toBe(true));
      expect(r2.current.data).toBeNull();
    });
  });

  describe('useLeaderboard', () => {
    it('passes period and filters, defaults to ALL_TIME', async () => {
      api.getLeaderboard.mockResolvedValue(ok([{ rank: 1 }]));
      const { result } = renderHook(() => useLeaderboard());
      await waitFor(() => expect(result.current.data).toEqual([{ rank: 1 }]));
      expect(api.getLeaderboard).toHaveBeenCalledWith('ALL_TIME', { branchId: undefined, groupId: undefined });

      const { result: r2 } = renderHook(() => useLeaderboard('WEEKLY', 3, 4));
      await waitFor(() => expect(r2.current.isSuccess).toBe(true));
      expect(api.getLeaderboard).toHaveBeenCalledWith('WEEKLY', { branchId: 3, groupId: 4 });
    });

    it('returns [] when the response has no data', async () => {
      api.getLeaderboard.mockResolvedValue(ok(undefined));
      const { result } = renderHook(() => useLeaderboard('MONTHLY'));
      await waitFor(() => expect(result.current.data).toEqual([]));
    });

    it('exposes the error state on failure', async () => {
      api.getLeaderboard.mockRejectedValue(new Error('boom'));
      const { result } = renderHook(() => useLeaderboard('WEEKLY'));
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect((result.current.error as Error).message).toBe('boom');
    });

    it('starts in a loading state', () => {
      api.getLeaderboard.mockReturnValue(new Promise(() => {}) as never);
      const { result } = renderHook(() => useLeaderboard('WEEKLY', 99));
      expect(result.current.isLoading).toBe(true);
      expect(result.current.data).toBeUndefined();
    });
  });

  it('useGroupLeaderboard / useAchievements / useGamificationConfigs / useStreakFreezeHistory return arrays', async () => {
    api.getGroupLeaderboard.mockResolvedValue(ok([{ groupId: 1 }]));
    api.getAllAchievements.mockResolvedValue(ok(undefined));
    api.getConfigurations.mockResolvedValue(ok([{ configKey: 'k' }]));
    api.getStreakFreezeHistory.mockResolvedValue(ok([{ id: 1 }]));

    const g = renderHook(() => useGroupLeaderboard()).result;
    const a = renderHook(() => useAchievements()).result;
    const c = renderHook(() => useGamificationConfigs('XP')).result;
    const f = renderHook(() => useStreakFreezeHistory(5)).result;

    await waitFor(() => {
      expect(g.current.data).toEqual([{ groupId: 1 }]);
      expect(a.current.data).toEqual([]);
      expect(c.current.data).toEqual([{ configKey: 'k' }]);
      expect(f.current.data).toEqual([{ id: 1 }]);
    });
    expect(api.getConfigurations).toHaveBeenCalledWith('XP');
    expect(api.getStreakFreezeHistory).toHaveBeenCalledWith(5);
  });

  describe('useMyAchievements', () => {
    it('loads my achievements when no student id is given', async () => {
      api.getMyAchievements.mockResolvedValue(ok([{ id: 1 }]));
      const { result } = renderHook(() => useMyAchievements());
      await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
      expect(api.getStudentAchievements).not.toHaveBeenCalled();
    });

    it('loads the selected student achievements for staff', async () => {
      api.getStudentAchievements.mockResolvedValue(ok([{ id: 2 }]));
      const { result } = renderHook(() => useMyAchievements(77));
      await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));
      expect(api.getStudentAchievements).toHaveBeenCalledWith(77);
      expect(api.getMyAchievements).not.toHaveBeenCalled();
    });

    it('students always use the "my" endpoint', async () => {
      api.getMyAchievements.mockResolvedValue(ok([]));
      const { result } = renderHook(() => useMyAchievements(77, true));
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(api.getMyAchievements).toHaveBeenCalled();
      expect(api.getStudentAchievements).not.toHaveBeenCalled();
    });
  });

  describe('useXpTransactions', () => {
    it('student path passes paging and source', async () => {
      api.getMyTransactionsPaged.mockResolvedValue(ok({ content: [], totalElements: 0 }));
      const { result } = renderHook(() => useXpTransactions(undefined, true, 2, 10, 'QUIZ'));
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(api.getMyTransactionsPaged).toHaveBeenCalledWith(2, 10, 'QUIZ');
    });

    it('staff path uses student id, defaults page/size', async () => {
      api.getStudentTransactionsPaged.mockResolvedValue(ok({ content: [{ id: 1 }] }));
      const { result } = renderHook(() => useXpTransactions(8));
      await waitFor(() => expect(result.current.data).toEqual({ content: [{ id: 1 }] }));
      expect(api.getStudentTransactionsPaged).toHaveBeenCalledWith(8, 0, 15, undefined);
    });

    it('returns null without a student or on error', async () => {
      const { result } = renderHook(() => useXpTransactions());
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toBeNull();
    });
  });

  it('useXpSummary / useGamificationMetrics / useMyTotalPoints unwrap data', async () => {
    api.getXpSummary.mockResolvedValue(ok({ totalXp: 10 }));
    api.getGamificationMetrics.mockResolvedValue(ok(undefined));
    api.getMyTotalPoints.mockResolvedValue(ok({ totalXp: 250 }));
    const s = renderHook(() => useXpSummary(3)).result;
    const m = renderHook(() => useGamificationMetrics()).result;
    const p = renderHook(() => useMyTotalPoints()).result;
    await waitFor(() => {
      expect(s.current.data).toEqual({ totalXp: 10 });
      expect(m.current.data).toBeNull();
      expect(p.current.data).toBe(250);
    });
    expect(api.getXpSummary).toHaveBeenCalledWith(3);
  });

  it('useMyTotalPoints defaults to 0 when totalXp is missing', async () => {
    api.getMyTotalPoints.mockResolvedValue(ok({}));
    const { result } = renderHook(() => useMyTotalPoints());
    await waitFor(() => expect(result.current.data).toBe(0));
  });

  describe('mutations', () => {
    it('check-in defaults activity type and invalidates gamification queries', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      api.checkInStreak.mockResolvedValue(ok({ currentStreak: 4 }));
      const { result } = renderHook(() => useCheckInStreakMutation());
      await act(async () => {
        await expect(result.current.mutateAsync({ studentId: 1 })).resolves.toEqual({ currentStreak: 4 });
      });
      expect(api.checkInStreak).toHaveBeenCalledWith(1, 'DAILY_CHECKIN');
      expect(spy).toHaveBeenCalledWith({ queryKey: ['gamification'] });
      spy.mockRestore();
    });

    it('does not invalidate on failure and exposes the error', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      api.awardPoints.mockRejectedValue(new Error('forbidden'));
      const { result } = renderHook(() => useAwardPointsMutation());
      await act(async () => {
        await expect(
          result.current.mutateAsync({ studentId: 1, amount: 5, pointSource: 'BONUS', reason: 'r' })
        ).rejects.toThrow('forbidden');
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('update config invalidates only config queries', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      api.updateConfiguration.mockResolvedValue(ok({ configKey: 'k' }));
      const { result } = renderHook(() => useUpdateConfigMutation());
      await act(async () => {
        await result.current.mutateAsync({ configKey: 'k', configValue: 'v' });
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['gamification', 'configs'] });
      spy.mockRestore();
    });

    it('forwards payloads for the remaining mutations', async () => {
      for (const fn of ['useStreakFreeze', 'adjustStreakFreeze', 'adjustPoints', 'createAchievement', 'updateAchievement', 'toggleAchievement'] as const) {
        api[fn].mockResolvedValue(ok({ ok: fn }));
      }
      const freeze = renderHook(() => useUseStreakFreezeMutation()).result;
      const adjFreeze = renderHook(() => useAdjustStreakFreezeMutation()).result;
      const adjPoints = renderHook(() => useAdjustPointsMutation()).result;
      const create = renderHook(() => useCreateAchievementMutation()).result;
      const update = renderHook(() => useUpdateAchievementMutation()).result;
      const toggle = renderHook(() => useToggleAchievementMutation()).result;

      await act(async () => {
        await freeze.current.mutateAsync('2026-01-01');
        await adjFreeze.current.mutateAsync({ studentId: 1, delta: 1, reason: 'r' });
        await adjPoints.current.mutateAsync({ studentId: 1, deltaAmount: -5, reason: 'r' });
        await create.current.mutateAsync({ title: 'A' } as never);
        await update.current.mutateAsync({ id: 3, data: { title: 'B' } as never });
        await toggle.current.mutateAsync(3);
      });

      expect(api.useStreakFreeze).toHaveBeenCalledWith('2026-01-01');
      expect(api.adjustStreakFreeze).toHaveBeenCalledWith({ studentId: 1, delta: 1, reason: 'r' });
      expect(api.adjustPoints).toHaveBeenCalledWith({ studentId: 1, deltaAmount: -5, reason: 'r' });
      expect(api.createAchievement).toHaveBeenCalledWith({ title: 'A' });
      expect(api.updateAchievement).toHaveBeenCalledWith(3, { title: 'B' });
      expect(api.toggleAchievement).toHaveBeenCalledWith(3);
    });
  });

  it('invalidateGamificationQueries marks cached gamification data stale', async () => {
    api.getLeaderboard.mockResolvedValue(ok([{ rank: 1 }]));
    const { result } = renderHook(() => useLeaderboard('WEEKLY'));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getLeaderboard).toHaveBeenCalledTimes(1);
    await act(async () => {
      invalidateGamificationQueries();
    });
    await waitFor(() => expect(api.getLeaderboard).toHaveBeenCalledTimes(2));
  });
});
