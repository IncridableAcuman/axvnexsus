import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AttendanceSheetModal } from '../AttendanceSheetModal';
import { attendanceApi, studentApi } from '@/api';
import type { LessonSessionDto, Student } from '@/types';

vi.mock('@/api', () => ({
  attendanceApi: {
    submitAttendance: vi.fn(),
  },
  studentApi: {
    getAll: vi.fn(),
  },
}));

const baseSession: LessonSessionDto = {
  id: 100,
  groupId: 5,
  groupCode: 'YA-8A',
  mentorId: 1,
  mentorName: 'Aziz Rahimov',
  subject: 'Web Full-Stack',
  lessonDate: '2026-12-29',
  startTime: '14:00',
  endTime: '15:20',
  room: 'Lab 1',
  status: 'SCHEDULED',
};

const roster: Student[] = [
  { id: 1, fullName: 'Ali Valiyev' } as Student,
  { id: 2, fullName: 'Bobur Karimov' } as Student,
];

const makeStudents = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, fullName: `Talaba ${String.fromCharCode(65 + i)}` }) as Student);

describe('AttendanceSheetModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(studentApi.getAll).mockResolvedValue({ data: roster } as never);
    vi.mocked(attendanceApi.submitAttendance).mockResolvedValue({ data: { success: true } } as never);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const ui = (props: Partial<React.ComponentProps<typeof AttendanceSheetModal>> = {}) => (
    <AttendanceSheetModal session={baseSession} isOpen onClose={onClose} onSuccess={onSuccess} {...props} />
  );

  const submitBtn = () => screen.getByRole('button', { name: /Davomatni tasdiqlash/ });

  it('renders nothing without a session', () => {
    render(ui({ session: null }));
    expect(screen.queryByText('Dars Davomati Qaydnomasini Olish')).not.toBeInTheDocument();
    expect(studentApi.getAll).not.toHaveBeenCalled();
  });

  it('does not load the roster while closed', () => {
    render(ui({ isOpen: false }));
    expect(studentApi.getAll).not.toHaveBeenCalled();
  });

  it('renders session info and loads the group roster with everyone present', async () => {
    render(ui());
    expect(screen.getByText('YA-8A')).toBeInTheDocument();
    expect(screen.getByText('Web Full-Stack')).toBeInTheDocument();
    expect(screen.getByText('Aziz Rahimov')).toBeInTheDocument();
    expect(screen.getByText('2026-12-29 (14:00 - 15:20)')).toBeInTheDocument();
    expect(screen.getByText('Lab 1')).toBeInTheDocument();
    expect(screen.getByText('O‘quvchilar ro‘yxati yuklanmoqda...')).toBeInTheDocument();
    expect(submitBtn()).toBeDisabled();

    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
    expect(studentApi.getAll).toHaveBeenCalledWith(undefined, undefined, 5);
    expect(screen.getByText('100% davomat')).toBeInTheDocument();
    expect(screen.getByText('Jami: 2')).toBeInTheDocument();
    expect(screen.getByText('AV')).toBeInTheDocument();
    expect(submitBtn()).not.toBeDisabled();
  });

  it('falls back to group id and "Belgilanmagan" room when fields are missing', async () => {
    render(ui({ session: { ...baseSession, groupCode: undefined, room: undefined } }));
    expect(screen.getByText('Guruh #5')).toBeInTheDocument();
    expect(screen.getByText('Belgilanmagan')).toBeInTheDocument();
    await screen.findByText('Ali Valiyev');
  });

  it('uses existing attendance records instead of fetching the roster', async () => {
    render(
      ui({
        session: {
          ...baseSession,
          attendanceRecords: [
            { studentId: 1, studentName: 'Ali Valiyev', status: 'ABSENT', notes: 'Kasal' },
            { studentId: 9, status: 'LATE' },
          ],
        },
      })
    );
    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('O‘quvchi #9')).toBeInTheDocument();
    expect(studentApi.getAll).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Ali Valiyev uchun izoh')).toHaveValue('Kasal');
    expect(screen.getAllByRole('button', { name: /Kelmagan/, pressed: true })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Kechikkan/, pressed: true })).toHaveLength(1);
    expect(screen.getByText('0% davomat')).toBeInTheDocument();
  });

  it('shows an empty state and blocks submit when the group has no students', async () => {
    vi.mocked(studentApi.getAll).mockResolvedValueOnce({ data: [] } as never);
    render(ui());
    expect(await screen.findByText('Guruhda hech qanday o‘quvchi ro‘yxatga olinmagan.')).toBeInTheDocument();
    expect(submitBtn()).toBeDisabled();
    fireEvent.submit(submitBtn().closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent("Davomat kiritish uchun guruhda o'quvchilar mavjud emas");
    expect(attendanceApi.submitAttendance).not.toHaveBeenCalled();
  });

  it('shows an error when the roster fails to load', async () => {
    vi.mocked(studentApi.getAll).mockRejectedValueOnce(new Error('network'));
    render(ui());
    expect(await screen.findByRole('alert')).toHaveTextContent("O'quvchilar ro'yxatini yuklashda xatolik yuz berdi");
  });

  it('updates individual status, counters and pressed state', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    const absentButtons = screen.getAllByRole('button', { name: 'Kelmagan' });
    fireEvent.click(absentButtons[0]);
    expect(absentButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('50% davomat')).toBeInTheDocument();
    expect(screen.getByText(/1 kelmagan/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Kechikkan' })[1]);
    expect(screen.getByText(/1 kechikkan/)).toBeInTheDocument();
    expect(screen.getByText('1 / 2 qatnashgan')).toBeInTheDocument();
  });

  it('marks everyone absent / present in bulk', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: /Barchasi kelmagan/ }));
    expect(screen.getByText('0% davomat')).toBeInTheDocument();
    expect(screen.getByText(/2 kelmagan/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Barchasi hozir/ }));
    expect(screen.getByText('100% davomat')).toBeInTheDocument();
  });

  it('submits records with trimmed notes, then calls onSuccess and onClose', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getAllByRole('button', { name: 'Sababli' })[1]);
    fireEvent.change(screen.getByLabelText('Bobur Karimov uchun izoh'), { target: { value: '  Ota-onasi xabar berdi ' } });
    fireEvent.change(screen.getByLabelText('Ali Valiyev uchun izoh'), { target: { value: '   ' } });
    fireEvent.click(submitBtn());

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(attendanceApi.submitAttendance).toHaveBeenCalledWith(100, [
      { studentId: 1, status: 'PRESENT', notes: undefined },
      { studentId: 2, status: 'EXCUSED', notes: 'Ota-onasi xabar berdi' },
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the server error and stays open when submit fails', async () => {
    vi.mocked(attendanceApi.submitAttendance).mockRejectedValueOnce({
      response: { data: { message: 'Davomat allaqachon yopilgan' } },
    });
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(submitBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('Davomat allaqachon yopilgan');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('uses a generic error message when the server gives none', async () => {
    vi.mocked(attendanceApi.submitAttendance).mockRejectedValueOnce(new Error('x'));
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(submitBtn());
    expect(await screen.findByText('Davomatni saqlashda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('shows saving state and blocks a second submit', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(attendanceApi.submitAttendance).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    render(ui());
    await screen.findByText('Ali Valiyev');
    const form = submitBtn().closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByRole('button', { name: /Saqlanmoqda/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(form);
    expect(attendanceApi.submitAttendance).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('shows search only for larger rosters and filters by name', async () => {
    vi.mocked(studentApi.getAll).mockResolvedValueOnce({ data: makeStudents(6) } as never);
    render(ui());
    await screen.findByText('Talaba A');
    const search = screen.getByLabelText('O‘quvchi ismi bo‘yicha qidiruv');
    fireEvent.change(search, { target: { value: 'talaba c' } });
    expect(screen.getByText('Talaba C')).toBeInTheDocument();
    expect(screen.queryByText('Talaba A')).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('Qidiruv bo‘yicha o‘quvchi topilmadi.')).toBeInTheDocument();
  });

  it('hides search for small rosters', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    expect(screen.queryByLabelText('O‘quvchi ismi bo‘yicha qidiruv')).not.toBeInTheDocument();
  });

  it('cancel calls onClose', async () => {
    render(ui());
    await screen.findByText('Ali Valiyev');
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never shows or submits the previous session roster while the next one loads', async () => {
    const { rerender } = render(ui());
    await screen.findByText('Ali Valiyev');

    let resolveNext!: (v: unknown) => void;
    vi.mocked(studentApi.getAll).mockReturnValueOnce(new Promise((r) => (resolveNext = r)) as never);
    rerender(ui({ session: { ...baseSession, id: 200, groupId: 6, groupCode: 'YA-9B' } }));

    expect(screen.queryByText('Ali Valiyev')).not.toBeInTheDocument();
    expect(submitBtn()).toBeDisabled();
    fireEvent.submit(submitBtn().closest('form')!);
    expect(attendanceApi.submitAttendance).not.toHaveBeenCalled();

    resolveNext({ data: [{ id: 3, fullName: 'Sardor Aliyev' }] });
    expect(await screen.findByText('Sardor Aliyev')).toBeInTheDocument();
  });
});
