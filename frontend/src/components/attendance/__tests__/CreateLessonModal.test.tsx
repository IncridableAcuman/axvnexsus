import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CreateLessonModal } from '../CreateLessonModal';
import { attendanceApi, timeSlotApi } from '@/api';
import { queryClient } from '@/app/providers/QueryProvider';
import type { Mentor, StudyGroup } from '@/types';

vi.mock('@/api', () => ({
  attendanceApi: {
    createSession: vi.fn(),
  },
  timeSlotApi: {
    getActive: vi.fn(),
  },
}));

const mentors: Mentor[] = [
  { id: 1, fullName: 'Aziz Rahimov', role: 'MENTOR' },
  { id: 2, fullName: 'Dilnoza Karimova', role: 'SENIOR_MENTOR' },
];

const groups: StudyGroup[] = [
  { id: 10, groupCode: 'YA-8A', gradeLevel: '8-sinf', subject: 'Web Full-Stack', room: 'Lab 1', mentor: mentors[0] },
  {
    id: 11,
    groupCode: 'YA-9B',
    gradeLevel: '9-sinf',
    subject: 'Python',
    room: 'Lab 2',
    mentor: mentors[1],
    scheduleTime: '16:30 - 18:00',
  },
];

const slots = [
  { id: 1, name: 'Ertalabki', startTime: '09:30', endTime: '11:00', active: true },
  { id: 3, name: 'Kechki', startTime: '16:30', endTime: '18:00', active: true },
];

const localToday = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

describe('CreateLessonModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(timeSlotApi.getActive).mockResolvedValue(slots);
    vi.mocked(attendanceApi.createSession).mockResolvedValue({ data: { success: true } } as never);
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const ui = (props: Partial<React.ComponentProps<typeof CreateLessonModal>> = {}) => (
    <CreateLessonModal isOpen onClose={onClose} groups={groups} mentors={mentors} onSuccess={onSuccess} {...props} />
  );

  const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Darsni saqlash' }).closest('form')!);

  it('renders nothing when closed', () => {
    render(ui({ isOpen: false }));
    expect(screen.queryByText('Yangi Dars Mashg‘ulotini Rejalashtirish')).not.toBeInTheDocument();
  });

  it('renders labelled fields pre-filled from the first group, with local today as date', async () => {
    render(ui());
    expect(screen.getByText('Yangi Dars Mashg‘ulotini Rejalashtirish')).toBeInTheDocument();
    expect(screen.getByLabelText("O'quv Guruhi")).toHaveValue('10');
    expect(screen.getByLabelText("Mas'ul Mentor")).toHaveValue('1');
    expect(screen.getByLabelText(/Fan \/ Yo‘nalish nomi/)).toHaveValue('Web Full-Stack');
    expect(screen.getByLabelText(/Dars mavzusi/)).toHaveValue('');
    expect(screen.getByLabelText(/Sana/)).toHaveValue(localToday());
    expect(screen.getByLabelText(/Boshlanish/)).toHaveValue('14:00');
    expect(screen.getByLabelText(/Tugash/)).toHaveValue('15:20');
    expect(screen.getByLabelText(/O‘quv xonasi/)).toHaveValue('Lab 1');
    expect(await screen.findByRole('option', { name: 'Kechki (16:30 – 18:00)' })).toBeInTheDocument();
  });

  it('shows placeholders when there are no groups or mentors', () => {
    render(ui({ groups: [], mentors: [] }));
    expect(screen.getByRole('option', { name: 'Guruhlar mavjud emas (yuklanmoqda...)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mentorlar mavjud emas (yuklanmoqda...)' })).toBeInTheDocument();
  });

  it('blocks submit with a required-fields error when there is no group/mentor', () => {
    render(ui({ groups: [], mentors: [] }));
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent("Barcha majburiy maydonlarni to'ldiring");
    expect(attendanceApi.createSession).not.toHaveBeenCalled();
  });

  it('blocks submit when subject is blank', () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Fan \/ Yo‘nalish nomi/), { target: { value: '   ' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent("Barcha majburiy maydonlarni to'ldiring");
    expect(attendanceApi.createSession).not.toHaveBeenCalled();
  });

  it('blocks submit when end time is not after start time', () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Boshlanish/), { target: { value: '16:00' } });
    fireEvent.change(screen.getByLabelText(/Tugash/), { target: { value: '15:00' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent("Dars boshlanish vaqti tugash vaqtidan oldin bo'lishi shart");
    expect(attendanceApi.createSession).not.toHaveBeenCalled();
  });

  it('selecting a group syncs subject, room, mentor and time slot', async () => {
    render(ui());
    await screen.findByRole('option', { name: 'Kechki (16:30 – 18:00)' });
    fireEvent.change(screen.getByLabelText("O'quv Guruhi"), { target: { value: '11' } });
    expect(screen.getByLabelText(/Fan \/ Yo‘nalish nomi/)).toHaveValue('Python');
    expect(screen.getByLabelText(/O‘quv xonasi/)).toHaveValue('Lab 2');
    expect(screen.getByLabelText("Mas'ul Mentor")).toHaveValue('2');
    expect(screen.getByLabelText(/Boshlanish/)).toHaveValue('16:30');
    expect(screen.getByLabelText(/Tugash/)).toHaveValue('18:00');
    expect(screen.getByLabelText('Dars vaqtini tanlang')).toHaveValue('3');
  });

  it('picking a time slot sets times; editing a time switches back to custom', async () => {
    render(ui());
    await screen.findByRole('option', { name: 'Ertalabki (09:30 – 11:00)' });
    fireEvent.change(screen.getByLabelText('Dars vaqtini tanlang'), { target: { value: '1' } });
    expect(screen.getByLabelText(/Boshlanish/)).toHaveValue('09:30');
    expect(screen.getByLabelText(/Tugash/)).toHaveValue('11:00');
    fireEvent.change(screen.getByLabelText(/Tugash/), { target: { value: '11:30' } });
    expect(screen.getByLabelText('Dars vaqtini tanlang')).toHaveValue('custom');
  });

  it('keeps fallback slots when the time-slot request fails', async () => {
    vi.mocked(timeSlotApi.getActive).mockRejectedValueOnce(new Error('x'));
    render(ui());
    await waitFor(() => expect(timeSlotApi.getActive).toHaveBeenCalled());
    expect(screen.getByRole('option', { name: /Ertalabki smena \(Morning\)/ })).toBeInTheDocument();
  });

  it('creates the session with ISO datetimes, invalidates caches and closes', async () => {
    render(ui());
    fireEvent.change(screen.getByLabelText(/Dars mavzusi/), { target: { value: '  React Hooks ' } });
    fireEvent.change(screen.getByLabelText(/Sana/), { target: { value: '2027-01-15' } });
    fireEvent.change(screen.getByLabelText(/O‘quv xonasi/), { target: { value: '  ' } });
    submit();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(attendanceApi.createSession).toHaveBeenCalledWith({
      groupId: 10,
      mentorId: 1,
      subject: 'Web Full-Stack',
      topic: 'React Hooks',
      roomNumber: undefined,
      startTime: '2027-01-15T14:00:00',
      endTime: '2027-01-15T15:20:00',
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['lessons'] });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['today-sessions'] });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows conflict details from the server and stays open', async () => {
    vi.mocked(attendanceApi.createSession).mockRejectedValueOnce({
      response: {
        data: {
          message: 'Xona band',
          conflicts: [{ resourceName: 'Lab 1', startTime: '14:00', endTime: '15:00' }],
        },
      },
    });
    render(ui());
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Xona band: Lab 1 (14:00 - 15:00)');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows plain server message or generic fallback', async () => {
    vi.mocked(attendanceApi.createSession)
      .mockRejectedValueOnce({ response: { data: { message: 'Mentor band' } } })
      .mockRejectedValueOnce(new Error('x'));
    render(ui());
    submit();
    expect(await screen.findByText('Mentor band')).toBeInTheDocument();
    submit();
    expect(await screen.findByText('Darsni rejalashtirishda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('shows loading state and ignores repeated submits', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(attendanceApi.createSession).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    render(ui());
    const form = screen.getByRole('button', { name: 'Darsni saqlash' }).closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByRole('button', { name: 'Rejalashtirilmoqda...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(form);
    expect(attendanceApi.createSession).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cancel calls onClose', () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clears a previous error when reopened', () => {
    const { rerender } = render(ui());
    fireEvent.change(screen.getByLabelText(/Fan \/ Yo‘nalish nomi/), { target: { value: '' } });
    submit();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(ui({ isOpen: false }));
    rerender(ui({ isOpen: true }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
