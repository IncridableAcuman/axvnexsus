import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MentorReviewModal } from '../MentorReviewModal';
import { mentorProfileApi } from '@/api';
import type { MentorProfileDto } from '@/types';

vi.mock('@/api', () => ({
  mentorProfileApi: { reviewProfile: vi.fn() },
}));

const profile: MentorProfileDto = {
  id: 21,
  mentorId: 5,
  displayName: 'Azizbek Rustamov',
  headline: 'Senior Backend Mentor',
  yearsOfExperience: 6,
  skills: [],
  isContactPublic: false,
  publicationStatus: 'PENDING_REVIEW',
};

const renderModal = (props: Partial<React.ComponentProps<typeof MentorReviewModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const ui = (p: Partial<React.ComponentProps<typeof MentorReviewModal>>) => (
    <MentorReviewModal profile={profile} isOpen onClose={onClose} onSuccess={onSuccess} {...p} />
  );
  const utils = render(ui(props));
  return { ...utils, onClose, onSuccess, rerenderWith: (p: typeof props) => utils.rerender(ui(p)) };
};

const rejectBtn = () => screen.getByRole('button', { name: /Rad etish \(Reject\)/ });
const publishBtn = () => screen.getByRole('button', { name: /Tasdiqlash \(Publish\)/ });

describe('MentorReviewModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders nothing without a profile', () => {
    const { container } = renderModal({ profile: null });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing visible when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the mentor summary with status and headline, PUBLISHED selected by default', () => {
    renderModal();
    expect(screen.getByText('Azizbek Rustamov')).toBeInTheDocument();
    expect(screen.getByText('Senior Backend Mentor')).toBeInTheDocument();
    expect(screen.getByText('PENDING_REVIEW')).toBeInTheDocument();
    expect(publishBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(rejectBtn()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByLabelText(/Rad etish sababi/)).not.toBeInTheDocument();
  });

  it('omits the headline when missing', () => {
    renderModal({ profile: { ...profile, headline: undefined } });
    expect(screen.queryByText('Senior Backend Mentor')).not.toBeInTheDocument();
  });

  it('publishes the profile without a rejection reason', async () => {
    vi.mocked(mentorProfileApi.reviewProfile).mockResolvedValueOnce({ data: { success: true } } as any);
    const { onClose, onSuccess } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mentorProfileApi.reviewProfile).toHaveBeenCalledWith(21, 'PUBLISHED', undefined);
    expect(onClose).toHaveBeenCalled();
  });

  it('requires a reason when rejecting', () => {
    renderModal();
    fireEvent.click(rejectBtn());
    expect(rejectBtn()).toHaveAttribute('aria-pressed', 'true');
    const reason = screen.getByLabelText(/Rad etish sababi/);
    fireEvent.change(reason, { target: { value: '   ' } });
    fireEvent.submit(reason.closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent('Rad etish sababi ko‘rsatilishi shart');
    expect(mentorProfileApi.reviewProfile).not.toHaveBeenCalled();
  });

  it('rejects with a trimmed reason', async () => {
    vi.mocked(mentorProfileApi.reviewProfile).mockResolvedValueOnce({ data: { success: true } } as any);
    const { onSuccess } = renderModal();
    fireEvent.click(rejectBtn());
    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), {
      target: { value: '  Sertifikat yetishmaydi  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etish' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mentorProfileApi.reviewProfile).toHaveBeenCalledWith(21, 'REJECTED', 'Sertifikat yetishmaydi');
  });

  it('shows the API error and stays open on failure', async () => {
    vi.mocked(mentorProfileApi.reviewProfile).mockRejectedValueOnce({
      response: { data: { message: 'Profil allaqachon ko‘rib chiqilgan' } },
    });
    const { onClose, onSuccess } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    expect(await screen.findByText('Profil allaqachon ko‘rib chiqilgan')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('uses a generic message when the error has no payload', async () => {
    vi.mocked(mentorProfileApi.reviewProfile).mockRejectedValueOnce(new Error('Network'));
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    expect(await screen.findByText('Moderatsiya xatoligi yuz berdi')).toBeInTheDocument();
  });

  it('shows a loading label, disables buttons and blocks double submit', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(mentorProfileApi.reviewProfile).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    const saving = await screen.findByRole('button', { name: 'Saqlanmoqda...' });
    expect(saving).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(saving.closest('form')!);
    expect(mentorProfileApi.reviewProfile).toHaveBeenCalledTimes(1);
    resolve({ data: { success: true } });
    await waitFor(() => expect(screen.queryByText('Saqlanmoqda...')).not.toBeInTheDocument());
  });

  it('resets decision, reason and error when another profile is opened', () => {
    const { rerenderWith } = renderModal();
    fireEvent.click(rejectBtn());
    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), { target: { value: 'Eski sabab' } });
    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), { target: { value: '' } });
    fireEvent.submit(screen.getByLabelText(/Rad etish sababi/).closest('form')!);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerenderWith({ profile: { ...profile, id: 22, displayName: 'Boshqa Mentor' } });
    expect(screen.getByText('Boshqa Mentor')).toBeInTheDocument();
    expect(publishBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText(/Rad etish sababi/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('cancel calls onClose', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalled();
  });
});
