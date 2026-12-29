import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BranchModal } from '../BranchModal';
import { branchApi } from '@/api';
import type { BranchDto } from '@/types';

vi.mock('@/api', () => ({
  branchApi: {
    create: vi.fn(),
    update: vi.fn(),
  },
}));

const branch: BranchDto = {
  id: 1,
  name: 'IT Park Yangiariq filiali',
  code: 'ITP-YANGIARIQ',
  description: 'Asosiy markaz',
  region: 'Toshkent shahri',
  district: 'Yangiariq tumani',
  address: 'Mustaqillik 24',
  phone: '+998 62 227 12 34',
  email: 'yangiariq@axm.uz',
  status: 'INACTIVE',
  studentCount: 29,
  groupCount: 2,
  mentorCount: 2,
  roomCount: 4,
  createdAt: '2026-09-01T08:00:00',
  updatedAt: '2026-11-13T10:00:00',
} as BranchDto;

let queryClient: QueryClient;

const renderModal = (props: Partial<React.ComponentProps<typeof BranchModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <BranchModal isOpen onClose={onClose} onSuccess={onSuccess} {...props} />
    </QueryClientProvider>
  );
  return { ...utils, onClose, onSuccess };
};

const submit = () => fireEvent.click(screen.getByRole('button', { name: /Filialni yaratish|^Saqlash$/ }));

describe('BranchModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByText('Yangi filial yaratish')).not.toBeInTheDocument();
  });

  it('renders an empty create form with defaults', () => {
    renderModal();
    expect(screen.getByText('Yangi filial yaratish')).toBeInTheDocument();
    expect(screen.getByLabelText(/Filial nomi/)).toHaveValue('');
    expect(screen.getByLabelText(/Filial kodi/)).toHaveValue('');
    expect(screen.getByLabelText(/Hudud \/ Viloyat/)).toHaveValue('Xorazm viloyati');
    expect(screen.getByLabelText(/Holati/)).toHaveValue('ACTIVE');
    expect(screen.getByRole('button', { name: 'Filialni yaratish' })).toBeEnabled();
  });

  it('prefills the form in edit mode', () => {
    renderModal({ branch });
    expect(screen.getByText('Filialni tahrirlash')).toBeInTheDocument();
    expect(screen.getByLabelText(/Filial nomi/)).toHaveValue(branch.name);
    expect(screen.getByLabelText(/Filial kodi/)).toHaveValue(branch.code);
    expect(screen.getByLabelText(/Hudud \/ Viloyat/)).toHaveValue('Toshkent shahri');
    expect(screen.getByLabelText(/Tuman \/ Shahar/)).toHaveValue('Yangiariq tumani');
    expect(screen.getByLabelText(/To‘liq manzil/)).toHaveValue('Mustaqillik 24');
    expect(screen.getByLabelText(/Telefon raqami/)).toHaveValue('+998 62 227 12 34');
    expect(screen.getByLabelText(/Elektron pochta/)).toHaveValue('yangiariq@axm.uz');
    expect(screen.getByLabelText(/Filial tavsifi/)).toHaveValue('Asosiy markaz');
    expect(screen.getByLabelText(/Holati/)).toHaveValue('INACTIVE');
  });

  it('falls back to defaults for null/empty branch fields', () => {
    renderModal({
      branch: { ...branch, region: '', district: undefined, email: undefined, status: '' } as any,
    });
    expect(screen.getByLabelText(/Hudud \/ Viloyat/)).toHaveValue('Xorazm viloyati');
    expect(screen.getByLabelText(/Tuman \/ Shahar/)).toHaveValue('');
    expect(screen.getByLabelText(/Elektron pochta/)).toHaveValue('');
    expect(screen.getByLabelText(/Holati/)).toHaveValue('ACTIVE');
  });

  it('upper-cases the branch code while typing', () => {
    renderModal();
    const code = screen.getByLabelText(/Filial kodi/);
    fireEvent.change(code, { target: { value: 'itp-ya' } });
    expect(code).toHaveValue('ITP-YA');
  });

  describe('validation', () => {
    it('requires a name', () => {
      renderModal();
      fireEvent.submit(screen.getByLabelText(/Filial nomi/).closest('form')!);
      expect(screen.getByRole('alert')).toHaveTextContent('Filial nomi kiritilishi shart');
      expect(branchApi.create).not.toHaveBeenCalled();
    });

    it('requires a code', () => {
      renderModal();
      fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'Yangi' } });
      fireEvent.submit(screen.getByLabelText(/Filial nomi/).closest('form')!);
      expect(screen.getByRole('alert')).toHaveTextContent('Filial kodi kiritilishi shart');
    });

    it('rejects codes with invalid characters', () => {
      renderModal();
      fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'Yangi' } });
      fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: 'AB CD' } });
      fireEvent.submit(screen.getByLabelText(/Filial nomi/).closest('form')!);
      expect(screen.getByRole('alert')).toHaveTextContent(/faqat lotin harflari/);
      expect(branchApi.create).not.toHaveBeenCalled();
    });

    it('rejects malformed e-mails', () => {
      renderModal();
      fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'Yangi' } });
      fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: 'NEW' } });
      fireEvent.change(screen.getByLabelText(/Elektron pochta/), { target: { value: 'bad@' } });
      fireEvent.submit(screen.getByLabelText(/Filial nomi/).closest('form')!);
      expect(screen.getByRole('alert')).toHaveTextContent('Elektron pochta formati noto‘g‘ri');
      expect(branchApi.create).not.toHaveBeenCalled();
    });
  });

  it('creates a branch with a trimmed payload, then calls onSuccess and onClose', async () => {
    vi.mocked(branchApi.create).mockResolvedValueOnce({ data: { success: true, data: { id: 5 } } } as any);
    const { onClose, onSuccess } = renderModal();

    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: '  Urganch Hub  ' } });
    fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: ' urg-hub ' } });
    fireEvent.change(screen.getByLabelText(/Hudud \/ Viloyat/), { target: { value: 'Buxoro viloyati' } });
    fireEvent.change(screen.getByLabelText(/Tuman \/ Shahar/), { target: { value: ' Buxoro ' } });
    fireEvent.change(screen.getByLabelText(/Elektron pochta/), { target: { value: 'hub@axm.uz' } });
    submit();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(branchApi.create).toHaveBeenCalledWith({
      name: 'Urganch Hub',
      code: 'URG-HUB',
      region: 'Buxoro viloyati',
      district: 'Buxoro',
      address: '',
      phone: '',
      email: 'hub@axm.uz',
      description: '',
      status: 'ACTIVE',
    });
    expect(branchApi.update).not.toHaveBeenCalled();
  });

  it('updates an existing branch via update(id, data)', async () => {
    vi.mocked(branchApi.update).mockResolvedValueOnce({ data: { success: true, data: branch } } as any);
    const { onClose, onSuccess } = renderModal({ branch });

    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'Yangi nom' } });
    fireEvent.change(screen.getByLabelText(/Holati/), { target: { value: 'ARCHIVED' } });
    submit();

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    expect(branchApi.update).toHaveBeenCalledWith(1, expect.objectContaining({
      name: 'Yangi nom',
      code: 'ITP-YANGIARIQ',
      status: 'ARCHIVED',
    }));
    expect(branchApi.create).not.toHaveBeenCalled();
  });

  it('shows the backend error message and stays open when the API fails', async () => {
    vi.mocked(branchApi.create).mockRejectedValueOnce(
      Object.assign(new Error('Request failed with status code 409'), {
        response: { data: { message: 'Bu kod allaqachon mavjud' } },
      })
    );
    const { onClose, onSuccess } = renderModal();
    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'Dup' } });
    fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: 'DUP' } });
    submit();

    expect(await screen.findByText('Bu kod allaqachon mavjud')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Filial nomi/)).toHaveValue('Dup');
  });

  it('falls back to the Error message when the API gives none', async () => {
    vi.mocked(branchApi.create).mockRejectedValueOnce(new Error('Network Error'));
    renderModal();
    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: 'X' } });
    submit();
    expect(await screen.findByText('Network Error')).toBeInTheDocument();
  });

  it('disables actions and prevents double submit while saving', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(branchApi.create).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/Filial kodi/), { target: { value: 'X' } });
    submit();

    const saving = await screen.findByRole('button', { name: 'Saqlanmoqda...' });
    expect(saving).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(saving.closest('form')!);
    expect(branchApi.create).toHaveBeenCalledTimes(1);

    resolve({ data: { success: true, data: { id: 1 } } });
    await waitFor(() => expect(screen.queryByText('Saqlanmoqda...')).not.toBeInTheDocument());
  });

  it('clears a previous error and values when reopened for a new branch', () => {
    const { rerender, onClose, onSuccess } = renderModal({ branch });
    fireEvent.change(screen.getByLabelText(/Filial nomi/), { target: { value: '' } });
    fireEvent.submit(screen.getByLabelText(/Filial nomi/).closest('form')!);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <BranchModal isOpen onClose={onClose} onSuccess={onSuccess} branch={null} />
      </QueryClientProvider>
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Filial nomi/)).toHaveValue('');
    expect(screen.getByText('Yangi filial yaratish')).toBeInTheDocument();
  });

  it('cancel button calls onClose without hitting the API', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalled();
    expect(branchApi.create).not.toHaveBeenCalled();
  });
});
