import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/shared/i18n';
import { ToastProvider } from '@/shared/ui/toast/Toast';
import { AuthProvider } from '@/features/auth/AuthContext';
import { resourceApi } from '@/api';
import { ResourceLibrary } from '../ResourceLibrary';

vi.mock('@/api', () => ({
  resourceApi: {
    search: vi.fn(),
    upload: vi.fn(),
    createLink: vi.fn(),
    delete: vi.fn(),
    download: vi.fn(),
  },
}));

const fileResource = {
  id: 7,
  title: 'Algoritmlar konspekti',
  resourceType: 'PDF',
  fileName: 'algoritmlar.pdf',
  publicationStatus: 'PUBLISHED',
  isPublic: true,
  downloadCount: 3,
  createdAt: '2026-12-01T10:00:00',
};

const renderLibrary = () =>
  render(
    <AuthProvider>
      <I18nProvider>
        <ToastProvider>
          <ResourceLibrary />
        </ToastProvider>
      </I18nProvider>
    </AuthProvider>
  );

describe('ResourceLibrary authenticated download', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem(
      'axm_nexus_user',
      JSON.stringify({ id: 1, username: 'student', roles: ['ROLE_STUDENT'], token: 't' })
    );
    vi.mocked(resourceApi.search).mockResolvedValue({ data: [fileResource] } as any);
    (URL as any).createObjectURL = vi.fn(() => 'blob:mock');
    (URL as any).revokeObjectURL = vi.fn();
  });

  it('does not render an unauthenticated raw /api download link', async () => {
    renderLibrary();
    await screen.findAllByText('Algoritmlar konspekti');
    expect(document.querySelector('a[href*="/download"]')).toBeNull();
  });

  it('downloads through the API client and saves with the original file name', async () => {
    vi.mocked(resourceApi.download).mockResolvedValue({ data: new Blob(['pdf']) } as any);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderLibrary();
    const [btn] = await screen.findAllByRole('button', { name: /Yuklash/ });
    fireEvent.click(btn);

    await waitFor(() => expect(resourceApi.download).toHaveBeenCalledWith(7));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe('algoritmlar.pdf');
    expect(URL.createObjectURL).toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it('shows an error toast when the download fails', async () => {
    vi.mocked(resourceApi.download).mockRejectedValue(new Error('401'));
    renderLibrary();
    const [btn] = await screen.findAllByRole('button', { name: /Yuklash/ });
    fireEvent.click(btn);
    expect(await screen.findByText('Faylni yuklab bo‘lmadi')).toBeInTheDocument();
  });
});
