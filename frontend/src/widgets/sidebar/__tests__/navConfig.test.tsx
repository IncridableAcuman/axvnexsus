import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { navItems } from '../navConfig';
import { Sidebar } from '../Sidebar';
import { AuthProvider } from '@/features/auth/AuthContext';
import { I18nProvider, resolveTranslation, uz } from '@/shared/i18n';

vi.mock('@/api', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), logout: vi.fn() },
  userPreferenceApi: {
    getPreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
    updatePreferences: vi.fn().mockResolvedValue({ data: { data: {} } }),
  },
}));

const ALL_IDS = navItems.map((i) => i.id);
const PUBLIC = ['dashboard', 'timetable', 'materials', 'assessments', 'grading', 'curriculum', 'profile'];
const MENTOR = [...PUBLIC, 'analytics', 'lessons', 'groups', 'students', 'mentors', 'ai-assistant'];
const STRUCTURE = [...PUBLIC, 'branches'];

const label = (id: string) => {
  const item = navItems.find((i) => i.id === id)!;
  return resolveTranslation(uz, 'uz', item.labelKey);
};

const renderAs = (roles: string[] | null) => {
  localStorage.clear();
  if (roles) {
    localStorage.setItem('axm_nexus_user', JSON.stringify({ id: 1, username: 'u', accessToken: 't', roles }));
  }
  return render(
    <AuthProvider>
      <I18nProvider>
        <Sidebar
          activeTab="dashboard"
          onSelectTab={vi.fn()}
          isCollapsed={false}
          onToggleCollapse={vi.fn()}
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
        />
      </I18nProvider>
    </AuthProvider>
  );
};

const visibleIds = () => ALL_IDS.filter((id) => screen.queryAllByText(label(id)).length > 0);

describe('navConfig data integrity', () => {
  it('has unique ids', () => {
    expect(new Set(ALL_IDS).size).toBe(ALL_IDS.length);
  });

  it('every labelKey and sectionKey exists in the uz dictionary', () => {
    for (const item of navItems) {
      expect(resolveTranslation(uz, 'uz', item.labelKey), item.labelKey).not.toBe(item.labelKey);
      expect(resolveTranslation(uz, 'uz', item.sectionKey), item.sectionKey).not.toBe(item.sectionKey);
    }
  });

  it('allowedRoles use the ROLE_ prefix and are never an empty array', () => {
    for (const item of navItems) {
      if (item.allowedRoles) {
        expect(item.allowedRoles.length, item.id).toBeGreaterThan(0);
        item.allowedRoles.forEach((r) => expect(r).toMatch(/^ROLE_[A-Z_]+$/));
      }
    }
  });

  it('sensitive system items are restricted to admins', () => {
    for (const id of ['admin', 'users', 'design-system']) {
      const item = navItems.find((i) => i.id === id)!;
      expect(item.allowedRoles!.sort()).toEqual(['ROLE_ADMIN', 'ROLE_SUPER_ADMIN']);
    }
  });
});

describe('role-based navigation visibility (Sidebar + navConfig)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each<[string, string[] | null, string[]]>([
    ['ROLE_SUPER_ADMIN', ['ROLE_SUPER_ADMIN'], ALL_IDS],
    ['ROLE_ADMIN', ['ROLE_ADMIN'], ALL_IDS],
    ['ROLE_MENTOR', ['ROLE_MENTOR'], MENTOR],
    ['ROLE_ENGLISH_MENTOR', ['ROLE_ENGLISH_MENTOR'], MENTOR],
    ['ROLE_STUDENT', ['ROLE_STUDENT'], PUBLIC],
    ['ROLE_PROGRAM_ADMIN', ['ROLE_PROGRAM_ADMIN'], STRUCTURE],
    ['ROLE_REGIONAL_COORDINATOR', ['ROLE_REGIONAL_COORDINATOR'], STRUCTURE],
    ['ROLE_OBSERVER', ['ROLE_OBSERVER'], PUBLIC],
    ['user without roles', [], PUBLIC],
    ['guest', null, PUBLIC],
  ])('%s sees exactly the allowed items', (_name, roles, expected) => {
    renderAs(roles);
    expect(visibleIds().sort()).toEqual([...expected].sort());
  });

  it('normalises role names without ROLE_ prefix and in lower case', () => {
    renderAs(['mentor']);
    expect(visibleIds().sort()).toEqual([...MENTOR].sort());
  });

  it('merges permissions for users with several roles', () => {
    renderAs(['ROLE_STUDENT', 'ROLE_PROGRAM_ADMIN']);
    expect(visibleIds().sort()).toEqual([...STRUCTURE].sort());
  });
});
