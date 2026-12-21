import { describe, it, expect } from 'vitest';
import {
  PERMISSION_TEMPLATES,
  canUserAccessExhibition,
  canUserManageExhibition,
  detectPermissionTemplate,
  getEffectiveExhibitionStatus,
  hasExhibitionPermission,
  isExhibitionArchived,
  isExhibitionPubliclyVisible,
  isExhibitionUpcoming,
  normalizeExhibitionRole,
} from '../exhibitionPermissions';
import { getCanonicalExhibitionUrl, getExhibitionPublicPath, findExhibitionBySlugOrId } from '../exhibitionSlug';
import type { Exhibition, ExhibitionMember, OrganizationMember } from '../../lib/supabase';

const ORG_ID = 'org-1';
const VENUE_ID = 'venue-shared-1';

const EX_ALPHA: Exhibition = {
  id: '11111111-1111-1111-1111-111111111111',
  title: 'Tech Expo Alpha',
  description: null,
  image_url: null,
  location: 'Hall A',
  start_date: '2027-05-01',
  end_date: '2027-05-03',
  latitude: 6.53,
  longitude: 80.4,
  is_featured: false,
  is_active: true,
  organization_id: ORG_ID,
  venue_id: VENUE_ID,
  status: 'published',
  created_by: 'global-admin-1',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const EX_BETA: Exhibition = {
  ...EX_ALPHA,
  id: '22222222-2222-2222-2222-222222222222',
  title: 'Design Fair Beta',
  status: 'draft',
  is_active: false,
};

describe('Multi-Exhibition Lifecycle & Visibility', () => {
  it('treats published and active exhibitions as publicly visible, and hides draft/completed/archived', () => {
    expect(isExhibitionPubliclyVisible({ status: 'published', is_active: true })).toBe(true);
    expect(isExhibitionPubliclyVisible({ status: 'active', is_active: true })).toBe(true);
    expect(isExhibitionPubliclyVisible({ status: 'draft', is_active: false })).toBe(false);
    expect(isExhibitionPubliclyVisible({ status: 'completed', is_active: false })).toBe(false);
    expect(isExhibitionPubliclyVisible({ status: 'archived', is_active: false })).toBe(false);
    expect(isExhibitionArchived({ status: 'archived', is_active: false })).toBe(true);
  });

  it('preserves legacy single-exhibition compatibility when status is omitted', () => {
    expect(getEffectiveExhibitionStatus({ is_active: true })).toBe('published');
    expect(getEffectiveExhibitionStatus({ is_active: false })).toBe('draft');
    expect(isExhibitionPubliclyVisible({ is_active: true })).toBe(true);
  });

  it('identifies upcoming exhibitions accurately', () => {
    const now = new Date('2026-12-02T00:00:00Z');
    expect(isExhibitionUpcoming(EX_ALPHA, now)).toBe(true);
    expect(isExhibitionUpcoming({ ...EX_ALPHA, status: 'completed', is_active: false }, now)).toBe(false);
  });
});

describe('Simplified 3-Role RBAC & Permission Templates', () => {
  const orgMembers: OrganizationMember[] = [
    {
      id: 'om-1',
      organization_id: ORG_ID,
      user_id: 'org-member-only',
      role: 'member',
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  const exMembers: ExhibitionMember[] = [
    {
      id: 'em-1',
      exhibition_id: EX_ALPHA.id,
      user_id: 'ex-admin-alpha',
      role: 'exhibition_admin',
      permissions: ['overview'],
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'em-2',
      exhibition_id: EX_ALPHA.id,
      user_id: 'staff-alpha',
      role: 'staff',
      permissions: {
        overview: ['view'],
        announcements: ['view', 'edit'],
      },
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    },
    // Same user has different role & permissions on EX_BETA
    {
      id: 'em-3',
      exhibition_id: EX_BETA.id,
      user_id: 'ex-admin-alpha',
      role: 'staff',
      permissions: ['analytics'],
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'em-4',
      exhibition_id: EX_ALPHA.id,
      user_id: 'suspended-staff',
      role: 'staff',
      permissions: ['overview', 'exhibitors'],
      status: 'suspended',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  it('allows global Administrator (admin) to access and manage all exhibitions and actions', () => {
    expect(canUserAccessExhibition('global-admin-1', 'admin', orgMembers, exMembers, EX_ALPHA)).toBe(true);
    expect(canUserManageExhibition('global-admin-1', 'admin', orgMembers, exMembers, EX_BETA)).toBe(true);
    expect(hasExhibitionPermission('global-admin-1', 'admin', orgMembers, exMembers, EX_BETA, 'team', 'manage')).toBe(true);
  });

  it('grants Exhibition Admin full access only to their assigned exhibition', () => {
    expect(canUserAccessExhibition('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(true);
    expect(canUserManageExhibition('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(true);
    expect(hasExhibitionPermission('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'team', 'manage')).toBe(true);
  });

  it('keeps multi-exhibition memberships independent for the same user', () => {
    // ex-admin-alpha is only staff with ['analytics'] on EX_BETA
    expect(canUserAccessExhibition('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_BETA)).toBe(true);
    expect(canUserManageExhibition('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_BETA)).toBe(false);
    expect(hasExhibitionPermission('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_BETA, 'analytics', 'view')).toBe(true);
    expect(hasExhibitionPermission('ex-admin-alpha', 'visitor', orgMembers, exMembers, EX_BETA, 'team')).toBe(false);
  });

  it('blocks plain organization members and visitors from exhibition workspaces without exhibition membership', () => {
    expect(canUserAccessExhibition('org-member-only', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(false);
    expect(canUserAccessExhibition('random-visitor', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(false);
    expect(canUserAccessExhibition('exhibitor-1', 'store_admin', orgMembers, exMembers, EX_ALPHA)).toBe(false);
  });

  it('enforces group and action-level permissions for Exhibition Staff', () => {
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'announcements', 'view')).toBe(true);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'announcements', 'edit')).toBe(true);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'announcements', 'delete')).toBe(false);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'team')).toBe(false);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_BETA, 'overview')).toBe(false);
  });

  it('denies access when exhibition membership is suspended', () => {
    expect(canUserAccessExhibition('suspended-staff', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(false);
    expect(hasExhibitionPermission('suspended-staff', 'visitor', orgMembers, exMembers, EX_ALPHA, 'exhibitors')).toBe(false);
  });

  it('normalizes legacy manager role to staff and detects all permission templates', () => {
    expect(normalizeExhibitionRole('manager')).toBe('staff');
    expect(normalizeExhibitionRole('exhibition_admin')).toBe('exhibition_admin');
    expect(normalizeExhibitionRole('staff')).toBe('staff');

    for (const tpl of PERMISSION_TEMPLATES) {
      expect(detectPermissionTemplate(tpl.permissions)).toBe(tpl.id);
    }
    expect(detectPermissionTemplate(['overview', 'qr'])).toBe('custom');
  });
});

describe('Public URL & QR Slug Isolation', () => {
  it('generates distinct public paths and resolves only the matching exhibition even when sharing a venue', () => {
    const pathA = getExhibitionPublicPath(EX_ALPHA);
    const pathB = getExhibitionPublicPath(EX_BETA);
    expect(pathA).not.toBe(pathB);
    expect(getCanonicalExhibitionUrl(EX_ALPHA, 'https://exflow.app')).toBe(`https://exflow.app${pathA}`);

    const slugA = pathA.replace('/exhibitions/', '');
    const matched = findExhibitionBySlugOrId([EX_ALPHA, EX_BETA], slugA);
    expect(matched?.id).toBe(EX_ALPHA.id);
  });
});
