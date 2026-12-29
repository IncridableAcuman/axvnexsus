import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { StudentTransferModal } from '../StudentTransferModal';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { groupStructureApi } from '@/api';
import type { GroupMembershipDto, StudyGroup } from '@/types';

vi.mock('@/api', () => ({
  groupStructureApi: {
    transferStudent: vi.fn(),
  },
}));

const membership: GroupMembershipDto = {
  id: 500,
  studentId: 77,
  studentName: 'Ali Valiyev',
  studentGrade: '8-sinf',
  groupId: 1,
  groupCode: '8-FRONT-A',
  status: 'ACTIVE',
  enrolledAt: '2026-09-01T00:00:00',
};

const groups: StudyGroup[] = [
  { id: 1, groupCode: '8-FRONT-A', gradeLevel: '8-sinf', status: 'ACTIVE' },
  { id: 2, groupCode: '8-FRONT-B', gradeLevel: '8-sinf', subject: 'Web', status: 'ACTIVE', studentCount: 10, maxCapacity: 16 },
  { id: 3, groupCode: '8-OLD', gradeLevel: '8-sinf', status: 'ARCHIVED' },
  { id: 4, groupCode: '9-PY', gradeLevel: '9-sinf', status: 'ACTIVE' },
];

describe('StudentTransferModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(groupStructureApi.transferStudent).mockResolvedValue({ data: { success: true } } as never);
  });

  const ui = (props: Partial<React.ComponentProps<typeof StudentTransferModal>> = {}) => (
    <ToastProvider>
      <StudentTransferModal
        membership={membership}
        currentGroupId={1}
        availableGroups={groups}
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        {...props}
      />
    </ToastProvider>
  );

  const select = () => screen.getByLabelText('Maqsadli yangi guruh');
  const submitBtn = () => screen.getByRole('button', { name: 'Ko‘chirishni tasdiqlash' });

  it('renders nothing without a membership', () => {
    render(ui({ membership: null }));
    expect(screen.queryByText('O‘quvchini Ko‘chirish')).not.toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(ui({ isOpen: false }));
    expect(screen.queryByText('O‘quvchini Ko‘chirish')).not.toBeInTheDocument();
  });

  it('shows the student, current group and only active other groups', () => {
    render(ui());
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('8-FRONT-A')).toBeInTheDocument();
    const options = within(select()).getAllByRole('option').map((o) => o.textContent);
    expect(options).toHaveLength(3);
    expect(options[1]).toBe('8-FRONT-B — 8-sinf (Web) [Sig‘im: 10/16]');
    expect(options[2]).toBe('9-PY — 9-sinf (Dasturlash) [Sig‘im: 0/16]');
  });

  it('shows an empty-state option when no target groups exist', () => {
    render(ui({ availableGroups: [groups[0], groups[2]] }));
    expect(screen.getByRole('option', { name: 'Ko‘chirish uchun faol guruhlar mavjud emas' })).toBeInTheDocument();
    expect(submitBtn()).toBeDisabled();
  });

  it('warns and does not call the API without a target group', async () => {
    render(ui());
    expect(submitBtn()).toBeDisabled();
    fireEvent.submit(submitBtn().closest('form')!);
    expect(await screen.findByText('Iltimos, ko‘chirilayotgan maqsadli guruhni tanlang')).toBeInTheDocument();
    expect(groupStructureApi.transferStudent).not.toHaveBeenCalled();
  });

  it('transfers with trimmed reason, toasts success and closes', async () => {
    render(ui());
    fireEvent.change(select(), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Ko‘chirish sababi/), { target: { value: '  Vaqt mos emas  ' } });
    fireEvent.click(submitBtn());
    await waitFor(() =>
      expect(groupStructureApi.transferStudent).toHaveBeenCalledWith(1, 77, 2, 'Vaqt mos emas')
    );
    expect(await screen.findByText(/Ali Valiyev yangi guruhga muvaffaqiyatli ko‘chirildi/)).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends undefined reason when the reason is blank', async () => {
    render(ui());
    fireEvent.change(select(), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/Ko‘chirish sababi/), { target: { value: '   ' } });
    fireEvent.click(submitBtn());
    await waitFor(() => expect(groupStructureApi.transferStudent).toHaveBeenCalledWith(1, 77, 4, undefined));
  });

  it('shows an error toast and stays open on failure', async () => {
    vi.mocked(groupStructureApi.transferStudent).mockRejectedValueOnce({
      response: { data: { message: 'Maqsadli guruh to‘lgan' } },
    });
    render(ui());
    fireEvent.change(select(), { target: { value: '2' } });
    fireEvent.click(submitBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('Maqsadli guruh to‘lgan');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('uses a generic error message when the server gives none', async () => {
    vi.mocked(groupStructureApi.transferStudent).mockRejectedValueOnce(new Error('x'));
    render(ui());
    fireEvent.change(select(), { target: { value: '2' } });
    fireEvent.click(submitBtn());
    expect(await screen.findByText('Ko‘chirishda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('disables buttons while transferring and ignores a second submit', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(groupStructureApi.transferStudent).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    render(ui());
    fireEvent.change(select(), { target: { value: '2' } });
    const form = submitBtn().closest('form')!;
    fireEvent.submit(form);
    await waitFor(() => expect(submitBtn()).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(form);
    expect(groupStructureApi.transferStudent).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cancel calls onClose', () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resets target group and reason when opened for another student', () => {
    const { rerender } = render(ui());
    fireEvent.change(select(), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Ko‘chirish sababi/), { target: { value: 'eski sabab' } });

    rerender(ui({ membership: null, isOpen: false }));
    rerender(ui({ membership: { ...membership, id: 501, studentId: 78, studentName: 'Bobur' } }));

    expect(select()).toHaveValue('');
    expect(screen.getByLabelText(/Ko‘chirish sababi/)).toHaveValue('');
  });
});
