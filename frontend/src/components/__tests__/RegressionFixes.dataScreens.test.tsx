/**
 * Regression tests for data-loading bugs fixed in the main screens:
 * stale async responses overwriting newer state, per-keystroke fetching,
 * UTC date shifting, crashes on malformed payloads and double submission.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/shared/i18n';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import {
  analyticsApi,
  groupStructureApi,
  mentorProfileApi,
  adminApi,
  gradingApi,
  attendanceApi,
} from '@/api';
import { AnalyticsDashboard } from '../analytics/AnalyticsDashboard';
import { GroupsDirectory } from '../groups/GroupsDirectory';
import { MentorDirectory } from '../mentors/MentorDirectory';
import { GamificationDashboard } from '../grading/GamificationDashboard';
import { AttendanceCalendar } from '../attendance/AttendanceCalendar';
import { AdminControlCenter } from '@/features/admin/AdminControlCenter';
import { TimeSlotManagement } from '@/features/admin/TimeSlotManagement';
import type { Student, StudyGroup } from '@/types';

vi.mock('@/api', () => ({
  analyticsApi: {
    getOverview: vi.fn(),
    getGroupAnalytics: vi.fn(),
    getStudentAnalytics: vi.fn(),
    getRules: vi.fn(),
    downloadPdf: vi.fn(),
  },
  groupStructureApi: {
    getAll: vi.fn(),
    updateStatus: vi.fn(),
  },
  branchApi: {
    getAll: vi.fn().mockResolvedValue({ data: { data: [] } }),
  },
  mentorProfileApi: {
    getPublicProfiles: vi.fn(),
    getAllProfilesForAdmin: vi.fn(),
    getProfileByMentorId: vi.fn(),
  },
  mentorApi: {
    provision: vi.fn(),
    resetPassword: vi.fn(),
  },
  adminApi: {
    getOverview: vi.fn(),
    getUsers: vi.fn(),
    updateUserStatus: vi.fn(),
    updateUserRoles: vi.fn(),
    getAuditLogs: vi.fn(),
    exportAuditLogs: vi.fn(),
    getSystemConfigs: vi.fn(),
    updateSystemConfig: vi.fn(),
    getHealthOverview: vi.fn(),
    moderateContent: vi.fn(),
    overrideGrade: vi.fn(),
  },
  gradingApi: {
    getLeaderboard: vi.fn(),
    getGroupLeaderboard: vi.fn(),
    getStudentProfile: vi.fn(),
    getStudentStreak: vi.fn(),
    awardPoints: vi.fn(),
    getGamificationMetrics: vi.fn(),
  },
  attendanceApi: {
    getSessions: vi.fn(),
    getTodaySessions: vi.fn(),
  },
  scheduleApi: {
    getRecurring: vi.fn().mockResolvedValue({ data: [] }),
  },
  timeSlotApi: {
    getActive: vi.fn().mockResolvedValue([]),
    getAllAdmin: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    update: vi.fn(),
    toggleActive: vi.fn(),
    delete: vi.fn(),
  },
  studentApi: {
    getAll: vi.fn().mockResolvedValue({ data: [] }),
  },
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const withProviders = (ui: React.ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <I18nProvider>
      <ToastProvider>{ui}</ToastProvider>
    </I18nProvider>
  </QueryClientProvider>
);

const renderWithProviders = (ui: React.ReactElement) => render(withProviders(ui));

const group = (id: number, name: string): StudyGroup =>
  ({ id, name, groupCode: name, gradeLevel: '8-sinf', status: 'ACTIVE', studentCount: 0, maxCapacity: 16 }) as unknown as StudyGroup;

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// AnalyticsDashboard
// ---------------------------------------------------------------------------
describe('AnalyticsDashboard regressions', () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTz;
  });

  it('sends local (Tashkent) calendar dates, not UTC-shifted ones', async () => {
    process.env.TZ = 'Asia/Tashkent';
    vi.useFakeTimers({ toFake: ['Date'] });
    // 2026-03-09 20:30 UTC === 2026-03-10 01:30 in Tashkent (UTC+5)
    vi.setSystemTime(new Date('2026-03-09T20:30:00Z'));

    vi.mocked(analyticsApi.getOverview).mockResolvedValue({ data: null } as any);
    vi.mocked(analyticsApi.getRules).mockResolvedValue({ data: null } as any);

    renderWithProviders(<AnalyticsDashboard groups={[]} students={[]} />);

    await waitFor(() => expect(analyticsApi.getOverview).toHaveBeenCalled());
    // Default preset is 30 days.
    expect(analyticsApi.getOverview).toHaveBeenLastCalledWith({ from: '2026-02-08', to: '2026-03-10' });
  });

  it('ignores a slow response for a previous date preset', async () => {
    const first = deferred<any>();
    vi.mocked(analyticsApi.getOverview)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ data: { totalStudents: 222, activeGroups: 2, groupComparisons: [] } } as any);
    vi.mocked(analyticsApi.getRules).mockResolvedValue({ data: null } as any);

    renderWithProviders(<AnalyticsDashboard groups={[]} students={[]} />);
    await waitFor(() => expect(analyticsApi.getOverview).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: /7/ }));
    await waitFor(() => expect(analyticsApi.getOverview).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText(/2 \/ 222/)).toBeInTheDocument());

    await act(async () => {
      first.resolve({ data: { totalStudents: 111, activeGroups: 1, groupComparisons: [] } });
    });

    expect(screen.getByText(/2 \/ 222/)).toBeInTheDocument();
    expect(screen.queryByText(/1 \/ 111/)).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// GroupsDirectory
// ---------------------------------------------------------------------------
describe('GroupsDirectory regressions', () => {
  it('does not let a stale filter response overwrite the latest one', async () => {
    const first = deferred<any>();
    vi.mocked(groupStructureApi.getAll)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValueOnce({ data: [group(2, 'NEW-9-SINF')] } as any);

    renderWithProviders(<GroupsDirectory mentors={[]} students={[]} />);
    await waitFor(() => expect(groupStructureApi.getAll).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: '9-sinf' }));
    expect(await screen.findByText('NEW-9-SINF')).toBeInTheDocument();

    await act(async () => {
      first.resolve({ data: [group(1, 'OLD-ALL')] });
    });

    expect(screen.getByText('NEW-9-SINF')).toBeInTheDocument();
    expect(screen.queryByText('OLD-ALL')).not.toBeInTheDocument();
  });

  it('does not crash when the API returns a non-array payload', async () => {
    vi.mocked(groupStructureApi.getAll).mockResolvedValue({ data: { success: true } } as any);
    renderWithProviders(<GroupsDirectory mentors={[]} students={[]} />);
    expect(await screen.findByText('Hech qanday guruh topilmadi')).toBeInTheDocument();
  });

  it('group cards are keyboard accessible and the refresh button has a name', async () => {
    vi.mocked(groupStructureApi.getAll).mockResolvedValue({ data: [group(5, 'KB-GROUP')] } as any);
    renderWithProviders(<GroupsDirectory mentors={[]} students={[]} />);

    const card = await screen.findByRole('button', { name: /KB-GROUP guruhi tafsilotlari/ });
    expect(card).toHaveAttribute('tabIndex', '0');
    expect(screen.getByRole('button', { name: 'Yangilash' })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// MentorDirectory
// ---------------------------------------------------------------------------
describe('MentorDirectory regressions', () => {
  it('does not crash when the profiles payload is missing', async () => {
    vi.mocked(mentorProfileApi.getPublicProfiles).mockResolvedValue({ data: {} } as any);
    renderWithProviders(<MentorDirectory />);
    await waitFor(() => expect(mentorProfileApi.getPublicProfiles).toHaveBeenCalled());
    // Still rendered (no "Cannot read properties of undefined (reading 'filter')")
    expect(screen.getByRole('button', { name: 'Yangilash' })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// GamificationDashboard
// ---------------------------------------------------------------------------
describe('GamificationDashboard regressions', () => {
  const students = [
    { id: 41, fullName: 'Ali Valiyev', gradeLevel: '8-sinf' },
    { id: 42, fullName: 'Vali Aliyev', gradeLevel: '9-sinf' },
  ] as unknown as Student[];

  beforeEach(() => {
    vi.mocked(gradingApi.getLeaderboard).mockResolvedValue({ data: [] } as any);
    vi.mocked(gradingApi.getGroupLeaderboard).mockResolvedValue({ data: [] } as any);
    vi.mocked(gradingApi.getStudentProfile).mockResolvedValue({ data: null } as any);
    vi.mocked(gradingApi.getStudentStreak).mockResolvedValue({ data: null } as any);
    vi.mocked(gradingApi.awardPoints).mockResolvedValue({ data: {} } as any);
  });

  it('awards points to a real student when the students prop arrives after mount', async () => {
    const { rerender } = renderWithProviders(<GamificationDashboard students={[]} />);
    rerender(withProviders(<GamificationDashboard students={students} />));

    fireEvent.click(await screen.findByRole('button', { name: /Ball \/ XP Taqdim Etish/ }));
    fireEvent.change(await screen.findByLabelText(/Asoslovchi sabab/), {
      target: { value: 'Darsdagi faollik' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ballni Tasdiqlash' }));

    await waitFor(() => expect(gradingApi.awardPoints).toHaveBeenCalledTimes(1));
    expect(vi.mocked(gradingApi.awardPoints).mock.calls[0][0]).toMatchObject({ studentId: 41 });
  });

  it('associates award form labels with their controls', async () => {
    renderWithProviders(<GamificationDashboard students={students} />);
    fireEvent.click(await screen.findByRole('button', { name: /Ball \/ XP Taqdim Etish/ }));
    expect(await screen.findByLabelText('O‘quvchini tanlang')).toBeInTheDocument();
    expect(screen.getByLabelText('Ball miqdori (XP)')).toBeInTheDocument();
    expect(screen.getByLabelText('Ball manbasi')).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// AttendanceCalendar
// ---------------------------------------------------------------------------
describe('AttendanceCalendar regressions', () => {
  it('keeps the sessions of the latest period when an older request resolves late', async () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const session = (id: number, subject: string) => ({
      id,
      subject,
      lessonDate: iso,
      startTime: '09:00',
      endTime: '10:30',
      status: 'SCHEDULED',
      groupId: 1,
      groupCode: 'G1',
      mentorName: 'Mentor',
      attendanceRecords: [],
    });

    const first = deferred<any>();
    vi.mocked(attendanceApi.getSessions)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ data: { data: [session(2, 'Yangi davr darsi')] } } as any);
    vi.mocked(attendanceApi.getTodaySessions).mockResolvedValue({ data: { data: [] } } as any);

    renderWithProviders(<AttendanceCalendar groups={[]} mentors={[]} />);
    await waitFor(() => expect(attendanceApi.getSessions).toHaveBeenCalledTimes(1));

    // Navigate away and back quickly: the very first (slow) request is now stale.
    fireEvent.click(screen.getByRole('button', { name: 'Keyingi sana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oldingi sana' }));
    await waitFor(() => expect(attendanceApi.getSessions).toHaveBeenCalledTimes(3));
    expect((await screen.findAllByText('Yangi davr darsi')).length).toBeGreaterThan(0);

    await act(async () => {
      first.resolve({ data: { data: [session(1, 'Eskirgan dars')] } });
    });

    expect(screen.queryByText('Eskirgan dars')).not.toBeInTheDocument();
    expect(screen.getAllByText('Yangi davr darsi').length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// AdminControlCenter
// ---------------------------------------------------------------------------
describe('AdminControlCenter regressions', () => {
  const usersPage = (name: string) => ({
    data: {
      success: true,
      data: {
        content: [{ id: 1, username: name, fullName: name, roles: ['ROLE_ADMIN'], enabled: true }],
        totalElements: 1,
        totalPages: 1,
      },
    },
  });

  beforeEach(() => {
    vi.mocked(adminApi.getOverview).mockResolvedValue({ data: { success: true, data: { totalUsers: 1 } } } as any);
  });

  it('debounces the user search instead of fetching on every keystroke', async () => {
    vi.mocked(adminApi.getUsers).mockResolvedValue(usersPage('Foydalanuvchi') as any);
    renderWithProviders(<AdminControlCenter />);

    fireEvent.click(screen.getByText('Foydalanuvchilar & Rollar'));
    await waitFor(() => expect(adminApi.getUsers).toHaveBeenCalledTimes(1));

    const input = screen.getByRole('textbox', { name: 'Foydalanuvchilarni qidirish' });
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });
    fireEvent.change(input, { target: { value: 'abc' } });

    await waitFor(() =>
      expect(adminApi.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'abc' }))
    );
    // initial load + one debounced search
    expect(adminApi.getUsers).toHaveBeenCalledTimes(2);
  });

  it('submits a user status change only once on double click', async () => {
    vi.mocked(adminApi.getUsers).mockResolvedValue(usersPage('Tizim Admini') as any);
    const pending = deferred<any>();
    vi.mocked(adminApi.updateUserStatus).mockImplementation(() => pending.promise);

    renderWithProviders(<AdminControlCenter />);
    fireEvent.click(screen.getByText('Foydalanuvchilar & Rollar'));

    fireEvent.click(await screen.findByRole('button', { name: /Hisobni to‘xtatish: Tizim Admini/ }));
    const confirmBtn = await screen.findByRole('button', { name: /Tasdiqlash|Confirm/i });
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    expect(adminApi.updateUserStatus).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve({ data: {} });
    });
  });
});

// ---------------------------------------------------------------------------
// TimeSlotManagement
// ---------------------------------------------------------------------------
describe('TimeSlotManagement regressions', () => {
  it('associates every form label with its input', async () => {
    renderWithProviders(<TimeSlotManagement />);
    fireEvent.click(screen.getByTestId('add-time-slot-btn'));

    expect(await screen.findByLabelText('Davomiyligi (daqiqa)')).toHaveAttribute('type', 'number');
    expect(screen.getByLabelText('Tavsif (Ixtiyoriy)')).toBeInTheDocument();
  });
});
