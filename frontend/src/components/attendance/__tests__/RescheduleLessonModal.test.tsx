import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RescheduleLessonModal } from '../RescheduleLessonModal';
import { attendanceApi } from '@/api';
import type { LessonSessionDto } from '@/types';

vi.mock('@/api', () => ({
  attendanceApi: {
    rescheduleSession: vi.fn(),
  },
}));

const session: LessonSessionDto = {
  id: 55,
  groupId: 5,
  groupCode: 'YA-8A',
  mentorId: 1,
  mentorName: 'Aziz Rahimov',
  subject: 'Web Full-Stack',
  startTime: '2026-12-30T14:00:00',
  endTime: '2026-12-30T15:20:00',
  roomNumber: 'Lab 1',
  status: 'SCHEDULED',
};

describe('RescheduleLessonModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(attendanceApi.rescheduleSession).mockResolvedValue({ data: { success: true } } as never);
  });

  const ui = (props: Partial<React.ComponentProps<typeof RescheduleLessonModal>> = {}) => (
    <RescheduleLessonModal session={session} isOpen onClose={onClose} onSuccess={onSuccess} {...props} />
  );

  const submit = () =>
    fireEvent.submit(screen.getByRole('button', { name: 'Ko‘chirishni tasdiqlash' }).closest('form')!);

  it('renders nothing without a session', () => {
    render(ui({ session: null }));
    expect(screen.queryByText('Dars Vaqtini Ko‘chirish (Reschedule)')).not.toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(ui({ isOpen: false }));
    expect(screen.queryByText('Dars Vaqtini Ko‘chirish (Reschedule)')).not.toBeInTheDocument();
  });

  it('pre-fills date/time/room from ISO session times', () => {
    render(ui());
    expect(screen.getByText('Web Full-Stack')).toBeInTheDocument();
    expect(screen.getByText('YA-8A')).toBeInTheDocument();
    expect(screen.getByText('Aziz Rahimov')).toBeInTheDocument();
    expect(screen.getByLabelText(/Yangi sana/)).toHaveValue('2026-12-30');
    expect(screen.getByLabelText(/Boshlanish vaqti/)).toHaveValue('14:00');
    expect(screen.getByLabelText(/Tugash vaqti/)).toHaveValue('15:20');
    expect(screen.getByLabelText(/Yangi o‘quv xonasi/)).toHaveValue('Lab 1');
  });

  it('pre-fills from plain HH:mm times plus lessonDate and room fallback', () => {
    render(
      ui({
        session: {
          ...session,
          startTime: '09:30',
          endTime: '11:00',
          lessonDate: '2027-02-01',
          roomNumber: undefined,
          room: 'Lab 2',
        },
      })
    );
    expect(screen.getByLabelText(/Yangi sana/)).toHaveValue('2027-02-01');
    expect(screen.getByLabelText(/Boshlanish vaqti/)).toHaveValue('09:30');
    expect(screen.getByLabelText(/Tugash vaqti/)).toHaveValue('11:00');
    expect(screen.getByLabelText(/Yangi o‘quv xonasi/)).toHaveValue('Lab 2');
  });

  it('blocks submit when the date is missing (would otherwise send an invalid datetime)', () => {
    render(ui({ session: { ...session, startTime: '09:30', endTime: '11:00', lessonDate: undefined } }));
    expect(screen.getByLabelText(/Yangi sana/)).toHaveValue('');
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent("Yangi sana va vaqtni to'liq kiriting");
    expect(attendanceApi.rescheduleSession).not.toHaveBeenCalled();
  });

  it('blocks submit when end is not after start', () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Tugash vaqti/), { target: { value: '14:00' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent("Boshlanish vaqti tugash vaqtidan oldin bo'lishi shart");
    expect(attendanceApi.rescheduleSession).not.toHaveBeenCalled();
  });

  it('reschedules with ISO datetimes and trimmed room, then closes', async () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Yangi sana/), { target: { value: '2027-01-05' } });
    fireEvent.change(screen.getByLabelText(/Boshlanish vaqti/), { target: { value: '16:30' } });
    fireEvent.change(screen.getByLabelText(/Tugash vaqti/), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText(/Yangi o‘quv xonasi/), { target: { value: '  Xona 202 ' } });
    submit();
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(attendanceApi.rescheduleSession).toHaveBeenCalledWith(55, {
      newStartTime: '2027-01-05T16:30:00',
      newEndTime: '2027-01-05T18:00:00',
      newRoomNumber: 'Xona 202',
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends undefined room when blank', async () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Yangi o‘quv xonasi/), { target: { value: '   ' } });
    submit();
    await waitFor(() => expect(attendanceApi.rescheduleSession).toHaveBeenCalled());
    expect(vi.mocked(attendanceApi.rescheduleSession).mock.calls[0][1].newRoomNumber).toBeUndefined();
  });

  it('shows the server error and stays open', async () => {
    vi.mocked(attendanceApi.rescheduleSession).mockRejectedValueOnce({
      response: { data: { message: 'Xona band' } },
    });
    render(ui());
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Xona band');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('uses a generic error message when the server gives none', async () => {
    vi.mocked(attendanceApi.rescheduleSession).mockRejectedValueOnce(new Error('x'));
    render(ui());
    submit();
    expect(await screen.findByText('Darsni ko‘chirishda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('shows loading state and ignores repeated submits', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(attendanceApi.rescheduleSession).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    render(ui());
    const form = screen.getByRole('button', { name: 'Ko‘chirishni tasdiqlash' }).closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByRole('button', { name: 'Ko‘chirilmoqda...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(form);
    expect(attendanceApi.rescheduleSession).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cancel calls onClose', () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clears a previous error and edits when reopened', () => {
    const { rerender } = render(ui());
    fireEvent.change(screen.getByLabelText(/Tugash vaqti/), { target: { value: '13:00' } });
    submit();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(ui({ isOpen: false }));
    rerender(ui({ isOpen: true }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Tugash vaqti/)).toHaveValue('15:20');
  });
});
