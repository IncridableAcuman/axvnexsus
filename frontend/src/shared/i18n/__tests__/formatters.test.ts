import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatLocalizedDate, formatLocalizedNumber, formatRelativeTime } from '../formatters';

describe('formatLocalizedDate', () => {
  it('formats ISO strings, Date objects and timestamps', () => {
    const iso = '2026-10-18T10:00:00Z';
    const fromString = formatLocalizedDate(iso, 'en');
    expect(fromString).toMatch(/2026/);
    expect(fromString).toMatch(/Oct/);
    expect(formatLocalizedDate(new Date(iso), 'en')).toBe(fromString);
    expect(formatLocalizedDate(new Date(iso).getTime(), 'en')).toBe(fromString);
  });

  it('uses locale-specific output for ru and uz', () => {
    const iso = '2026-10-18T10:00:00Z';
    expect(formatLocalizedDate(iso, 'ru')).toMatch(/2026/);
    expect(formatLocalizedDate(iso, 'uz')).toMatch(/2026/);
    expect(formatLocalizedDate(iso, 'ru')).not.toBe(formatLocalizedDate(iso, 'en'));
  });

  it('honours custom Intl options', () => {
    expect(formatLocalizedDate('2026-10-18T10:00:00Z', 'en', { year: 'numeric' })).toBe('2026');
  });

  it('formats the unix epoch (0) instead of treating it as empty', () => {
    expect(formatLocalizedDate(0, 'en', { year: 'numeric', timeZone: 'UTC' })).toBe('1970');
  });

  it('returns an empty string for null, undefined and empty string', () => {
    expect(formatLocalizedDate(null)).toBe('');
    expect(formatLocalizedDate(undefined)).toBe('');
    expect(formatLocalizedDate('')).toBe('');
  });

  it('returns the raw input for invalid dates without throwing', () => {
    expect(formatLocalizedDate('not-a-date')).toBe('not-a-date');
    expect(formatLocalizedDate(Number.NaN)).toBe('NaN');
    expect(() => formatLocalizedDate(new Date('garbage'))).not.toThrow();
  });

  it('does not throw on invalid Intl options', () => {
    // timeZone that does not exist makes Intl throw a RangeError
    expect(formatLocalizedDate('2026-01-01', 'en', { timeZone: 'Mars/Olympus' })).toBe('2026-01-01');
  });
});

describe('formatLocalizedNumber', () => {
  it('formats zero, negatives, decimals and large numbers', () => {
    expect(formatLocalizedNumber(0, 'en')).toBe('0');
    expect(formatLocalizedNumber(-1250, 'en')).toBe('-1,250');
    expect(formatLocalizedNumber(1250000, 'en')).toBe('1,250,000');
    expect(formatLocalizedNumber(Number.MAX_SAFE_INTEGER, 'en')).toBe('9,007,199,254,740,991');
    expect(formatLocalizedNumber(3.14159, 'en', { maximumFractionDigits: 2 })).toBe('3.14');
  });

  it('uses locale grouping separators', () => {
    // ru/uz use (narrow) non-breaking spaces as group separator
    expect(formatLocalizedNumber(1250000, 'ru').replace(/\s/g, ' ')).toBe('1 250 000');
    expect(formatLocalizedNumber(5000, 'uz')).toMatch(/^5.?000$/u);
  });

  it('supports percent and currency options', () => {
    expect(formatLocalizedNumber(0.5, 'en', { style: 'percent' })).toBe('50%');
    expect(formatLocalizedNumber(10, 'en', { style: 'currency', currency: 'USD' })).toBe('$10.00');
  });

  it('returns an empty string for null, undefined and NaN', () => {
    expect(formatLocalizedNumber(null)).toBe('');
    expect(formatLocalizedNumber(undefined)).toBe('');
    expect(formatLocalizedNumber(Number.NaN)).toBe('');
  });

  it('formats Infinity without throwing', () => {
    expect(formatLocalizedNumber(Infinity, 'en')).toBe('∞');
  });

  it('falls back to String(value) when Intl options are invalid', () => {
    expect(formatLocalizedNumber(10, 'en', { style: 'currency' })).toBe('10');
  });
});

describe('formatRelativeTime', () => {
  const NOW = new Date('2026-06-15T12:00:00Z');

  afterEach(() => {
    vi.useRealTimers();
  });

  const ago = (ms: number) => new Date(NOW.getTime() - ms);

  it('returns "just now" style text for < 60s in every locale', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(formatRelativeTime(ago(10_000), 'uz')).toBe('hozirgina');
    expect(formatRelativeTime(ago(10_000), 'ru')).toBe('только что');
    expect(formatRelativeTime(ago(10_000), 'en')).toBe('just now');
  });

  it('returns minutes, hours and days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(formatRelativeTime(ago(5 * 60_000), 'en')).toBe('5m ago');
    expect(formatRelativeTime(ago(5 * 60_000), 'uz')).toBe('5 daqiqa oldin');
    expect(formatRelativeTime(ago(3 * 3_600_000), 'ru')).toBe('3 ч. назад');
    expect(formatRelativeTime(ago(3 * 3_600_000), 'uz')).toBe('3 soat oldin');
    expect(formatRelativeTime(ago(2 * 86_400_000), 'en')).toBe('2d ago');
    expect(formatRelativeTime(ago(2 * 86_400_000), 'ru')).toBe('2 дн. назад');
  });

  it('accepts ISO strings', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(formatRelativeTime(ago(2 * 60_000).toISOString(), 'en')).toBe('2m ago');
  });

  it('falls back to an absolute date for >= 7 days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const old = ago(30 * 86_400_000);
    expect(formatRelativeTime(old, 'en')).toBe(formatLocalizedDate(old, 'en'));
  });

  it('shows future dates as an absolute date instead of "just now"', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const future = new Date(NOW.getTime() + 3 * 86_400_000);
    expect(formatRelativeTime(future, 'en')).toBe(formatLocalizedDate(future, 'en'));
    // small clock skew is still "just now"
    expect(formatRelativeTime(new Date(NOW.getTime() + 5_000), 'en')).toBe('just now');
  });

  it('handles null, undefined and invalid input gracefully', () => {
    expect(formatRelativeTime(null)).toBe('');
    expect(formatRelativeTime(undefined)).toBe('');
    expect(formatRelativeTime('')).toBe('');
    expect(formatRelativeTime('garbage')).toBe('garbage');
  });
});
