import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AiBroadcastModal } from '../AiBroadcastModal';
import { notificationApi } from '@/api';

vi.mock('@/api', () => ({
  notificationApi: {
    generateAiAnnouncement: vi.fn(),
    broadcast: vi.fn(),
  },
}));

const toast = vi.hoisted(() => ({
  toast: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('@/shared/ui/toast/ToastContext', () => ({ useToast: () => toast }));

const draft = {
  data: {
    success: true,
    data: { title: 'Master-klass', message: 'Ertaga soat 15:00 da master-klass', type: 'ANNOUNCEMENT', providerUsed: 'groq' },
  },
} as any;

const renderModal = (props: Partial<React.ComponentProps<typeof AiBroadcastModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const utils = render(<AiBroadcastModal isOpen onClose={onClose} onSuccess={onSuccess} {...props} />);
  return { ...utils, onClose, onSuccess };
};

const topic = () => screen.getByLabelText(/E’lon mavzusi/);
const sendBtn = () => screen.getByRole('button', { name: /Ommaviy Yuborish/ });
const generateBtn = () => screen.getByRole('button', { name: /AI Bilan Matn Yaratish|Qayta Yaratish/ });

describe('AiBroadcastModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders the form with labelled controls and send disabled until a topic is entered', () => {
    renderModal();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Groq AI Ommaviy E’lon Yaratish')).toBeInTheDocument();
    expect(topic()).toHaveValue('');
    expect(screen.getByLabelText(/Kimlarga yuborilsin/)).toHaveValue('ALL');
    expect(screen.getByLabelText(/Email xabarnoma/)).not.toBeChecked();
    expect(sendBtn()).toBeDisabled();

    fireEvent.change(topic(), { target: { value: '   ' } });
    expect(sendBtn()).toBeDisabled();
    fireEvent.change(topic(), { target: { value: 'Imtihon' } });
    expect(sendBtn()).toBeEnabled();
  });

  it('warns instead of calling the AI when the topic is empty', () => {
    renderModal();
    fireEvent.click(generateBtn());
    expect(toast.warning).toHaveBeenCalledWith('Diqqat', 'Iltimos, e’lon mavzusini yozing');
    expect(notificationApi.generateAiAnnouncement).not.toHaveBeenCalled();
  });

  it('generates a draft with the selected audience and shows an editable preview', async () => {
    vi.mocked(notificationApi.generateAiAnnouncement).mockResolvedValueOnce(draft);
    renderModal();
    fireEvent.change(topic(), { target: { value: '  Master-klass ertaga  ' } });
    fireEvent.change(screen.getByLabelText(/Kimlarga yuborilsin/), { target: { value: 'ROLE_STUDENT' } });
    fireEvent.click(generateBtn());

    expect(await screen.findByLabelText('Sarlavha')).toHaveValue('Master-klass');
    expect(notificationApi.generateAiAnnouncement).toHaveBeenCalledWith({
      topic: 'Master-klass ertaga',
      targetAudience: 'ROLE_STUDENT',
      tone: 'FORMAL',
    });
    expect(screen.getByLabelText('Xabar matni')).toHaveValue('Ertaga soat 15:00 da master-klass');
    expect(screen.getByText('groq')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Qayta Yaratish/ })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalled();
  });

  it('omits the audience for "ALL" when generating', async () => {
    vi.mocked(notificationApi.generateAiAnnouncement).mockResolvedValueOnce(draft);
    renderModal();
    fireEvent.change(topic(), { target: { value: 'X' } });
    fireEvent.click(generateBtn());
    await waitFor(() => expect(notificationApi.generateAiAnnouncement).toHaveBeenCalled());
    expect(vi.mocked(notificationApi.generateAiAnnouncement).mock.calls[0][0].targetAudience).toBeUndefined();
  });

  it('toasts an error when generation fails and keeps the form', async () => {
    vi.mocked(notificationApi.generateAiAnnouncement).mockRejectedValueOnce(new Error('429'));
    renderModal();
    fireEvent.change(topic(), { target: { value: 'Imtihon' } });
    fireEvent.click(generateBtn());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Xatolik', 'AI bilan e’lon matnini yaratishda xatolik yuz berdi')
    );
    expect(topic()).toHaveValue('Imtihon');
    expect(screen.queryByLabelText('Sarlavha')).not.toBeInTheDocument();
  });

  it('broadcasts the edited AI draft, then resets, calls onSuccess and closes', async () => {
    vi.mocked(notificationApi.generateAiAnnouncement).mockResolvedValueOnce(draft);
    vi.mocked(notificationApi.broadcast).mockResolvedValueOnce({ data: { success: true, data: { deliveredCount: 42 } } } as any);
    const { onClose, onSuccess } = renderModal();

    fireEvent.change(topic(), { target: { value: 'Master-klass' } });
    fireEvent.change(screen.getByLabelText(/Kimlarga yuborilsin/), { target: { value: 'ROLE_MENTOR' } });
    fireEvent.click(screen.getByLabelText(/Email xabarnoma/));
    fireEvent.click(generateBtn());
    const title = await screen.findByLabelText('Sarlavha');
    fireEvent.change(title, { target: { value: 'Tahrirlangan sarlavha' } });
    fireEvent.click(sendBtn());

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(notificationApi.broadcast).toHaveBeenCalledWith({
      title: 'Tahrirlangan sarlavha',
      message: 'Ertaga soat 15:00 da master-klass',
      targetRole: 'ROLE_MENTOR',
      sendEmail: true,
      actionUrl: '/dashboard',
    });
    expect(toast.success).toHaveBeenLastCalledWith('E’lon tarqatildi', '42 ta foydalanuvchiga muvaffaqiyatli yetkazildi');
    expect(onClose).toHaveBeenCalled();
    // form fully reset (audience + email included)
    expect(topic()).toHaveValue('');
    expect(screen.getByLabelText(/Kimlarga yuborilsin/)).toHaveValue('ALL');
    expect(screen.getByLabelText(/Email xabarnoma/)).not.toBeChecked();
    expect(screen.queryByLabelText('Sarlavha')).not.toBeInTheDocument();
  });

  it('broadcasts the raw topic when no draft was generated', async () => {
    vi.mocked(notificationApi.broadcast).mockResolvedValueOnce({ data: { success: true, data: {} } } as any);
    renderModal();
    fireEvent.change(topic(), { target: { value: ' Ertaga dars yo‘q ' } });
    fireEvent.click(sendBtn());
    await waitFor(() =>
      expect(notificationApi.broadcast).toHaveBeenCalledWith({
        title: 'Ertaga dars yo‘q',
        message: 'Ertaga dars yo‘q',
        targetRole: undefined,
        sendEmail: false,
        actionUrl: '/dashboard',
      })
    );
    expect(toast.success).toHaveBeenLastCalledWith('E’lon tarqatildi', '0 ta foydalanuvchiga muvaffaqiyatli yetkazildi');
  });

  it('toasts an error, keeps the draft and stays open when broadcast fails', async () => {
    vi.mocked(notificationApi.broadcast).mockRejectedValueOnce(new Error('500'));
    const { onClose, onSuccess } = renderModal();
    fireEvent.change(topic(), { target: { value: 'Imtihon' } });
    fireEvent.click(sendBtn());
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Xatolik', 'E’lonni yuborishda xatolik yuz berdi'));
    expect(onClose).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(topic()).toHaveValue('Imtihon');
    expect(sendBtn()).toBeEnabled();
  });

  it('disables actions while sending and prevents a double broadcast', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(notificationApi.broadcast).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    fireEvent.change(topic(), { target: { value: 'Imtihon' } });
    fireEvent.click(sendBtn());
    await waitFor(() => expect(sendBtn()).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.click(sendBtn());
    expect(notificationApi.broadcast).toHaveBeenCalledTimes(1);
    resolve({ data: { success: true, data: { deliveredCount: 1 } } });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('disables broadcasting while a draft is being generated', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(notificationApi.generateAiAnnouncement).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    fireEvent.change(topic(), { target: { value: 'Imtihon' } });
    fireEvent.click(generateBtn());
    await waitFor(() => expect(sendBtn()).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    resolve(draft);
    await waitFor(() => expect(sendBtn()).toBeEnabled());
  });

  it('closes via cancel and the header close button', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
