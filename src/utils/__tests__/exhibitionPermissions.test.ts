import { describe, it, expect } from 'vitest';
import {
  canUserAccessExhibition,
  canUserManageExhibition,
  getEffectiveExhibitionStatus,
  hasExhibitionPermission,
  isExhibitionArchived,
  isExhibitionPubliclyVisible,
  isExhibitionUpcoming,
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
  created_by: 'org-admin-1',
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

describe('Multi-Exhibition Access Control & Team Permissions', () => {
  const orgMembers: OrganizationMember[] = [
    {
      id: 'om-1',
      organization_id: ORG_ID,
      user_id: 'org-admin-1',
      role: 'org_admin',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  const exMembers: ExhibitionMember[] = [
    {
      id: 'em-1',
      exhibition_id: EX_ALPHA.id,
      user_id: 'manager-alpha',
      role: 'manager',
      permissions: ['overview', 'exhibitors'],
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'em-2',
      exhibition_id: EX_ALPHA.id,
      user_id: 'staff-alpha',
      role: 'staff',
      permissions: ['overview', 'announcements'],
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  it('allows org_admin to access and manage all exhibitions in their organization', () => {
    expect(canUserAccessExhibition('org-admin-1', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(true);
    expect(canUserManageExhibition('org-admin-1', 'visitor', orgMembers, exMembers, EX_BETA)).toBe(true);
  });

  it('blocks exhibition managers from accessing exhibitions they are not assigned to', () => {
    expect(canUserAccessExhibition('manager-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(true);
    expect(canUserManageExhibition('manager-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA)).toBe(true);

    expect(canUserAccessExhibition('manager-alpha', 'visitor', orgMembers, exMembers, EX_BETA)).toBe(false);
    expect(canUserManageExhibition('manager-alpha', 'visitor', orgMembers, exMembers, EX_BETA)).toBe(false);
  });

  it('enforces granular permissions for exhibition staff', () => {
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'announcements')).toBe(true);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_ALPHA, 'team')).toBe(false);
    expect(hasExhibitionPermission('staff-alpha', 'visitor', orgMembers, exMembers, EX_BETA, 'overview')).toBe(false);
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
