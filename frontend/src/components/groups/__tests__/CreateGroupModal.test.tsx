import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CreateGroupModal } from '../CreateGroupModal';
import { groupStructureApi, branchApi } from '@/api';
import type { Mentor, BranchDto } from '@/types';

vi.mock('@/api', () => ({
  groupStructureApi: {
    create: vi.fn(),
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

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('CreateGroupModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(groupStructureApi.create).mockResolvedValue({ data: { success: true } } as never);
    vi.mocked(branchApi.getAll).mockResolvedValue({ data: { success: true, data: [] } } as never);
  });

  const renderModal = (props: Partial<React.ComponentProps<typeof CreateGroupModal>> = {}) =>
    render(
      <CreateGroupModal
        isOpen
        onClose={onClose}
        mentors={mentors}
        branches={branches}
        onSuccess={onSuccess}
        {...props}
      />
    );

  const submitForm = () => {
    const form = screen.getByRole('button', { name: /Guruhni ochish/ }).closest('form')!;
    fireEvent.submit(form);
  };

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByText("Yangi o'quv guruhi yaratish")).not.toBeInTheDocument();
  });

  it('renders the form with labelled fields and default values when open', () => {
    renderModal();
    expect(screen.getByText("Yangi o'quv guruhi yaratish")).toBeInTheDocument();
    expect(screen.getByLabelText(/Guruh nomi/)).toHaveValue('');
    expect(screen.getByLabelText('Sinf bosqichi')).toHaveValue('8-sinf');
    expect(screen.getByLabelText(/Maksimal sig'im/)).toHaveValue(16);
    expect(screen.getByLabelText('Dars kunlari')).toHaveValue('Dush-Chor-Jum');
    expect(screen.getByLabelText('Dars vaqti')).toHaveValue('14:00 - 16:00');
    expect(screen.getByLabelText('Biriktirilgan Mentor')).toHaveValue('7');
    expect(screen.getByLabelText("O'quv xonasi")).toHaveValue('Xona 101');
  });

  it('uses provided branches without fetching them', () => {
    renderModal();
    expect(branchApi.getAll).not.toHaveBeenCalled();
    expect(screen.getByRole('option', { name: 'Yangiariq (YNG)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Urganch (URG)' })).toBeInTheDocument();
  });

  it('fetches branches when none are provided', async () => {
    vi.mocked(branchApi.getAll).mockResolvedValueOnce({
      data: { success: true, data: [{ id: 9, name: 'Xiva', code: 'XIV' }] },
    } as never);
    renderModal({ branches: undefined });
    expect(branchApi.getAll).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('option', { name: 'Xiva (XIV)' })).toBeInTheDocument();
  });

  it('survives a failing branch fetch', async () => {
    vi.mocked(branchApi.getAll).mockRejectedValueOnce(new Error('network'));
    renderModal({ branches: [] });
    await waitFor(() => expect(branchApi.getAll).toHaveBeenCalled());
    expect(screen.getByRole('option', { name: 'Filialsiz / Asosiy filial' })).toBeInTheDocument();
  });

  it('shows a validation error and does not call the API when the name is blank', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '   ' } });
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent('Guruh nomi kiritilishi shart');
    expect(groupStructureApi.create).not.toHaveBeenCalled();
  });

  it('rejects an out-of-range capacity', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '8-IT-A' } });
    fireEvent.change(screen.getByLabelText(/Maksimal sig'im/), { target: { value: '-3' } });
    submitForm();
    expect(screen.getByRole('alert')).toHaveTextContent("Maksimal sig'im 1 dan 30 gacha bo'lishi kerak");
    expect(groupStructureApi.create).not.toHaveBeenCalled();
  });

  it('submits the trimmed payload with mentor and branch and closes on success', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '  9-IT-B  ' } });
    fireEvent.change(screen.getByLabelText('Sinf bosqichi'), { target: { value: '9-sinf' } });
    fireEvent.change(screen.getByLabelText(/Maksimal sig'im/), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Dars kunlari'), { target: { value: 'Sesh-Pay-Shan' } });
    fireEvent.change(screen.getByLabelText('Dars vaqti'), { target: { value: '15:00 - 16:30' } });
    fireEvent.change(screen.getByLabelText('Biriktirilgan Mentor'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('Biriktirilgan Filial'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText("O'quv xonasi"), { target: { value: 'Lab 2' } });
    submitForm();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(groupStructureApi.create).toHaveBeenCalledWith(
      {
        groupCode: '9-IT-B',
        gradeLevel: '9-sinf',
        room: 'Lab 2',
        scheduleDays: 'Sesh-Pay-Shan',
        scheduleTime: '15:00 - 16:30',
        maxCapacity: 12,
        status: 'ACTIVE',
      },
      1,
      8,
      4
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends undefined mentor when no mentors exist', async () => {
    renderModal({ mentors: [] });
    expect(screen.getByLabelText('Biriktirilgan Mentor')).toHaveValue('');
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '10-A' } });
    submitForm();
    await waitFor(() => expect(groupStructureApi.create).toHaveBeenCalled());
    expect(vi.mocked(groupStructureApi.create).mock.calls[0][2]).toBeUndefined();
    expect(vi.mocked(groupStructureApi.create).mock.calls[0][3]).toBeUndefined();
  });

  it('shows the server error message and stays open on failure', async () => {
    vi.mocked(groupStructureApi.create).mockRejectedValueOnce({
      response: { data: { message: 'Bu kod allaqachon mavjud' } },
    });
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '8-IT-A' } });
    submitForm();
    expect(await screen.findByText('Bu kod allaqachon mavjud')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Guruhni ochish' })).not.toBeDisabled();
  });

  it('falls back to a generic error message', async () => {
    vi.mocked(groupStructureApi.create).mockRejectedValueOnce(new Error('boom'));
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '8-IT-A' } });
    submitForm();
    expect(await screen.findByText('Guruh yaratishda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('disables both buttons and shows progress text while submitting', async () => {
    const d = deferred<unknown>();
    vi.mocked(groupStructureApi.create).mockReturnValueOnce(d.promise as never);
    renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '8-IT-A' } });
    submitForm();
    const submitBtn = await screen.findByRole('button', { name: 'Guruh ochilmoqda...' });
    expect(submitBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    d.resolve({ data: {} });
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });

  it('calls onClose from the cancel button and from Escape', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.activeElement || document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('resets the typed name and previous error when reopened', () => {
    const { rerender } = renderModal();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: '   ' } });
    submitForm();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Guruh nomi/), { target: { value: 'draft' } });

    const props = { onClose, onSuccess, mentors, branches };
    rerender(<CreateGroupModal isOpen={false} {...props} />);
    rerender(<CreateGroupModal isOpen {...props} />);

    expect(screen.getByLabelText(/Guruh nomi/)).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
