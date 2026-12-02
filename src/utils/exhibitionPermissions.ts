import type {
  Exhibition,
  ExhibitionMember,
  ExhibitionPermission,
  ExhibitionStatus,
  OrganizationMember,
  Profile,
} from '../lib/supabase';

export const ALL_EXHIBITION_PERMISSIONS: ExhibitionPermission[] = [
  'overview',
  'exhibitors',
  'schedule',
  'announcements',
  'map',
  'visitors',
  'analytics',
  'qr',
  'settings',
  'team',
];

export const EXHIBITION_STATUS_META: Record<
  ExhibitionStatus,
  { label: string; bg: string; color: string; border: string; description: string }
> = {
  draft: {
    label: 'Draft',
    bg: '#F4F3EE',
    color: '#57534E',
    border: '#D6D3CB',
    description: 'Private to authorized organizers while configuring.',
  },
  published: {
    label: 'Published',
    bg: '#ECFDF5',
    color: '#065F46',
    border: '#A7F3D0',
    description: 'Available via public URL and QR code.',
  },
  active: {
    label: 'Active',
    bg: '#FFF1EE',
    color: '#E9411B',
    border: '#FDBA74',
    description: 'Live exhibition with real-time visitor operations enabled.',
  },
  completed: {
    label: 'Completed',
    bg: '#F3F4F6',
    color: '#1F2937',
    border: '#D1D5DB',
    description: 'Ended exhibition; historical analytics are preserved.',
  },
  archived: {
    label: 'Archived',
    bg: '#F8FAFC',
    color: '#64748B',
    border: '#E2E8F0',
    description: 'Hidden from default active lists; analytics remain accessible.',
  },
};

export function getEffectiveExhibitionStatus(
  ex: Pick<Exhibition, 'status' | 'is_active'>
): ExhibitionStatus {
  if (
    ex.status === 'draft' ||
    ex.status === 'published' ||
    ex.status === 'active' ||
    ex.status === 'completed' ||
    ex.status === 'archived'
  ) {
    return ex.status;
  }
  return ex.is_active ? 'published' : 'draft';
}

export function isExhibitionPubliclyVisible(
  ex: Pick<Exhibition, 'status' | 'is_active'>
): boolean {
  const status = getEffectiveExhibitionStatus(ex);
  return status === 'published' || status === 'active';
}

export function isExhibitionLiveCapable(
  ex: Pick<Exhibition, 'status' | 'is_active'>
): boolean {
  const status = getEffectiveExhibitionStatus(ex);
  return status === 'active' || status === 'published';
}

export function isExhibitionUpcoming(
  ex: Pick<Exhibition, 'status' | 'is_active' | 'start_date'>,
  now: Date = new Date()
): boolean {
  const status = getEffectiveExhibitionStatus(ex);
  if (status === 'completed' || status === 'archived') return false;
  if (!ex.start_date) return status === 'published' || status === 'draft';
  const start = new Date(ex.start_date);
  return start.getTime() > now.getTime() && status !== 'active';
}

export function isExhibitionArchived(
  ex: Pick<Exhibition, 'status' | 'is_active'>
): boolean {
  return getEffectiveExhibitionStatus(ex) === 'archived';
}

export function canUserAccessExhibition(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'>
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (exhibition.created_by && exhibition.created_by === userId) return true;

  if (
    exhibition.organization_id &&
    orgMemberships.some(
      (m) =>
        m.organization_id === exhibition.organization_id &&
        m.user_id === userId &&
        m.role === 'org_admin'
    )
  ) {
    return true;
  }

  return exMemberships.some(
    (m) => m.exhibition_id === exhibition.id && m.user_id === userId
  );
}

export function canUserManageExhibition(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'>
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (exhibition.created_by && exhibition.created_by === userId) return true;

  if (
    exhibition.organization_id &&
    orgMemberships.some(
      (m) =>
        m.organization_id === exhibition.organization_id &&
        m.user_id === userId &&
        m.role === 'org_admin'
    )
  ) {
    return true;
  }

  return exMemberships.some(
    (m) =>
      m.exhibition_id === exhibition.id &&
      m.user_id === userId &&
      m.role === 'manager'
  );
}

export function hasExhibitionPermission(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'> | null,
  permission: ExhibitionPermission
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (!exhibition) {
    return orgMemberships.some((m) => m.user_id === userId && m.role === 'org_admin');
  }
  if (canUserManageExhibition(userId, globalRole, orgMemberships, exMemberships, exhibition)) {
    return true;
  }
  const membership = exMemberships.find(
    (m) => m.exhibition_id === exhibition.id && m.user_id === userId
  );
  if (!membership) return false;
  return Array.isArray(membership.permissions)
    ? membership.permissions.includes(permission)
    : false;
}
