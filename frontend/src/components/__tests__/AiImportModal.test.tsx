import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AiImportModal } from '../AiImportModal';
import { aiApi } from '@/api';
import type { AiParsedResultDto } from '@/types';

vi.mock('@/api', () => ({
  aiApi: {
    parseTimetable: vi.fn(),
    confirmImport: vi.fn(),
  },
}));

const mockedAi = vi.mocked(aiApi);

const parsed: AiParsedResultDto = {
  success: true,
  message: '2 ta guruh topildi',
  provider: 'groq',
  targetMentor: 'Abdusharipov Izzatbek',
  branchLocation: 'IT Park Yangiariq',
  schedules: [
    {
      gradeLevel: '8-sinf',
      groupCode: 'YA-1',
      subject: 'Python',
      days: 'Du, Chor',
      startTime: '14:00',
      endTime: '15:20',
      mentorRole: 'IT mentor',
    } as AiParsedResultDto['schedules'][number],
  ],
  students: [
    { orderNumber: 1, fullName: 'Aliyev Vali', groupCode: 'YA-1', gradeLevel: '8-sinf', district: 'x', status: 'Faol' },
    { orderNumber: 2, fullName: 'Karimova Zuhra', groupCode: 'YA-1', gradeLevel: '8-sinf', district: 'x', status: 'Faol' },
  ] as AiParsedResultDto['students'],
};

const file = new File(['a,b'], 'jadval.csv', { type: 'text/csv' });

const renderModal = (props: Partial<React.ComponentProps<typeof AiImportModal>> = {}) => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const utils = render(
    <AiImportModal isOpen mentors={[]} onClose={onClose} onSuccess={onSuccess} {...props} />
  );
  return { ...utils, onClose, onSuccess };
};

const selectFile = (f: File = file) => {
  fireEvent.change(screen.getByTestId('ai-import-file-input'), { target: { files: [f] } });
};

const analyze = async () => {
  selectFile();
  fireEvent.click(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ }));
  await screen.findByText(/Tahlil natijasi/);
};

describe('AiImportModal', () => {
  let alertSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    mockedAi.parseTimetable.mockResolvedValue({ data: parsed } as never);
    mockedAi.confirmImport.mockResolvedValue({ data: { success: true, message: 'Saqlandi: 1 jadval, 2 o‘quvchi' } } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    alertSpy.mockRestore();
  });

  it('renders nothing when closed', () => {
    const { container } = renderModal({ isOpen: false });
    expect(container).toBeEmptyDOMElement();
  });

  it('is an accessible, labelled dialog with labelled inputs', () => {
    renderModal();
    const dialog = screen.getByRole('dialog', { name: /AI Dars Taqsimoti/ });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText(/Kerakli Mentor F.I.Sh/)).toHaveValue('Abdusharipov Izzatbek');
    expect(screen.getByLabelText(/Groq API Key/)).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Jadval faylini tanlash' })).toHaveAttribute('tabindex', '0');
  });

  it('closes via the X button and backdrop click, but not when clicking inside', () => {
    const { onClose, container } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Modalni yopish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('disables analyze until a file is chosen and shows file info', () => {
    renderModal();
    const analyzeBtn = screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ });
    expect(analyzeBtn).toBeDisabled();
    selectFile();
    expect(analyzeBtn).toBeEnabled();
    expect(screen.getByText('jadval.csv')).toBeInTheDocument();
  });

  it('accepts dropped files', () => {
    renderModal();
    fireEvent.drop(screen.getByRole('button', { name: 'Jadval faylini tanlash' }), {
      dataTransfer: { files: [file] },
    });
    expect(screen.getByText('jadval.csv')).toBeInTheDocument();
  });

  it('validates that a mentor name is provided', async () => {
    renderModal();
    selectFile();
    fireEvent.change(screen.getByLabelText(/Kerakli Mentor F.I.Sh/), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ }));
    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('mentor'));
    expect(mockedAi.parseTimetable).not.toHaveBeenCalled();
  });

  it('quick-pick pills set the mentor', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Raximova Dilnoza/ }));
    expect(screen.getByLabelText(/Kerakli Mentor F.I.Sh/)).toHaveValue('Raximova Dilnoza');
  });

  it('switches provider, shows the matching key field and sends the key', async () => {
    renderModal();
    const gemini = screen.getByRole('button', { name: /Gemini 2.5 Flash/ });
    fireEvent.click(gemini);
    expect(gemini).toHaveAttribute('aria-pressed', 'true');
    const keyInput = screen.getByLabelText(/Gemini API Key/);
    fireEvent.change(keyInput, { target: { value: 'AIza-test' } });

    await analyze();
    expect(mockedAi.parseTimetable).toHaveBeenCalledWith(file, 'Abdusharipov Izzatbek', 'gemini', 'AIza-test');

    fireEvent.click(screen.getByRole('button', { name: /Aqlli Parser/ }));
    expect(screen.queryByLabelText(/API Key/)).not.toBeInTheDocument();
  });

  it('shows a loading label while analyzing', async () => {
    let resolve!: (v: unknown) => void;
    mockedAi.parseTimetable.mockReturnValue(new Promise((r) => (resolve = r)) as never);
    renderModal();
    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ }));
    expect(await screen.findByRole('button', { name: /AI Tahlil qilmoqda/ })).toBeDisabled();
    await act(async () => resolve({ data: parsed }));
    expect(await screen.findByText(/Tahlil natijasi/)).toBeInTheDocument();
  });

  it('renders the parsed preview: schedules, KPIs and students', async () => {
    renderModal();
    await analyze();
    expect(screen.getByText('1 ta guruh')).toBeInTheDocument();
    expect(screen.getByText('2 nafar')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.getByText('Aliyev Vali')).toBeInTheDocument();
    expect(screen.getByText('GROQ DVIGATELI')).toBeInTheDocument();
  });

  it('removes and adds student rows', async () => {
    renderModal();
    await analyze();
    fireEvent.click(screen.getByRole('button', { name: 'Aliyev Vali — ro‘yxatdan o‘chirish' }));
    expect(screen.queryByText('Aliyev Vali')).not.toBeInTheDocument();
    expect(screen.getByText('1 nafar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /O‘quvchi qo‘shish/ }));
    expect(screen.getByText('2 nafar')).toBeInTheDocument();
    expect(screen.getByText("Yangi O'quvchi F.I.Sh")).toBeInTheDocument();
  });

  it('surfaces the server error message when analysis fails', async () => {
    mockedAi.parseTimetable.mockRejectedValue({ response: { data: { message: 'Fayl formati noto‘g‘ri' } } });
    renderModal();
    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ }));
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith('AI tahlilida xatolik yuz berdi: Fayl formati noto‘g‘ri')
    );
    expect(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ })).toBeEnabled();
  });

  it('shows an inline alert when the AI responds with success: false', async () => {
    mockedAi.parseTimetable.mockResolvedValue({
      data: { ...parsed, success: false, message: 'Mentor topilmadi', schedules: [], students: [] },
    } as never);
    renderModal();
    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /Tahlil qilish va Ajratish/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mentor topilmadi');
  });

  it('does not crash on a partial response without arrays', async () => {
    mockedAi.parseTimetable.mockResolvedValue({
      data: { success: true, message: 'ok', targetMentor: 'X' },
    } as never);
    renderModal();
    await analyze();
    expect(screen.getByText('0 ta guruh')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tasdiqlash va Tizimga Saqlash/ })).toBeDisabled();
  });

  it('confirms the import, shows success, prevents double submit and closes after 2s with reset state', async () => {
    const user = userEvent.setup();
    const { onSuccess, onClose, rerender } = renderModal();
    await analyze();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    const confirmBtn = screen.getByRole('button', { name: /Tasdiqlash va Tizimga Saqlash/ });
    await user.click(confirmBtn);
    fireEvent.click(confirmBtn);

    expect(await screen.findByText('Saqlandi: 1 jadval, 2 o‘quvchi')).toBeInTheDocument();
    expect(mockedAi.confirmImport).toHaveBeenCalledTimes(1);
    expect(mockedAi.confirmImport).toHaveBeenCalledWith({
      mentorName: 'Abdusharipov Izzatbek',
      mentorRole: 'IT mentor',
      branchLocation: 'IT Park Yangiariq',
      schedules: parsed.schedules,
      students: parsed.students,
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // simulate parent closing and reopening: previous result must be gone
    rerender(<AiImportModal isOpen={false} mentors={[]} onClose={onClose} onSuccess={onSuccess} />);
    rerender(<AiImportModal isOpen mentors={[]} onClose={onClose} onSuccess={onSuccess} />);
    expect(screen.queryByText(/Tahlil natijasi/)).not.toBeInTheDocument();
    expect(screen.queryByText('jadval.csv')).not.toBeInTheDocument();
  });

  it('does not call onClose after unmount (timer cleared)', async () => {
    const { onClose, unmount } = renderModal();
    await analyze();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole('button', { name: /Tasdiqlash va Tizimga Saqlash/ }));
    await screen.findByText('Saqlandi: 1 jadval, 2 o‘quvchi');
    unmount();
    vi.advanceTimersByTime(5000);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('alerts with the server message when saving fails and re-enables the button', async () => {
    mockedAi.confirmImport.mockRejectedValue({ response: { data: { message: 'Dublikat guruh' } } });
    const { onSuccess } = renderModal();
    await analyze();
    fireEvent.click(screen.getByRole('button', { name: /Tasdiqlash va Tizimga Saqlash/ }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Saqlashda xatolik yuz berdi: Dublikat guruh'));
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Tasdiqlash va Tizimga Saqlash/ })).toBeEnabled();
  });
});
