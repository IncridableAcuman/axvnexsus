import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MentorProfileModal, toSafeExternalUrl } from '../MentorProfileModal';
import type { MentorProfileDto, PublicMentorProfileDto } from '@/types';

const fullProfile: MentorProfileDto = {
  id: 1,
  mentorId: 3,
  displayName: 'azizbek Rustamov',
  headline: 'Senior Backend & AI Mentor',
  bio: 'Java va Spring bo‘yicha 6 yillik tajriba',
  yearsOfExperience: 6,
  githubUrl: 'https://github.com/aziz',
  linkedinUrl: 'linkedin.com/in/aziz',
  portfolioUrl: 'javascript:alert(1)',
  phone: '+998901112233',
  email: 'aziz@axm.uz',
  isContactPublic: true,
  publicationStatus: 'REJECTED',
  rejectionReason: 'Sertifikat yetishmaydi',
  skills: [
    { id: 1, skillName: 'Spring Boot', proficiencyLevel: 'EXPERT' },
    { skillName: 'Docker', proficiencyLevel: '' },
  ],
  experiences: [
    { id: 1, companyName: 'EPAM', roleTitle: 'Senior Engineer', startDate: '2020', isCurrent: true, description: 'Mikroservislar' },
    { companyName: 'Uzcard', roleTitle: 'Developer', startDate: '2018', endDate: '2020', isCurrent: false },
  ],
  educations: [
    { id: 1, institution: 'TATU', degreeOrCertificate: 'Bakalavr', fieldOfStudy: 'Dasturiy ta’minot', issueYear: 2018 },
    { institution: 'Coursera', degreeOrCertificate: 'Sertifikat' },
  ],
};

const publicProfile: PublicMentorProfileDto = {
  id: 2,
  displayName: 'Mentor Public',
  yearsOfExperience: 2,
  skills: [],
};

describe('toSafeExternalUrl', () => {
  it.each([
    ['https://github.com/a', 'https://github.com/a'],
    ['http://site.uz', 'http://site.uz/'],
    ['linkedin.com/in/a', 'https://linkedin.com/in/a'],
    ['  example.com  ', 'https://example.com/'],
  ])('normalises %s', (input, expected) => {
    expect(toSafeExternalUrl(input)).toBe(expected);
  });

  it.each([['javascript:alert(1)'], ['data:text/html,x'], [''], ['   '], [undefined], [null]])(
    'rejects %s',
    (input) => {
      expect(toSafeExternalUrl(input as any)).toBeUndefined();
    }
  );
});

describe('MentorProfileModal', () => {
  it('renders nothing without a profile', () => {
    const { container } = render(<MentorProfileModal profile={null} isOpen onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing visible when closed', () => {
    render(<MentorProfileModal profile={fullProfile} isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the full private profile', () => {
    render(<MentorProfileModal profile={fullProfile} isOpen onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Mentor Profili' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'azizbek Rustamov' })).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument(); // avatar initial, upper-cased
    expect(screen.getByText('Senior Backend & AI Mentor')).toBeInTheDocument();
    expect(screen.getByText('Rad etilgan')).toBeInTheDocument();
    expect(screen.getByText('Sertifikat yetishmaydi')).toBeInTheDocument();
    expect(screen.getByText('Java va Spring bo‘yicha 6 yillik tajriba')).toBeInTheDocument();
    expect(screen.getByText('Spring Boot')).toBeInTheDocument();
    expect(screen.getByText('EXPERT')).toBeInTheDocument();
    expect(screen.getByText('Docker')).toBeInTheDocument();
    expect(screen.getByText('Senior Engineer')).toBeInTheDocument();
    expect(screen.getByText('2020 — Hozirgi vaqtgacha')).toBeInTheDocument();
    expect(screen.getByText('2018 — 2020')).toBeInTheDocument();
    expect(screen.getByText('Mikroservislar')).toBeInTheDocument();
    expect(screen.getByText('TATU')).toBeInTheDocument();
    expect(screen.getByText('2018')).toBeInTheDocument();
    expect(screen.getByText('Coursera')).toBeInTheDocument();
    expect(screen.getByText("Aloqa ma'lumotlari ochiq (Public)")).toBeInTheDocument();
    expect(screen.getByText('Tel: +998901112233 | Email: aziz@axm.uz')).toBeInTheDocument();
  });

  it('renders only safe, absolute external links', () => {
    render(<MentorProfileModal profile={fullProfile} isOpen onClose={vi.fn()} />);
    expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', 'https://github.com/aziz');
    const linkedin = screen.getByRole('link', { name: /LinkedIn/ });
    expect(linkedin).toHaveAttribute('href', 'https://linkedin.com/in/aziz');
    expect(linkedin).toHaveAttribute('rel', 'noopener noreferrer');
    expect(linkedin).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: /Portfolio/ })).not.toBeInTheDocument();
  });

  it('does not render a dangling separator when only e-mail is available', () => {
    render(
      <MentorProfileModal profile={{ ...fullProfile, phone: undefined }} isOpen onClose={vi.fn()} />
    );
    expect(screen.getByText('Email: aziz@axm.uz')).toBeInTheDocument();
  });

  it('shows empty states and privacy notice for a minimal public profile', () => {
    render(<MentorProfileModal profile={publicProfile} isOpen onClose={vi.fn()} />);
    expect(screen.getByText('Tasdiqlangan & Ommaviy')).toBeInTheDocument();
    expect(screen.getByText('IT Murabbiy & Mentor')).toBeInTheDocument();
    expect(screen.getByText("Ko'nikmalar hali kiritilmagan")).toBeInTheDocument();
    expect(screen.getByText("Ish tajribasi ma'lumotlari kiritilmagan")).toBeInTheDocument();
    expect(screen.getByText("Ta'lim ma'lumotlari kiritilmagan")).toBeInTheDocument();
    expect(screen.getByText("Aloqa ma'lumotlari himoyalangan (Xususiy)")).toBeInTheDocument();
    expect(screen.getByText(/raqam va email yashirilgan/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('prefers public contact fields on public profiles', () => {
    render(
      <MentorProfileModal
        profile={{ ...publicProfile, publicPhone: '+998 71 000 00 00' }}
        isOpen
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText("Aloqa ma'lumotlari ochiq (Public)")).toBeInTheDocument();
    expect(screen.getByText('Tel: +998 71 000 00 00')).toBeInTheDocument();
  });

  it.each([
    ['PENDING_REVIEW', 'Moderatsiyada'],
    ['DRAFT', 'Qoralama'],
    ['ARCHIVED', 'ARCHIVED'],
  ])('renders the %s status badge', (status, label) => {
    render(
      <MentorProfileModal
        profile={{ ...fullProfile, publicationStatus: status, rejectionReason: undefined }}
        isOpen
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('closes via the footer button', () => {
    const onClose = vi.fn();
    render(<MentorProfileModal profile={fullProfile} isOpen onClose={onClose} />);
    const buttons = screen.getAllByRole('button', { name: 'Yopish' });
    buttons.forEach((b) => fireEvent.click(b));
    expect(onClose).toHaveBeenCalledTimes(buttons.length);
  });
});
