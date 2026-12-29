import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { GroupDetailsModal } from '../GroupDetailsModal';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { groupStructureApi } from '@/api';
import type { GroupDetailDto, GroupMembershipDto, StudyGroup, Student } from '@/types';

vi.mock('@/api', () => ({
  groupStructureApi: {
    getDetail: vi.fn(),
    getGroupHistory: vi.fn(),
    unenrollStudent: vi.fn(),
    enrollStudent: vi.fn(),
    transferStudent: vi.fn(),
  },
}));

const member: GroupMembershipDto = {
  id: 500,
  studentId: 77,
  studentName: 'Ali Valiyev',
  studentGrade: '8-sinf',
  groupId: 1,
  groupCode: '8-FRONT-A',
  status: 'ACTIVE',
  enrolledAt: '2026-09-01T00:00:00',
};

const detail: GroupDetailDto = {
  id: 1,
  groupCode: '8-FRONT-A',
  gradeLevel: '8-sinf',
  subject: 'Web Full-Stack',
  room: 'Lab 1',
  branchName: 'Yangiariq',
  status: 'ACTIVE',
  maxCapacity: 16,
  studentCount: 8,
  mentor: { id: 7, fullName: 'Aziz Rahimov', role: 'MENTOR' },
  activeMembers: [member],
};

const history: GroupMembershipDto[] = [
  member,
  {
    id: 400,
    studentId: 70,
    studentName: 'Bobur Karimov',
    groupId: 1,
    status: 'TRANSFERRED',
    enrolledAt: '2026-01-10T00:00:00',
    leftAt: '2026-03-01T00:00:00',
    transferReason: 'Vaqt mos kelmadi',
  },
];

const groups: StudyGroup[] = [
  { id: 1, groupCode: '8-FRONT-A', gradeLevel: '8-sinf', status: 'ACTIVE' },
  { id: 2, groupCode: '8-FRONT-B', gradeLevel: '8-sinf', status: 'ACTIVE' },
];

const students: Student[] = [{ id: 90, fullName: 'Yangi O‘quvchi', gradeLevel: '8-sinf' } as Student];

const ok = <T,>(data: T) => ({ data: { success: true, data } }) as never;

describe('GroupDetailsModal', () => {
  const onClose = vi.fn();
  const onRefreshParent = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(groupStructureApi.getDetail).mockResolvedValue(ok(detail));
    vi.mocked(groupStructureApi.getGroupHistory).mockResolvedValue(ok(history));
    vi.mocked(groupStructureApi.unenrollStudent).mockResolvedValue(ok({}));
    vi.mocked(groupStructureApi.enrollStudent).mockResolvedValue(ok({}));
    vi.mocked(groupStructureApi.transferStudent).mockResolvedValue(ok({}));
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const ui = (props: Partial<React.ComponentProps<typeof GroupDetailsModal>> = {}) => (
    <ToastProvider>
      <GroupDetailsModal
        groupId={1}
        isOpen
        onClose={onClose}
        availableGroups={groups}
        allStudents={students}
        onRefreshParent={onRefreshParent}
        {...props}
      />
    </ToastProvider>
  );

  it('renders nothing and does not fetch when groupId is null', () => {
    render(ui({ groupId: null }));
    expect(screen.queryByText(/Guruh Tafsilotlari/)).not.toBeInTheDocument();
    expect(groupStructureApi.getDetail).not.toHaveBeenCalled();
  });

  it('does not fetch while closed', () => {
    render(ui({ isOpen: false }));
    expect(groupStructureApi.getDetail).not.toHaveBeenCalled();
  });

  it('loads and renders group KPIs and active members', async () => {
    render(ui());
    expect(screen.getByText('Guruh Tafsilotlari: Yuklanmoqda...')).toBeInTheDocument();
    expect(await screen.findByText('Guruh Tafsilotlari: 8-FRONT-A')).toBeInTheDocument();
    expect(groupStructureApi.getDetail).toHaveBeenCalledWith(1);
    expect(groupStructureApi.getGroupHistory).toHaveBeenCalledWith(1);
    expect(screen.getByText('Faol')).toBeInTheDocument();
    expect(screen.getByText('Aziz Rahimov')).toBeInTheDocument();
    expect(screen.getByText('(Yangiariq)')).toBeInTheDocument();
    expect(screen.getByText('8 / 16')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText(/Faol O‘quvchilar \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/A’zolik & Tarix \(2\)/)).toBeInTheDocument();
  });

  it('shows placeholders for missing mentor/branch and an empty member list', async () => {
    vi.mocked(groupStructureApi.getDetail).mockResolvedValueOnce(
      ok({ ...detail, mentor: undefined, branchName: undefined, activeMembers: [] })
    );
    vi.mocked(groupStructureApi.getGroupHistory).mockResolvedValueOnce(ok([]));
    render(ui());
    expect(await screen.findByText('Biriktirilmagan')).toBeInTheDocument();
    expect(screen.getByText('(Bosh filial)')).toBeInTheDocument();
    expect(screen.getByText('Guruhda hozircha o‘quvchilar mavjud emas.')).toBeInTheDocument();
  });

  it('does not crash when history data is null', async () => {
    vi.mocked(groupStructureApi.getGroupHistory).mockResolvedValueOnce({ data: { success: true, data: null } } as never);
    render(ui());
    expect(await screen.findByText(/A’zolik & Tarix \(0\)/)).toBeInTheDocument();
  });

  it('renders a dash instead of "Invalid Date" for bad dates', async () => {
    vi.mocked(groupStructureApi.getDetail).mockResolvedValueOnce(
      ok({ ...detail, activeMembers: [{ ...member, enrolledAt: 'not-a-date' }] })
    );
    render(ui());
    await screen.findByText('Ali Valiyev');
    expect(screen.queryByText('Invalid Date')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows the history tab with transfer reasons', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    const historyTab = screen.getByRole('tab', { name: /A’zolik & Tarix/ });
    fireEvent.mouseDown(historyTab);
    fireEvent.click(historyTab);
    expect(await screen.findByText('Bobur Karimov')).toBeInTheDocument();
    expect(screen.getByText('Vaqt mos kelmadi')).toBeInTheDocument();
    expect(screen.getByText('Ko‘chirilgan')).toBeInTheDocument();
    expect(screen.getByText('Faol a’zo')).toBeInTheDocument();
  });

  it('shows an error toast when loading fails', async () => {
    vi.mocked(groupStructureApi.getDetail).mockRejectedValueOnce(new Error('network'));
    render(ui());
    expect(await screen.findByText('Guruh ma’lumotlarini yuklashda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('unenrolls a student with the prompted reason and refreshes', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('Ko‘chib ketdi');
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: 'Chiqarish' }));
    await waitFor(() =>
      expect(groupStructureApi.unenrollStudent).toHaveBeenCalledWith(1, 77, 'Ko‘chib ketdi')
    );
    await waitFor(() => expect(onRefreshParent).toHaveBeenCalledTimes(1));
    expect(groupStructureApi.getDetail).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the unenroll prompt is cancelled', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue(null);
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: 'Chiqarish' }));
    expect(groupStructureApi.unenrollStudent).not.toHaveBeenCalled();
  });

  it('shows an error toast when unenroll fails', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('');
    vi.mocked(groupStructureApi.unenrollStudent).mockRejectedValueOnce({
      response: { data: { message: 'Ruxsat yo‘q' } },
    });
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: 'Chiqarish' }));
    expect(await screen.findByText('Ruxsat yo‘q')).toBeInTheDocument();
    expect(onRefreshParent).not.toHaveBeenCalled();
  });

  it('opens the transfer sub-modal for a member', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: /Ko‘chirish/ }));
    expect(await screen.findByText('O‘quvchini Ko‘chirish')).toBeInTheDocument();
    const select = screen.getByLabelText('Maqsadli yangi guruh');
    expect(within(select).getByRole('option', { name: /8-FRONT-B/ })).toBeInTheDocument();
  });

  it('opens the enrollment sub-modal and refreshes after enrolling', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: /O‘quvchi biriktirish/ }));
    expect(await screen.findByText('O‘quvchi Biriktirish')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('O‘quvchini tanlang'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Biriktirish' }));
    await waitFor(() => expect(groupStructureApi.enrollStudent).toHaveBeenCalledWith(1, 90));
    await waitFor(() => expect(onRefreshParent).toHaveBeenCalledTimes(1));
    expect(groupStructureApi.getDetail).toHaveBeenCalledTimes(2);
  });

  it('footer close button calls onClose', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    const closeButtons = screen.getAllByRole('button', { name: 'Yopish' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('clears the previous group data when switching groups', async () => {
    const { rerender } = render(ui());
    await screen.findByText('Guruh Tafsilotlari: 8-FRONT-A');

    let resolveDetail!: (v: unknown) => void;
    vi.mocked(groupStructureApi.getDetail).mockReturnValueOnce(new Promise((r) => (resolveDetail = r)) as never);
    rerender(ui({ groupId: 2 }));

    expect(screen.queryByText('Guruh Tafsilotlari: 8-FRONT-A')).not.toBeInTheDocument();
    expect(screen.getByText('Guruh Tafsilotlari: Yuklanmoqda...')).toBeInTheDocument();

    resolveDetail(ok({ ...detail, id: 2, groupCode: '8-FRONT-B', activeMembers: [] }));
    expect(await screen.findByText('Guruh Tafsilotlari: 8-FRONT-B')).toBeInTheDocument();
  });

  it('ignores a stale response from a previously selected group', async () => {
    let resolveFirst!: (v: unknown) => void;
    vi.mocked(groupStructureApi.getDetail)
      .mockReturnValueOnce(new Promise((r) => (resolveFirst = r)) as never)
      .mockResolvedValueOnce(ok({ ...detail, id: 2, groupCode: '8-FRONT-B' }));
    const { rerender } = render(ui());
    rerender(ui({ groupId: 2 }));
    expect(await screen.findByText('Guruh Tafsilotlari: 8-FRONT-B')).toBeInTheDocument();
    resolveFirst(ok(detail));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText('Guruh Tafsilotlari: 8-FRONT-B')).toBeInTheDocument();
  });
});
