import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MentorEditProfileModal } from '../MentorEditProfileModal';
import { mentorProfileApi } from '@/api';
import type { MentorProfileDto } from '@/types';

vi.mock('@/api', () => ({
  mentorProfileApi: { updateProfile: vi.fn() },
}));

const profile: MentorProfileDto = {
  id: 40,
  mentorId: 7,
  displayName: 'Azizbek Rustamov',
  headline: 'Senior Backend Mentor',
  bio: 'Bio matni',
  yearsOfExperience: 6,
  profilePhotoUrl: 'https://img/a.png',
  phone: '+998901112233',
  email: 'aziz@axm.uz',
  isContactPublic: true,
  githubUrl: 'https://github.com/aziz',
  linkedinUrl: '',
  publicationStatus: 'PUBLISHED',
  skills: [{ id: 1, skillName: 'Java', proficiencyLevel: 'EXPERT' }],
  experiences: [{ id: 1, companyName: 'EPAM', roleTitle: 'Engineer', startDate: '2020', isCurrent: true }],
  educations: [{ id: 1, institution: 'TATU', degreeOrCertificate: 'Bakalavr', fieldOfStudy: 'IT', issueYear: 2018 }],
};

const renderModal = (props: Partial<React.ComponentProps<typeof MentorEditProfileModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const ui = (p: Partial<React.ComponentProps<typeof MentorEditProfileModal>>) => (
    <MentorEditProfileModal profile={profile} isOpen onClose={onClose} onSuccess={onSuccess} {...p} />
  );
  const utils = render(ui(props));
  return { ...utils, onClose, onSuccess, rerenderWith: (p: typeof props) => utils.rerender(ui(p)) };
};

const save = () => fireEvent.click(screen.getByRole('button', { name: 'O‘zgarishlarni saqlash' }));
const lastPayload = () => vi.mocked(mentorProfileApi.updateProfile).mock.calls.at(-1)![1];

describe('MentorEditProfileModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mentorProfileApi.updateProfile).mockResolvedValue({ data: { success: true } } as any);
  });

  it('renders nothing without a profile', () => {
    const { container } = renderModal({ profile: null });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing visible when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('prefills every field from the profile via labelled inputs', () => {
    renderModal();
    expect(screen.getByLabelText(/Display Name/)).toHaveValue('Azizbek Rustamov');
    expect(screen.getByLabelText(/Headline/)).toHaveValue('Senior Backend Mentor');
    expect(screen.getByLabelText(/\(Bio\)/)).toHaveValue('Bio matni');
    expect(screen.getByLabelText(/Photo URL/)).toHaveValue('https://img/a.png');
    expect(screen.getByLabelText('Telefon raqami')).toHaveValue('+998901112233');
    expect(screen.getByLabelText('Elektron pochta')).toHaveValue('aziz@axm.uz');
    expect(screen.getByLabelText(/ommaviy ko'rsatish/)).toBeChecked();
    expect(screen.getByLabelText('GitHub URL')).toHaveValue('https://github.com/aziz');
    expect(screen.getByLabelText('LinkedIn URL')).toHaveValue('');
    expect(screen.getByText("Texnik Ko'nikmalar (1)")).toBeInTheDocument();
    expect(screen.getByText('Ish Tajribasi (1)')).toBeInTheDocument();
    expect(screen.getByText("Ta'lim & Sertifikatlar (1)")).toBeInTheDocument();
  });

  it('handles a profile with null/empty optional fields', () => {
    renderModal({
      profile: {
        ...profile,
        headline: undefined,
        bio: undefined,
        phone: undefined,
        email: undefined,
        isContactPublic: false,
        skills: undefined as any,
        experiences: undefined,
        educations: undefined,
      },
    });
    expect(screen.getByLabelText(/Headline/)).toHaveValue('');
    expect(screen.getByLabelText(/ommaviy ko'rsatish/)).not.toBeChecked();
    expect(screen.getByText(/faqat ma'murlar ko'ra oladi/)).toBeInTheDocument();
    expect(screen.getByText("Texnik Ko'nikmalar (0)")).toBeInTheDocument();
  });

  it('requires a display name', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/Display Name/), { target: { value: '   ' } });
    fireEvent.submit(screen.getByLabelText(/Display Name/).closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent('F.I.SH. / Display Name kiritilishi shart');
    expect(mentorProfileApi.updateProfile).not.toHaveBeenCalled();
  });

  it('submits a trimmed payload to the mentor id and closes on success', async () => {
    const { onClose, onSuccess } = renderModal();
    fireEvent.change(screen.getByLabelText(/Display Name/), { target: { value: '  Aziz R.  ' } });
    fireEvent.change(screen.getByLabelText(/Headline/), { target: { value: '   ' } });
    fireEvent.click(screen.getByLabelText(/ommaviy ko'rsatish/));
    save();

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    expect(mentorProfileApi.updateProfile).toHaveBeenCalledWith(7, {
      displayName: 'Aziz R.',
      headline: undefined,
      bio: 'Bio matni',
      phone: '+998901112233',
      email: 'aziz@axm.uz',
      profilePhotoUrl: 'https://img/a.png',
      isContactPublic: false,
      linkedinUrl: undefined,
      githubUrl: 'https://github.com/aziz',
      portfolioUrl: undefined,
      skills: profile.skills,
      experiences: profile.experiences,
      educations: profile.educations,
    });
  });

  it('falls back to the profile id when mentorId is missing', async () => {
    renderModal({ profile: { ...profile, mentorId: undefined } });
    save();
    await waitFor(() => expect(mentorProfileApi.updateProfile).toHaveBeenCalled());
    expect(vi.mocked(mentorProfileApi.updateProfile).mock.calls[0][0]).toBe(40);
  });

  it('adds and removes skills; ignores blank names', async () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: "Ko'nikma qo'shish" }));
    expect(screen.getByText("Texnik Ko'nikmalar (1)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Yangi ko'nikma"), { target: { value: ' Docker ' } });
    fireEvent.change(screen.getByLabelText("Ko'nikma darajasi"), { target: { value: 'BEGINNER' } });
    fireEvent.click(screen.getByRole('button', { name: "Ko'nikma qo'shish" }));
    expect(screen.getByText('Docker')).toBeInTheDocument();
    expect(screen.getByLabelText("Yangi ko'nikma")).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: "Java ko'nikmasini o'chirish" }));
    expect(screen.queryByText('Java')).not.toBeInTheDocument();

    save();
    await waitFor(() => expect(mentorProfileApi.updateProfile).toHaveBeenCalled());
    expect(lastPayload().skills).toEqual([{ skillName: 'Docker', proficiencyLevel: 'BEGINNER' }]);
  });

  it('pressing Enter in the new-skill input adds the skill instead of submitting the form', () => {
    renderModal();
    const input = screen.getByLabelText("Yangi ko'nikma");
    fireEvent.change(input, { target: { value: 'Kotlin' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Kotlin')).toBeInTheDocument();
    expect(mentorProfileApi.updateProfile).not.toHaveBeenCalled();
  });

  it('adds a current experience without end date and removes experiences', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Kompaniya / Tashkilot'), { target: { value: 'Uzum' } });
    fireEvent.change(screen.getByLabelText('Lavozim'), { target: { value: 'Lead' } });
    fireEvent.change(screen.getByLabelText('Boshlangan yil'), { target: { value: '2024' } });
    fireEvent.click(screen.getByLabelText('Hozirda ishlaydi'));
    expect(screen.getByLabelText('Tugagan yil')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Tajriba qo'shish/ }));
    expect(screen.getByText('Ish Tajribasi (2)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: "EPAM tajribasini o'chirish" }));
    save();
    await waitFor(() => expect(mentorProfileApi.updateProfile).toHaveBeenCalled());
    expect(lastPayload().experiences).toEqual([
      { companyName: 'Uzum', roleTitle: 'Lead', startDate: '2024', endDate: undefined, isCurrent: true },
    ]);
  });

  it('requires company and position before adding an experience', () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Kompaniya / Tashkilot'), { target: { value: 'Uzum' } });
    fireEvent.click(screen.getByRole('button', { name: /Tajriba qo'shish/ }));
    expect(screen.getByText('Ish Tajribasi (1)')).toBeInTheDocument();
  });

  it('adds education, dropping an empty year instead of sending 0', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText("Ta'lim muassasasi"), { target: { value: 'INHA' } });
    fireEvent.change(screen.getByLabelText('Bitirgan yil'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Ta'lim qo'shish/ }));
    fireEvent.click(screen.getByRole('button', { name: "TATU ta'lim yozuvini o'chirish" }));
    save();
    await waitFor(() => expect(mentorProfileApi.updateProfile).toHaveBeenCalled());
    expect(lastPayload().educations).toEqual([
      { institution: 'INHA', degreeOrCertificate: 'Bakalavr', fieldOfStudy: "Dasturiy ta'minot", issueYear: undefined },
    ]);
  });

  it('shows the API error and stays open on failure', async () => {
    vi.mocked(mentorProfileApi.updateProfile).mockRejectedValueOnce({
      response: { data: { message: "Ko'rsatiladigan ism bo'sh bo'lishi mumkin emas" } },
    });
    const { onClose, onSuccess } = renderModal();
    save();
    expect(await screen.findByText("Ko'rsatiladigan ism bo'sh bo'lishi mumkin emas")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('uses a generic error message when the API gives none', async () => {
    vi.mocked(mentorProfileApi.updateProfile).mockRejectedValueOnce(new Error('x'));
    renderModal();
    save();
    expect(await screen.findByText('Profilni yangilashda xatolik yuz berdi')).toBeInTheDocument();
  });

  it('disables buttons and blocks double submit while saving', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(mentorProfileApi.updateProfile).mockReturnValueOnce(new Promise((r) => (resolve = r)) as any);
    renderModal();
    save();
    const saving = await screen.findByRole('button', { name: 'Saqlanmoqda...' });
    expect(saving).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    fireEvent.submit(saving.closest('form')!);
    expect(mentorProfileApi.updateProfile).toHaveBeenCalledTimes(1);
    resolve({ data: { success: true } });
    await waitFor(() => expect(screen.queryByText('Saqlanmoqda...')).not.toBeInTheDocument());
  });

  it('clears the previous error and unsaved edits when reopened', () => {
    const { rerenderWith } = renderModal();
    fireEvent.change(screen.getByLabelText(/Display Name/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText("Yangi ko'nikma"), { target: { value: 'half typed' } });
    fireEvent.submit(screen.getByLabelText(/Display Name/).closest('form')!);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerenderWith({ isOpen: false });
    rerenderWith({ isOpen: true });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Display Name/)).toHaveValue('Azizbek Rustamov');
    expect(screen.getByLabelText("Yangi ko'nikma")).toHaveValue('');
  });

  it('cancel calls onClose without saving', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalled();
    expect(mentorProfileApi.updateProfile).not.toHaveBeenCalled();
  });
});
