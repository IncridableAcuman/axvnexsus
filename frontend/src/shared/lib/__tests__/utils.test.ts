import { describe, it, expect } from 'vitest';
import { cn } from '../utils';

describe('cn (clsx + tailwind-merge)', () => {
  it('joins plain class names', () => {
    expect(cn('a', 'b')).toBe('a b');
  });

  it('drops falsy values', () => {
    expect(cn('a', false, null, undefined, 0, '', 'b')).toBe('a b');
  });

  it('supports conditional objects and arrays', () => {
    expect(cn({ active: true, disabled: false }, ['x', ['y']])).toBe('active x y');
  });

  it('lets later tailwind classes override conflicting earlier ones', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500');
    expect(cn('bg-muted', undefined, 'bg-primary')).toBe('bg-primary');
  });

  it('keeps non-conflicting tailwind classes', () => {
    expect(cn('text-xs', 'font-bold', 'text-red-500')).toBe('text-xs font-bold text-red-500');
  });

  it('returns an empty string for no input', () => {
    expect(cn()).toBe('');
  });
});
