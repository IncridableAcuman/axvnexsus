import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { StudentEnrollmentModal } from '../StudentEnrollmentModal';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { groupStructureApi } from '@/api';
import type { Student, StudyGroup } from '@/types';

vi.mock('@/api', () => ({
  groupStructureApi: {
    enrollStudent: vi.fn(),
  },
}));

const otherGroup = { id: 2, groupCode: '9-PY-A', gradeLevel: '9-sinf' } as StudyGroup;
const thisGroup = { id: 1, groupCode: '8-FRONT-A', gradeLevel: '8-sinf' } as StudyGroup;

const students: Student[] = [
  { id: 11, fullName: 'Ali Valiyev', gradeLevel: '8-sinf' } as Student,
  { id: 12, fullName: 'Bobur Karimov', gradeLevel: '9-sinf', studyGroup: otherGroup } as Student,
  { id: 13, fullName: 'Sardor Aliyev', gradeLevel: '8-sinf', studyGroup: thisGroup } as Student,
];

describe('StudentEnrollmentModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(groupStructureApi.enrollStudent).mockResolvedValue({ data: { success: true } } as never);
  });

  const ui = (props: Partial<React.ComponentProps<typeof StudentEnrollmentModal>> = {}) => (
    <ToastProvider>
      <StudentEnrollmentModal
        groupId={1}
        groupCode="8-FRONT-A"
        allStudents={students}
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        {...props}
      />
    </ToastProvider>
  );

  const select = () => screen.getByLabelText('O‘quvchini tanlang');
  const submitBtn = () => screen.getByRole('button', { name: 'Biriktirish' });

  it('renders nothing when closed', () => {
    render(ui({ isOpen: false }));
    expect(screen.queryByText('O‘quvchi Biriktirish')).not.toBeInTheDocument();
  });

  it('renders title with group code and student options', () => {
    render(ui());
    expect(screen.getByText('O‘quvchi Biriktirish')).toBeInTheDocument();
    expect(screen.getByText('8-FRONT-A')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Ali Valiyev \(8-sinf\) \[Guruhsiz\]/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bobur Karimov \(9-sinf\) \[Hozirgi: 9-PY-A\]/ })).toBeInTheDocument();
  });

  it('hides students who are already members of this group', () => {
    render(ui());
    expect(within(select()).queryByText(/Sardor Aliyev/)).not.toBeInTheDocument();
  });

  it('shows an empty-state option when no students can be enrolled', () => {
    render(ui({ allStudents: [] }));
    expect(screen.getByRole('option', { name: 'Biriktirish uchun o‘quvchilar mavjud emas' })).toBeInTheDocument();
    expect(submitBtn()).toBeDisabled();
  });

  it('keeps submit disabled until a student is selected', () => {
    render(ui());
    expect(submitBtn()).toBeDisabled();
    fireEvent.change(select(), { target: { value: '11' } });
    expect(submitBtn()).not.toBeDisabled();
  });

  it('warns and does not call the API when submitted without a selection', async () => {
    render(ui());
    fireEvent.submit(submitBtn().closest('form')!);
    expect(await screen.findByText('Iltimos, biriktiriladigan o‘quvchini tanlang')).toBeInTheDocument();
    expect(groupStructureApi.enrollStudent).not.toHaveBeenCalled();
  });

  it('enrolls the selected student, toasts success and closes', async () => {
    render(ui());
    fireEvent.change(select(), { target: { value: '12' } });
    fireEvent.click(submitBtn());
    await waitFor(() => expect(groupStructureApi.enrollStudent).toHaveBeenCalledWith(1, 12));
    expect(await screen.findByText('O‘quvchi guruhga muvaffaqiyatli a’zo qilindi')).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows an error toast and stays open on failure', async () => {
    vi.mocked(groupStructureApi.enrollStudent).mockRejectedValueOnce({
      response: { data: { message: 'Guruh to‘lgan' } },
    });
    render(ui());
    fireEvent.change(select(), { target: { value: '11' } });
    fireEvent.click(submitBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('Guruh to‘lgan');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('uses a generic error message when the server gives none', async () => {
    vi.mocked(groupStructureApi.enrollStudent).mockRejectedValueOnce(new Error('x'));
    render(ui());
    fireEvent.change(select(), { target: { value: '11' } });
    fireEvent.click(submitBtn());
    expect(await screen.findByText('Biriktirishda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('disables buttons while enrolling and prevents double submit', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(groupStructureApi.enrollStudent).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    render(ui());
    fireEvent.change(select(), { target: { value: '11' } });
    const form = submitBtn().closest('form')!;
    fireEvent.submit(form);
    await waitFor(() => expect(submitBtn()).toHaveAttribute('aria-busy', 'true'));
    expect(submitBtn()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(form);
    expect(groupStructureApi.enrollStudent).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cancel calls onClose', () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clears the previous selection when reopened', () => {
    const { rerender } = render(ui());
    fireEvent.change(select(), { target: { value: '11' } });
    expect(select()).toHaveValue('11');
    rerender(ui({ isOpen: false }));
    rerender(ui({ isOpen: true }));
    expect(select()).toHaveValue('');
  });
});
