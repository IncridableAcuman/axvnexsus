import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { branchApi } from '@/api';
import {
  BRANCH_QUERY_KEYS,
  useBranches,
  useBranch,
  useBranchStatistics,
  useBranchGroups,
  useBranchRooms,
  useBranchMentors,
  useBranchActivity,
  useCreateBranch,
  useUpdateBranch,
  useDeleteBranch,
  useCreateBranchRoom,
  useUpdateBranchRoom,
  useDeleteBranchRoom,
} from '../useBranches';

vi.mock('@/api', () => ({
  branchApi: {
    getAll: vi.fn(),
    getById: vi.fn(),
    getStatistics: vi.fn(),
    getGroups: vi.fn(),
    getRooms: vi.fn(),
    getMentors: vi.fn(),
    getActivity: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    createRoom: vi.fn(),
    updateRoom: vi.fn(),
    deleteRoom: vi.fn(),
  },
}));

const ok = <T,>(data: T) => ({ data: { success: true, data } }) as any;

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('useBranches hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  describe('BRANCH_QUERY_KEYS', () => {
    it('builds hierarchical keys so invalidating "all" covers every branch query', () => {
      expect(BRANCH_QUERY_KEYS.all).toEqual(['branches']);
      expect(BRANCH_QUERY_KEYS.list({ status: 'ACTIVE' })).toEqual([
        'branches',
        'list',
        { status: 'ACTIVE' },
      ]);
      expect(BRANCH_QUERY_KEYS.detail(7)).toEqual(['branches', 'detail', 7]);
      expect(BRANCH_QUERY_KEYS.statistics(7)).toEqual(['branches', 'detail', 7, 'statistics']);
      expect(BRANCH_QUERY_KEYS.rooms(7)).toEqual(['branches', 'detail', 7, 'rooms']);
      expect(BRANCH_QUERY_KEYS.groups(7)).toEqual(['branches', 'detail', 7, 'groups']);
      expect(BRANCH_QUERY_KEYS.mentors(7)).toEqual(['branches', 'detail', 7, 'mentors']);
      expect(BRANCH_QUERY_KEYS.activity(7)).toEqual(['branches', 'detail', 7, 'activity']);
    });
  });

  describe('queries', () => {
    it('useBranches forwards filters to the API and unwraps the payload', async () => {
      vi.mocked(branchApi.getAll).mockResolvedValueOnce(ok([{ id: 1, name: 'A' }]));
      const { result } = renderHook(
        () => useBranches({ status: 'ACTIVE', region: 'Xorazm viloyati', search: 'IT' }),
        { wrapper }
      );
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(branchApi.getAll).toHaveBeenCalledWith('ACTIVE', 'Xorazm viloyati', 'IT');
      expect(result.current.data).toEqual([{ id: 1, name: 'A' }]);
    });

    it('useBranches falls back to an empty list when the payload is missing', async () => {
      vi.mocked(branchApi.getAll).mockResolvedValueOnce({ data: {} } as any);
      const { result } = renderHook(() => useBranches(), { wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(branchApi.getAll).toHaveBeenCalledWith(undefined, undefined, undefined);
      expect(result.current.data).toEqual([]);
    });

    it('useBranches exposes API errors', async () => {
      vi.mocked(branchApi.getAll).mockRejectedValueOnce(new Error('boom'));
      const { result } = renderHook(() => useBranches(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect((result.current.error as Error).message).toBe('boom');
    });

    it('useBranch / useBranchStatistics are disabled without an id', () => {
      const { result: branch } = renderHook(() => useBranch(undefined), { wrapper });
      const { result: stats } = renderHook(() => useBranchStatistics(undefined), { wrapper });
      expect(branch.current.fetchStatus).toBe('idle');
      expect(stats.current.fetchStatus).toBe('idle');
      expect(branchApi.getById).not.toHaveBeenCalled();
      expect(branchApi.getStatistics).not.toHaveBeenCalled();
    });

    it('useBranch and useBranchStatistics fetch by id and default to null', async () => {
      vi.mocked(branchApi.getById).mockResolvedValueOnce(ok({ id: 3, name: 'C' }));
      vi.mocked(branchApi.getStatistics).mockResolvedValueOnce({ data: {} } as any);
      const { result: branch } = renderHook(() => useBranch(3), { wrapper });
      const { result: stats } = renderHook(() => useBranchStatistics(3), { wrapper });
      await waitFor(() => expect(branch.current.isSuccess).toBe(true));
      await waitFor(() => expect(stats.current.isSuccess).toBe(true));
      expect(branchApi.getById).toHaveBeenCalledWith(3);
      expect(branchApi.getStatistics).toHaveBeenCalledWith(3);
      expect(branch.current.data).toEqual({ id: 3, name: 'C' });
      expect(stats.current.data).toBeNull();
    });

    it.each([
      ['useBranchGroups', useBranchGroups, 'getGroups'],
      ['useBranchRooms', useBranchRooms, 'getRooms'],
      ['useBranchMentors', useBranchMentors, 'getMentors'],
      ['useBranchActivity', useBranchActivity, 'getActivity'],
    ] as const)('%s fetches by branch id and defaults to []', async (_name, hook, method) => {
      vi.mocked(branchApi[method]).mockResolvedValueOnce({ data: {} } as any);
      const { result } = renderHook(() => hook(5), { wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(branchApi[method]).toHaveBeenCalledWith(5);
      expect(result.current.data).toEqual([]);
    });

    it.each([
      ['useBranchGroups', useBranchGroups, 'getGroups'],
      ['useBranchRooms', useBranchRooms, 'getRooms'],
      ['useBranchMentors', useBranchMentors, 'getMentors'],
      ['useBranchActivity', useBranchActivity, 'getActivity'],
    ] as const)('%s does not fetch without a branch id', (_name, hook, method) => {
      const { result } = renderHook(() => hook(undefined), { wrapper });
      expect(result.current.fetchStatus).toBe('idle');
      expect(branchApi[method]).not.toHaveBeenCalled();
    });
  });

  describe('mutations', () => {
    it('useCreateBranch posts the payload and invalidates all branch queries', async () => {
      vi.mocked(branchApi.create).mockResolvedValueOnce(ok({ id: 9 }));
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      const { result } = renderHook(() => useCreateBranch(), { wrapper });
      let created: unknown;
      await act(async () => {
        created = await result.current.mutateAsync({ name: 'N', code: 'C', region: 'R' } as any);
      });
      expect(branchApi.create).toHaveBeenCalledWith({ name: 'N', code: 'C', region: 'R' });
      expect(created).toEqual({ id: 9 });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches'] });
    });

    it('useUpdateBranch calls update(id, data) and invalidates list + detail', async () => {
      vi.mocked(branchApi.update).mockResolvedValueOnce(ok({ id: 4 }));
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      const { result } = renderHook(() => useUpdateBranch(), { wrapper });
      await act(async () => {
        await result.current.mutateAsync({ id: 4, data: { name: 'X' } as any });
      });
      expect(branchApi.update).toHaveBeenCalledWith(4, { name: 'X' });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches'] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches', 'detail', 4] });
    });

    it('useDeleteBranch calls delete(id) and invalidates', async () => {
      vi.mocked(branchApi.delete).mockResolvedValueOnce({ data: { success: true } } as any);
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      const { result } = renderHook(() => useDeleteBranch(), { wrapper });
      await act(async () => {
        await result.current.mutateAsync(2);
      });
      expect(branchApi.delete).toHaveBeenCalledWith(2);
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches'] });
    });

    it('mutation errors propagate and do not invalidate', async () => {
      vi.mocked(branchApi.create).mockRejectedValueOnce(new Error('dup code'));
      const spy = vi.spyOn(queryClient, 'invalidateQueries');
      const { result } = renderHook(() => useCreateBranch(), { wrapper });
      await act(async () => {
        await expect(result.current.mutateAsync({ name: 'N' } as any)).rejects.toThrow('dup code');
      });
      expect(spy).not.toHaveBeenCalled();
    });

    it('room mutations call the right endpoint and invalidate rooms, statistics and lists', async () => {
      vi.mocked(branchApi.createRoom).mockResolvedValueOnce(ok({ id: 11 }));
      vi.mocked(branchApi.updateRoom).mockResolvedValueOnce(ok({ id: 11 }));
      vi.mocked(branchApi.deleteRoom).mockResolvedValueOnce({ data: { success: true } } as any);
      const spy = vi.spyOn(queryClient, 'invalidateQueries');

      const { result: create } = renderHook(() => useCreateBranchRoom(), { wrapper });
      const { result: update } = renderHook(() => useUpdateBranchRoom(), { wrapper });
      const { result: remove } = renderHook(() => useDeleteBranchRoom(), { wrapper });

      const room = { name: 'Lab', roomType: 'IT_LAB', capacity: 12, status: 'ACTIVE' };
      await act(async () => {
        await create.current.mutateAsync({ branchId: 1, data: room });
        await update.current.mutateAsync({ branchId: 1, roomId: 11, data: room });
        await remove.current.mutateAsync({ branchId: 1, roomId: 11 });
      });

      expect(branchApi.createRoom).toHaveBeenCalledWith(1, room);
      expect(branchApi.updateRoom).toHaveBeenCalledWith(1, 11, room);
      expect(branchApi.deleteRoom).toHaveBeenCalledWith(1, 11);
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches', 'detail', 1, 'rooms'] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches', 'detail', 1, 'statistics'] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['branches', 'list'] });
      expect(spy).toHaveBeenCalledTimes(9);
    });
  });
});
