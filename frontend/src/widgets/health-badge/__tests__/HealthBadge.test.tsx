import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HealthBadge } from '../HealthBadge';
import { I18nProvider } from '@/shared/i18n';
import { fetchHealth } from '@/shared/api/health';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

vi.mock('@/shared/api/health', () => ({
  fetchHealth: vi.fn(),
}));

const mockedFetch = vi.mocked(fetchHealth);

const renderBadge = (locale: 'uz' | 'en' = 'uz') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider initialLocale={locale}>
        <HealthBadge />
      </I18nProvider>
    </QueryClientProvider>
  );
};

const healthy = {
  success: true,
  message: 'ok',
  timestamp: 'now',
  data: { status: 'UP', application: 'axm-nexus', version: '2.6.4', timestamp: 'now' },
};

describe('HealthBadge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shows a loading state while checking', () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));
    renderBadge();
    expect(screen.getByRole('status')).toHaveTextContent('Tekshirilmoqda...');
  });

  it('shows backend status and version tooltip when healthy', async () => {
    mockedFetch.mockResolvedValue(healthy);
    renderBadge();
    expect(await screen.findByText('Backend: UP')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('title', 'API: axm-nexus v2.6.4');
  });

  it('shows local mode on network error', async () => {
    mockedFetch.mockRejectedValue(new Error('down'));
    renderBadge();
    expect(await screen.findByText('Lokal rejim')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('title', 'Backend ulanishi kutilmoqda');
  });

  it('shows local mode when the API reports success: false', async () => {
    mockedFetch.mockResolvedValue({ ...healthy, success: false });
    renderBadge();
    expect(await screen.findByText('Lokal rejim')).toBeInTheDocument();
  });

  it('does not crash when success is true but data is missing', async () => {
    mockedFetch.mockResolvedValue({ ...healthy, data: undefined } as unknown as typeof healthy);
    renderBadge();
    expect(await screen.findByText('Lokal rejim')).toBeInTheDocument();
  });

  it('is translated', async () => {
    mockedFetch.mockRejectedValue(new Error('down'));
    renderBadge('en');
    expect(await screen.findByText('Local mode')).toBeInTheDocument();
  });
});
