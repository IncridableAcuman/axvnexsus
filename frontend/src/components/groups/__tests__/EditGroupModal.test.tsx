import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EditGroupModal } from '../EditGroupModal';
import { groupStructureApi, branchApi } from '@/api';
import type { Mentor, BranchDto, StudyGroup } from '@/types';

vi.mock('@/api', () => ({
  groupStructureApi: {
    update: vi.fn(),
  },
  branchApi: {
    getAll: vi.fn(),
  },
}));

const mentors: Mentor[] = [
  { id: 7, fullName: 'Aziz Rahimov', role: 'SENIOR_MENTOR' },
  { id: 8, fullName: 'Dilnoza Karimova', role: 'MENTOR' },
];

const branches = [
  { id: 3, name: 'Yangiariq', code: 'YNG' },
  { id: 4, name: 'Urganch', code: 'URG' },
] as BranchDto[];

const group: StudyGroup = {
  id: 42,
  groupCode: '8-FRONT-A',
  gradeLevel: '9-sinf',
  subject: 'Web Full-Stack',
  room: 'Lab 1',
  scheduleDays: 'Dush-Chor-Jum',
  scheduleTime: '14:00 - 15:30',
  maxCapacity: 20,
  status: 'ACTIVE',
  mentor: mentors[0],
  branchId: 3,
};

describe('EditGroupModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(groupStructureApi.update).mockResolvedValue({ data: { success: true } } as never);
    vi.mocked(branchApi.getAll).mockResolvedValue({ data: { success: true, data: [] } } as never);
  });

  const renderModal = (props: Partial<React.ComponentProps<typeof EditGroupModal>> = {}) =>
    render(
      <EditGroupModal
        isOpen
        onClose={onClose}
        group={group}
        mentors={mentors}
        branches={branches}
        onSuccess={onSuccess}
        {...props}
      />
    );

  const submitForm = () => {
    fireEvent.submit(screen.getByRole('button', { name: 'Saqlash' }).closest('form')!);
  };

  it('renders nothing when group is null', () => {
    renderModal({ group: null });
    expect(screen.queryByText('Guruhni tahrirlash')).not.toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByText('Guruhni tahrirlash')).not.toBeInTheDocument();
  });

  it('pre-fills every field from the group', () => {
    renderModal();
    expect(screen.getByText(/8-FRONT-A — parametrlarini/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Guruh kodi/)).toHaveValue('8-FRONT-A');
    expect(screen.getByLabelText('Sinf bosqichi')).toHaveValue('9-sinf');
    expect(screen.getByLabelText('Fan / Yo‘nalish')).toHaveValue('Web Full-Stack');
    expect(screen.getByLabelText('Biriktirilgan filial')).toHaveValue('3');
    expect(screen.getByLabelText('Bosh mentor')).toHaveValue('7');
    expect(screen.getByLabelText('Xona / Lab')).toHaveValue('Lab 1');
    expect(screen.getByLabelText('Maksimal sig‘im')).toHaveValue(20);
    expect(screen.getByLabelText('Holati')).toHaveValue('ACTIVE');
    expect(screen.getByLabelText('Mashg‘ulot kunlari')).toHaveValue('Dush-Chor-Jum');
    expect(screen.getByLabelText('Mashg‘ulot vaqti')).toHaveValue('14:00 - 15:30');
  });

  it('falls back to defaults for missing optional fields and nested branch id', () => {
    renderModal({
      group: { id: 1, groupCode: 'X', gradeLevel: '', branch: { id: 4 } as never } as StudyGroup,
    });
    expect(screen.getByLabelText('Sinf bosqichi')).toHaveValue('8-sinf');
    expect(screen.getByLabelText('Maksimal sig‘im')).toHaveValue(16);
    expect(screen.getByLabelText('Holati')).toHaveValue('ACTIVE');
    expect(screen.getByLabelText('Bosh mentor')).toHaveValue('');
    expect(screen.getByLabelText('Biriktirilgan filial')).toHaveValue('4');
  });

  it('fetches branches when none are provided', async () => {
    vi.mocked(branchApi.getAll).mockResolvedValueOnce({
      data: { success: true, data: [{ id: 9, name: 'Xiva', code: 'XIV' }] },
    } as never);
    renderModal({ branches: undefined });
    expect(await screen.findByRole('option', { name: 'Xiva (XIV)' })).toBeInTheDocument();
  });

  it('blocks submit when group code is cleared', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh kodi/), { target: { value: '  ' } });
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent('Guruh kodi kiritilishi shart');
    expect(groupStructureApi.update).not.toHaveBeenCalled();
  });

  it('blocks submit when capacity is emptied (would otherwise send 0)', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Maksimal sig‘im'), { target: { value: '' } });
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent("Maksimal sig'im 1 dan 50 gacha bo'lishi kerak");
    expect(groupStructureApi.update).not.toHaveBeenCalled();
  });

  it('submits the trimmed payload and closes on success', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh kodi/), { target: { value: ' 8-FRONT-B ' } });
    fireEvent.change(screen.getByLabelText('Fan / Yo‘nalish'), { target: { value: ' Python ' } });
    fireEvent.change(screen.getByLabelText('Xona / Lab'), { target: { value: ' Lab 3 ' } });
    fireEvent.change(screen.getByLabelText('Maksimal sig‘im'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Holati'), { target: { value: 'COMPLETED' } });
    fireEvent.change(screen.getByLabelText('Bosh mentor'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Biriktirilgan filial'), { target: { value: '4' } });
    submitForm();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(groupStructureApi.update).toHaveBeenCalledWith(
      42,
      {
        groupCode: '8-FRONT-B',
        gradeLevel: '9-sinf',
        subject: 'Python',
        room: 'Lab 3',
        scheduleDays: 'Dush-Chor-Jum',
        scheduleTime: '14:00 - 15:30',
        maxCapacity: 18,
        status: 'COMPLETED',
      },
      undefined,
      undefined,
      4
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the server error and stays open', async () => {
    vi.mocked(groupStructureApi.update).mockRejectedValueOnce({
      response: { data: { message: 'Sig‘im joriy o‘quvchilar sonidan kam' } },
    });
    renderModal();
    submitForm();
    expect(await screen.findByText('Sig‘im joriy o‘quvchilar sonidan kam')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('falls back to a generic error', async () => {
    vi.mocked(groupStructureApi.update).mockRejectedValueOnce(new Error('x'));
    renderModal();
    submitForm();
    expect(await screen.findByText('Guruh ma‘lumotlarini yangilashda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('shows loading state while saving', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(groupStructureApi.update).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    renderModal();
    submitForm();
    expect(await screen.findByRole('button', { name: 'Saqlanmoqda...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    resolve({ data: {} });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cancel calls onClose without saving', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(groupStructureApi.update).not.toHaveBeenCalled();
  });

  it('discards unsaved edits and errors when reopened', () => {
    const { rerender } = renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh kodi/), { target: { value: '' } });
    submitForm();
    expect(screen.getByRole('alert')).toBeInTheDocument();

    const props = { onClose, onSuccess, mentors, branches, group };
    rerender(<EditGroupModal isOpen={false} {...props} />);
    rerender(<EditGroupModal isOpen {...props} />);
    expect(screen.getByLabelText(/Guruh kodi/)).toHaveValue('8-FRONT-A');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
