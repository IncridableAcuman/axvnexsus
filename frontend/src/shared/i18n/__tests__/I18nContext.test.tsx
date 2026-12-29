import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, renderHook } from '@testing-library/react';
import { I18nProvider, useTranslation, resolveTranslation } from '../I18nContext';
import { uz } from '../locales/uz';
import { ru } from '../locales/ru';
import { en } from '../locales/en';
import { userPreferenceApi } from '@/api';

vi.mock('@/api', () => ({
  userPreferenceApi: {
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
}));

const mockedPrefs = vi.mocked(userPreferenceApi);

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider>{children}</I18nProvider>;

const setLoggedInUser = (extra: Record<string, unknown> = {}) =>
  localStorage.setItem('axm_nexus_user', JSON.stringify({ id: 1, username: 'u', accessToken: 't', ...extra }));

describe('resolveTranslation', () => {
  it('resolves nested keys', () => {
    expect(resolveTranslation(en, 'en', 'nav.dashboard')).toBe('Dashboard');
  });

  it('returns the key path when missing everywhere', () => {
    expect(resolveTranslation(en, 'en', 'does.not.exist')).toBe('does.not.exist');
  });

  it('returns the provided default string when missing', () => {
    expect(resolveTranslation(en, 'en', 'does.not.exist', 'Fallback')).toBe('Fallback');
  });

  it('interpolates params into the default string too', () => {
    expect(resolveTranslation(en, 'en', 'does.not.exist', 'Hi {name}', { name: 'Ali' })).toBe('Hi Ali');
  });

  it('falls back to Uzbek when a key exists only in uz', () => {
    const partial = { nav: {} };
    expect(resolveTranslation(partial, 'en', 'nav.dashboard')).toBe(uz.nav.dashboard);
  });

  it('interpolates single-brace params', () => {
    const out = resolveTranslation(uz, 'uz', 'common.showingRecords', { total: 50, start: 1, end: 10 });
    expect(out).toBe('50 ta yozuvdan 1–10 ko‘rsatilmoqda');
  });

  it('interpolates double-brace params without leaving stray braces', () => {
    const dict = { greet: 'Salom {{name}}, sizda {count} ta xabar' };
    expect(resolveTranslation(dict, 'uz', 'greet', { name: 'Ali', count: 3 })).toBe('Salom Ali, sizda 3 ta xabar');
  });

  it('selects plural forms by count', () => {
    const dict = { items: { one: '{count} item', other: '{count} items' } };
    expect(resolveTranslation(dict, 'en', 'items', { count: 1 })).toBe('1 item');
    expect(resolveTranslation(dict, 'en', 'items', { count: 5 })).toBe('5 items');
    expect(resolveTranslation(dict, 'en', 'items', { count: 0 })).toBe('0 items');
  });

  it('falls back to "other" when the plural category is not defined', () => {
    const dict = { items: { other: '{count} ta' } };
    expect(resolveTranslation(dict, 'ru', 'items', { count: 2 })).toBe('2 ta');
  });

  it('returns the key when the target is an object and no count is given', () => {
    expect(resolveTranslation(en, 'en', 'nav')).toBe('nav');
  });
});

describe('I18nProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockedPrefs.getPreferences.mockResolvedValue({ data: { data: {} } } as never);
    mockedPrefs.updatePreferences.mockResolvedValue({ data: { data: {} } } as never);
  });

  it('defaults to Uzbek and sets <html lang>', () => {
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.locale).toBe('uz');
    expect(document.documentElement.lang).toBe('uz');
  });

  it('honours initialLocale prop', () => {
    const { result } = renderHook(() => useTranslation(), {
      wrapper: ({ children }) => <I18nProvider initialLocale="en">{children}</I18nProvider>,
    });
    expect(result.current.t('nav.dashboard')).toBe('Dashboard');
  });

  it('restores a previously saved locale from localStorage', () => {
    localStorage.setItem('axm_nexus_locale', 'ru');
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.locale).toBe('ru');
  });

  it('ignores invalid saved locales', () => {
    localStorage.setItem('axm_nexus_locale', 'de');
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.locale).toBe('uz');
  });

  it('prefers the stored user locale and survives corrupt user JSON', () => {
    setLoggedInUser({ locale: 'en' });
    localStorage.setItem('axm_nexus_locale', 'ru');
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.locale).toBe('en');

    localStorage.setItem('axm_nexus_user', '{not json');
    const { result: r2 } = renderHook(() => useTranslation(), { wrapper });
    expect(r2.current.locale).toBe('ru');
  });

  it('does not call the backend when no user is logged in', async () => {
    const { result } = renderHook(() => useTranslation(), { wrapper });
    await act(async () => {
      await result.current.setLocale('en');
    });
    expect(mockedPrefs.getPreferences).not.toHaveBeenCalled();
    expect(mockedPrefs.updatePreferences).not.toHaveBeenCalled();
    expect(localStorage.getItem('axm_nexus_locale')).toBe('en');
  });

  it('syncs the remote preference on mount for logged-in users', async () => {
    setLoggedInUser();
    mockedPrefs.getPreferences.mockResolvedValue({ data: { data: { locale: 'ru' } } } as never);
    const { result } = renderHook(() => useTranslation(), { wrapper });
    await waitFor(() => expect(result.current.locale).toBe('ru'));
    expect(localStorage.getItem('axm_nexus_locale')).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
  });

  it('ignores an invalid remote locale and network failures', async () => {
    setLoggedInUser();
    mockedPrefs.getPreferences.mockResolvedValueOnce({ data: { data: { locale: 'xx' } } } as never);
    const { result } = renderHook(() => useTranslation(), { wrapper });
    await waitFor(() => expect(mockedPrefs.getPreferences).toHaveBeenCalled());
    expect(result.current.locale).toBe('uz');

    mockedPrefs.getPreferences.mockRejectedValueOnce(new Error('offline'));
    const { result: r2 } = renderHook(() => useTranslation(), { wrapper });
    await waitFor(() => expect(mockedPrefs.getPreferences).toHaveBeenCalledTimes(2));
    expect(r2.current.locale).toBe('uz');
  });

  it('setLocale persists and pushes to backend for logged-in users, swallowing errors', async () => {
    setLoggedInUser();
    mockedPrefs.updatePreferences.mockRejectedValueOnce(new Error('500'));
    const { result } = renderHook(() => useTranslation(), { wrapper });
    await act(async () => {
      await expect(result.current.setLocale('en')).resolves.toBeUndefined();
    });
    expect(mockedPrefs.updatePreferences).toHaveBeenCalledWith({ locale: 'en' });
    expect(result.current.locale).toBe('en');
    expect(localStorage.getItem('axm_nexus_locale')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('re-renders consumers with the new dictionary and locale-aware formatters', async () => {
    const Consumer = () => {
      const { t, formatNumber, setLocale } = useTranslation();
      return (
        <div>
          <span data-testid="label">{t('common.save')}</span>
          <span data-testid="num">{formatNumber(1000)}</span>
          <button onClick={() => setLocale('en')}>en</button>
        </div>
      );
    };
    render(<Consumer />, { wrapper });
    expect(screen.getByTestId('label')).toHaveTextContent(uz.common.save);
    await act(async () => {
      screen.getByText('en').click();
    });
    expect(screen.getByTestId('label')).toHaveTextContent('Save');
    expect(screen.getByTestId('num')).toHaveTextContent('1,000');
  });

  it('exposes formatDate/formatRelative that tolerate null input', () => {
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.formatDate(null)).toBe('');
    expect(result.current.formatRelative(undefined)).toBe('');
    expect(result.current.formatNumber(undefined)).toBe('');
  });
});

describe('useTranslation outside provider', () => {
  it('returns a safe Uzbek fallback context', async () => {
    const { result } = renderHook(() => useTranslation());
    expect(result.current.locale).toBe('uz');
    expect(result.current.t('nav.dashboard')).toBe(uz.nav.dashboard);
    expect(result.current.formatNumber(0)).toBe('0');
    await expect(result.current.setLocale('ru')).resolves.toBeUndefined();
  });
});

describe('locale files key parity', () => {
  const collect = (obj: Record<string, unknown>, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) => {
      const path = prefix ? `${prefix}.${k}` : k;
      return v && typeof v === 'object' && !Array.isArray(v) ? collect(v as Record<string, unknown>, path) : [path];
    });

  const uzKeys = collect(uz).sort();
  const ruKeys = collect(ru).sort();
  const enKeys = collect(en).sort();

  it('ru has exactly the same keys as uz', () => {
    expect(ruKeys).toEqual(uzKeys);
  });

  it('en has exactly the same keys as uz', () => {
    expect(enKeys).toEqual(uzKeys);
  });

  it('has no empty translation strings', () => {
    const empty = (dict: Record<string, unknown>) =>
      collect(dict).filter((k) => {
        const v = k.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], dict);
        return typeof v === 'string' && v.trim() === '';
      });
    expect(empty(uz)).toEqual([]);
    expect(empty(ru)).toEqual([]);
    expect(empty(en)).toEqual([]);
  });

  it('contains the keys used by the header and health badge', () => {
    for (const key of ['nav.accountMenu', 'health.checking', 'health.offline', 'health.offlineHint', 'health.online']) {
      expect(uzKeys).toContain(key);
    }
  });
});
