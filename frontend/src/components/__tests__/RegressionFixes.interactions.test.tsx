/**
 * Regression tests for interaction bugs fixed in the main screens:
 * double submission, sending while a request is pending, clipboard crashes,
 * file/URL validation, CSV export, pagination range and keyboard accessibility.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/shared/i18n';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { AuthProvider } from '@/features/auth/AuthContext';
import {
  aiAssistantApi,
  assessmentApi,
  resourceApi,
  notificationApi,
} from '@/api';
import { AiAssistantInterface } from '../ai/AiAssistantInterface';
import { AssessmentEngine } from '../assessments/AssessmentEngine';
import { ResourceLibrary } from '../resources/ResourceLibrary';
import { StudentsList } from '../StudentsList';
import { NotificationDropdown } from '@/features/notifications/NotificationDropdown';
import { NotificationPreferencesModal } from '@/features/notifications/NotificationPreferencesModal';
import { Sidebar } from '@/widgets/sidebar/Sidebar';
import { LandingPage } from '@/pages/landing/LandingPage';
import type { Student } from '@/types';

vi.mock('@/api', () => ({
  aiAssistantApi: {
    getPrompts: vi.fn(),
    generate: vi.fn(),
    convertToLesson: vi.fn(),
    convertToAssessment: vi.fn(),
  },
  assessmentApi: {
    getAll: vi.fn(),
    getQuestionsForTaking: vi.fn(),
    startAttempt: vi.fn(),
    submitAttempt: vi.fn(),
    getMyAttempts: vi.fn().mockResolvedValue({ data: [] }),
    create: vi.fn(),
  },
  assignmentApi: {
    getAll: vi.fn().mockResolvedValue({ data: [] }),
    submit: vi.fn(),
    create: vi.fn(),
  },
  resourceApi: {
    search: vi.fn(),
    upload: vi.fn(),
    createLink: vi.fn(),
    delete: vi.fn(),
  },
  studentApi: {
    delete: vi.fn(),
    archive: vi.fn(),
    resetPassword: vi.fn(),
    provision: vi.fn(),
  },
  notificationApi: {
    getAll: vi.fn(),
    getUnreadCount: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
    getAiDailyDigest: vi.fn(),
  },
  authApi: {
    register: vi.fn(),
    login: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
  },
  gradingApi: {},
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
  default: { get: vi.fn(), post: vi.fn() },
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const renderWithProviders = (ui: React.ReactElement) =>
  render(
    <I18nProvider>
      <ToastProvider>{ui}</ToastProvider>
    </I18nProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

// ---------------------------------------------------------------------------
// AiAssistantInterface
// ---------------------------------------------------------------------------
describe('AiAssistantInterface regressions', () => {
  const aiResponse = {
    data: {
      success: true,
      content: 'AI javobi matni',
      provider: 'mock',
      model: 'm1',
      advisoryDisclaimer: 'Tekshiring',
    },
  };

  beforeEach(() => {
    vi.mocked(aiAssistantApi.getPrompts).mockResolvedValue({
      data: [{ label: 'Tavsiya 1', prompt: 'Birinchi tavsiya so‘rovi' }],
    } as any);
  });

  it('does not send a second request while one is pending (suggested prompt double click)', async () => {
    const pending = deferred<any>();
    vi.mocked(aiAssistantApi.generate).mockImplementation(() => pending.promise);
    renderWithProviders(<AiAssistantInterface groups={[]} mentors={[]} />);

    const suggestion = await screen.findByRole('button', { name: /Tavsiya 1/ });
    fireEvent.click(suggestion);
    fireEvent.click(suggestion);

    expect(aiAssistantApi.generate).toHaveBeenCalledTimes(1);
    expect(suggestion).toBeDisabled();
    await act(async () => {
      pending.resolve(aiResponse);
    });
  });

  it('does not crash when the Clipboard API is unavailable and history entries are buttons', async () => {
    vi.mocked(aiAssistantApi.generate).mockResolvedValue(aiResponse as any);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });

    try {
      renderWithProviders(<AiAssistantInterface groups={[]} mentors={[]} />);
      fireEvent.click(await screen.findByRole('button', { name: /Tavsiya 1/ }));
      expect(await screen.findByText('AI javobi matni')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Nusxa olish/ }));
      expect(await screen.findByText('Matnni nusxalab bo‘lmadi')).toBeInTheDocument();
      expect(screen.queryByText('Nusxalandi')).not.toBeInTheDocument();

      // Session history items are real buttons (keyboard accessible): the suggestion + the history entry.
      expect(screen.getAllByRole('button', { name: /Birinchi tavsiya so‘rovi/ })).toHaveLength(2);
    } finally {
      Object.defineProperty(navigator, 'clipboard', { value: originalClipboard, configurable: true });
    }
  });

  it('limits the prompt to the advertised 4000 characters', async () => {
    vi.mocked(aiAssistantApi.getPrompts).mockResolvedValue({ data: null } as any); // non-array payload
    renderWithProviders(<AiAssistantInterface groups={[]} mentors={[]} />);
    expect(screen.getByRole('textbox', { name: 'AI so‘rov matni' })).toHaveAttribute('maxLength', '4000');
  });
});

// ---------------------------------------------------------------------------
// AssessmentEngine
// ---------------------------------------------------------------------------
describe('AssessmentEngine regressions', () => {
  const setupAssessment = (durationMinutes: number) => {
    vi.mocked(assessmentApi.getAll).mockResolvedValue({
      data: [
        {
          id: 7,
          title: 'Regression Test',
          subject: 'Web',
          gradeLevel: '8-sinf',
          durationMinutes,
          passingScore: 60,
          maxAttempts: 2,
          isPublished: true,
        },
      ],
    } as any);
    vi.mocked(assessmentApi.getQuestionsForTaking).mockResolvedValue({
      data: [
        {
          id: 1,
          questionText: 'Savol bir?',
          questionType: 'SINGLE_CHOICE',
          points: 10,
          optionsJson: JSON.stringify(['A', 'B']),
        },
      ],
    } as any);
    vi.mocked(assessmentApi.startAttempt).mockResolvedValue({ data: { id: 99 } } as any);
  };

  it('submits the test only once when "finish" is clicked twice', async () => {
    setupAssessment(30);
    const pending = deferred<any>();
    vi.mocked(assessmentApi.submitAttempt).mockImplementation(() => pending.promise);

    renderWithProviders(<AssessmentEngine groups={[]} mentors={[]} students={[]} />);
    fireEvent.click(await screen.findByRole('button', { name: /Testni Boshlash/i }));
    const finish = await screen.findByRole('button', { name: /Testni Yakunlash/i });

    fireEvent.click(finish);
    fireEvent.click(finish);

    await waitFor(() => expect(assessmentApi.submitAttempt).toHaveBeenCalled());
    expect(assessmentApi.submitAttempt).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve({ data: { id: 1, totalScore: 0, percentage: 0 } });
    });
  });

  it('auto-submits exactly once when the timer runs out (StrictMode)', async () => {
    setupAssessment(1 / 60); // 1 second
    vi.mocked(assessmentApi.submitAttempt).mockResolvedValue({
      data: { id: 1, totalScore: 0, percentage: 0 },
    } as any);

    render(
      <React.StrictMode>
        <I18nProvider>
          <ToastProvider>
            <AssessmentEngine groups={[]} mentors={[]} students={[]} />
          </ToastProvider>
        </I18nProvider>
      </React.StrictMode>
    );
    fireEvent.click(await screen.findByRole('button', { name: /Testni Boshlash/i }));
    await screen.findByText('Savol bir?');

    await waitFor(() => expect(assessmentApi.submitAttempt).toHaveBeenCalled(), { timeout: 3000 });
    // Give any duplicate submission a chance to happen.
    await new Promise((r) => setTimeout(r, 1200));
    expect(assessmentApi.submitAttempt).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// ResourceLibrary
// ---------------------------------------------------------------------------
describe('ResourceLibrary regressions', () => {
  beforeEach(() => {
    vi.mocked(resourceApi.search).mockResolvedValue({
      data: [{ id: 1, title: 'Mavjud resurs', resourceType: 'DOCUMENT', gradeLevel: '8-sinf' }],
    } as any);
  });

  it('rejects files larger than 50MB with visible feedback', async () => {
    renderWithProviders(<ResourceLibrary />);
    fireEvent.click(screen.getByRole('button', { name: /Fayl Yuklash/i }));

    const input = (await screen.findByTestId('resource-file-input')) as HTMLInputElement;
    const big = new File(['x'], 'katta.mp4', { type: 'video/mp4' });
    Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });

    expect(await screen.findByText('Fayl juda katta')).toBeInTheDocument();
    expect(screen.queryByText('katta.mp4')).not.toBeInTheDocument();

    fireEvent.submit(input.closest('form')!);
    expect(resourceApi.upload).not.toHaveBeenCalled();
  });

  it('keeps the file input keyboard reachable (not display:none)', async () => {
    renderWithProviders(<ResourceLibrary />);
    fireEvent.click(screen.getByRole('button', { name: /Fayl Yuklash/i }));
    const input = await screen.findByTestId('resource-file-input');
    expect(input).not.toHaveClass('hidden');
  });

  it('rejects non-http(s) links such as javascript: URLs', async () => {
    renderWithProviders(<ResourceLibrary />);
    fireEvent.click(screen.getByRole('button', { name: /Havola \/ Video/i }));

    const urlInput = await screen.findByLabelText(/URL|Havola/i, { selector: '#link-url' });
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.change(screen.getByLabelText(/sarlavha/i, { selector: '#link-title' }), {
      target: { value: 'Yomon havola' },
    });
    fireEvent.submit(urlInput.closest('form')!);

    expect(await screen.findByText('Noto‘g‘ri havola')).toBeInTheDocument();
    expect(resourceApi.createLink).not.toHaveBeenCalled();
  });

  it('shows an empty library (not fake samples) to a signed-in user with no resources', async () => {
    localStorage.setItem(
      'axm_nexus_user',
      JSON.stringify({ id: 1, username: 'mentor', roles: ['ROLE_MENTOR'] })
    );
    vi.mocked(resourceApi.search).mockResolvedValue({ data: [] } as any);

    render(
      <AuthProvider>
        <I18nProvider>
          <ToastProvider>
            <ResourceLibrary />
          </ToastProvider>
        </I18nProvider>
      </AuthProvider>
    );

    await waitFor(() => expect(resourceApi.search).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryAllByRole('button', { name: 'O‘chirish' })).toHaveLength(0));
  });
});

// ---------------------------------------------------------------------------
// StudentsList
// ---------------------------------------------------------------------------
describe('StudentsList regressions', () => {
  const makeStudents = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      fullName: `O‘quvchi ${String(i + 1).padStart(2, '0')}`,
      studentIdNumber: `ID-${i + 1}`,
      gradeLevel: '8-sinf',
      status: 'ACTIVE',
    })) as unknown as Student[];

  const renderList = (students: Student[]) => (
    <I18nProvider>
      <StudentsList students={students} groups={[]} mentors={[]} onRefresh={vi.fn()} />
    </I18nProvider>
  );

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports CSV through a Blob URL (a data: URI was truncated at the "#" header)', () => {
    const createObjectURL = vi.fn(() => 'blob:mock');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(renderList([{ ...makeStudents(1)[0], fullName: 'Ali "Qahramon" Valiyev' } as Student]));
    fireEvent.click(screen.getByRole('button', { name: /CSV|Eksport|Export/i }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as unknown as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(clickSpy).toHaveBeenCalled();
    const anchor = clickSpy.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.getAttribute('href')).toBe('blob:mock');
    expect(anchor.getAttribute('download')).toMatch(/^axvhub_oquvchilar_\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('escapes embedded quotes in CSV cells', async () => {
    let captured: Blob | null = null;
    Object.assign(URL, {
      createObjectURL: vi.fn((b: Blob) => {
        captured = b;
        return 'blob:mock';
      }),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(renderList([{ ...makeStudents(1)[0], fullName: 'Ali "Qahramon" Valiyev' } as Student]));
    fireEvent.click(screen.getByRole('button', { name: /CSV|Eksport|Export/i }));

    const text = await (captured as unknown as Blob).text();
    expect(text).toContain('"Ali ""Qahramon"" Valiyev"');
  });

  it('moves back into range when the list shrinks while on the last page', async () => {
    const { rerender } = render(renderList(makeStudents(11)));

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getAllByText('O‘quvchi 11').length).toBeGreaterThan(0);

    // The only student on page 2 was deleted/archived.
    rerender(renderList(makeStudents(10)));

    await waitFor(() => expect(screen.getAllByText('O‘quvchi 01').length).toBeGreaterThan(0));
  });
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
describe('Notification regressions', () => {
  const page = (title: string) => ({
    data: {
      success: true,
      data: {
        content: [{ id: title.length, title, message: 'm', type: 'LESSON_PUBLISHED', read: false, createdAt: new Date().toISOString() }],
      },
    },
  });

  beforeEach(() => {
    vi.mocked(notificationApi.getUnreadCount).mockResolvedValue({ data: { data: { unreadCount: 0 } } } as any);
  });

  it('keeps the list of the selected tab when the previous tab responds late', async () => {
    const first = deferred<any>();
    vi.mocked(notificationApi.getAll)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValueOnce(page('Faqat o‘qilmagan xabar') as any);

    renderWithProviders(<NotificationDropdown />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildirishnomalar' }));
    await waitFor(() => expect(notificationApi.getAll).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'O‘qilmagan' }));
    expect(await screen.findByText('Faqat o‘qilmagan xabar')).toBeInTheDocument();

    await act(async () => {
      first.resolve(page('Barcha tab eski javobi'));
    });

    expect(screen.getByText('Faqat o‘qilmagan xabar')).toBeInTheDocument();
    expect(screen.queryByText('Barcha tab eski javobi')).not.toBeInTheDocument();
  });

  it('closes on Escape and exposes keyboard-accessible items and named icon buttons', async () => {
    vi.mocked(notificationApi.getAll).mockResolvedValue(page('Klaviatura xabari') as any);
    renderWithProviders(<NotificationDropdown />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildirishnomalar' }));

    const item = await screen.findByRole('button', { name: /Klaviatura xabari/ });
    expect(item).toHaveAttribute('tabIndex', '0');
    expect(screen.getByRole('button', { name: 'Sozlamalar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'O‘qilgan deb belgilash' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Klaviatura xabari')).not.toBeInTheDocument());
  });

  it('does not allow saving preferences before they have loaded', async () => {
    const pending = deferred<any>();
    vi.mocked(notificationApi.getPreferences).mockImplementation(() => pending.promise);

    renderWithProviders(<NotificationPreferencesModal isOpen onClose={vi.fn()} />);
    const save = screen.getByRole('button', { name: /Saqlash|Save/i });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(notificationApi.updatePreferences).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ data: { data: { emailEnabled: false } } });
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Saqlash|Save/i })).not.toBeDisabled());
  });
});

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------
describe('Sidebar regressions', () => {
  beforeEach(() => {
    localStorage.setItem(
      'axm_nexus_user',
      JSON.stringify({ id: 1, username: 'admin', roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN'] })
    );
  });

  const renderSidebar = (props: Partial<React.ComponentProps<typeof Sidebar>> = {}) =>
    render(
      <AuthProvider>
        <I18nProvider>
          <Sidebar
            activeTab="dashboard"
            onSelectTab={vi.fn()}
            isCollapsed={false}
            onToggleCollapse={vi.fn()}
            isMobileOpen={false}
            onCloseMobile={vi.fn()}
            {...props}
          />
        </I18nProvider>
      </AuthProvider>
    );

  it('gives icon-only nav buttons an accessible name when collapsed', () => {
    renderSidebar({ isCollapsed: true });
    expect(screen.getByRole('button', { name: 'Darslar & Davomat' })).toBeInTheDocument();
  });

  it('closes the mobile drawer on Escape', () => {
    const onCloseMobile = vi.fn();
    renderSidebar({ isMobileOpen: true, onCloseMobile });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseMobile).toHaveBeenCalled();
  });

  it('logo shortcut is keyboard operable', () => {
    const onSelectTab = vi.fn();
    renderSidebar({ onSelectTab });
    const logo = screen.getByText('Muhammad Al-Xorazmiy Vorislari').closest('[role="button"]')!;
    fireEvent.keyDown(logo, { key: 'Enter' });
    expect(onSelectTab).toHaveBeenCalledWith('dashboard');
  });
});

// ---------------------------------------------------------------------------
// LandingPage
// ---------------------------------------------------------------------------
describe('LandingPage regressions', () => {
  it('opens infographics from the keyboard and closes the lightbox with Escape', () => {
    render(
      <I18nProvider defaultLocale="uz">
        <ThemeProvider defaultTheme="light">
          <ToastProvider>
            <AuthProvider>
              <MemoryRouter>
                <LandingPage />
              </MemoryRouter>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </I18nProvider>
    );

    const card = screen.getByRole('button', { name: /8–11-sinflar umumiy o‘quv yo‘li/ });
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
