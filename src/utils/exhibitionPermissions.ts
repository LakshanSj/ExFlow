import type {
  Exhibition,
  ExhibitionMember,
  ExhibitionPermission,
  ExhibitionRole,
  ExhibitionStatus,
  OrganizationMember,
  PermissionAction,
  PermissionTemplateId,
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

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'publish',
  'manage',
];

export const PERMISSION_GROUP_META: Record<
  ExhibitionPermission,
  { label: string; description: string; actions: PermissionAction[] }
> = {
  overview: {
    label: 'Overview',
    description: 'Exhibition dashboard and overview',
    actions: ['view', 'edit'],
  },
  exhibitors: {
    label: 'Exhibitors & Booths',
    description: 'Exhibitors, stalls, categories, and facilities',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  schedule: {
    label: 'Schedule & Events',
    description: 'Events and schedules',
    actions: ['view', 'create', 'edit', 'delete', 'publish'],
  },
  announcements: {
    label: 'Announcements',
    description: 'Announcements and emergency broadcasts',
    actions: ['view', 'create', 'edit', 'delete', 'publish'],
  },
  map: {
    label: 'Map & Navigation',
    description: 'Buildings, floors, maps, nodes, and navigation',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  visitors: {
    label: 'Visitor Operations',
    description: 'Live visitor operations',
    actions: ['view', 'manage'],
  },
  analytics: {
    label: 'Analytics',
    description: 'Insights, statistics, and heatmaps',
    actions: ['view'],
  },
  qr: {
    label: 'Share & QR',
    description: 'QR codes and sharing',
    actions: ['view', 'manage'],
  },
  settings: {
    label: 'Settings',
    description: 'Exhibition configuration and lifecycle',
    actions: ['view', 'edit', 'publish'],
  },
  team: {
    label: 'Team Management',
    description: 'Staff management and permission assignment',
    actions: ['view', 'manage'],
  },
};

export interface PermissionTemplate {
  id: Exclude<PermissionTemplateId, 'custom'>;
  name: string;
  description: string;
  permissions: ExhibitionPermission[];
  actions: Partial<Record<ExhibitionPermission, PermissionAction[]>>;
}

export const PERMISSION_TEMPLATES: PermissionTemplate[] = [
  {
    id: 'manager_profile',
    name: 'Manager Profile',
    description: 'Broad exhibition-management permissions, excluding global administration.',
    permissions: [
      'overview',
      'exhibitors',
      'schedule',
      'announcements',
      'map',
      'visitors',
      'analytics',
      'qr',
      'settings',
    ],
    actions: {
      overview: ['view', 'edit'],
      exhibitors: ['view', 'create', 'edit', 'delete'],
      schedule: ['view', 'create', 'edit', 'delete', 'publish'],
      announcements: ['view', 'create', 'edit', 'delete', 'publish'],
      map: ['view', 'create', 'edit', 'delete'],
      visitors: ['view', 'manage'],
      analytics: ['view'],
      qr: ['view', 'manage'],
      settings: ['view', 'edit', 'publish'],
    },
  },
  {
    id: 'content_manager',
    name: 'Content Manager',
    description: 'Manage exhibitors, events, schedules, and announcements.',
    permissions: ['overview', 'exhibitors', 'schedule', 'announcements'],
    actions: {
      overview: ['view'],
      exhibitors: ['view', 'create', 'edit', 'delete'],
      schedule: ['view', 'create', 'edit', 'delete', 'publish'],
      announcements: ['view', 'create', 'edit', 'publish'],
    },
  },
  {
    id: 'map_manager',
    name: 'Map Manager',
    description: 'Manage buildings, floors, maps, nodes, and navigation.',
    permissions: ['overview', 'map'],
    actions: {
      overview: ['view'],
      map: ['view', 'create', 'edit', 'delete'],
    },
  },
  {
    id: 'visitor_operations',
    name: 'Visitor Operations',
    description: 'Manage live visitors and operational announcements.',
    permissions: ['overview', 'visitors', 'announcements'],
    actions: {
      overview: ['view'],
      visitors: ['view', 'manage'],
      announcements: ['view', 'create', 'publish'],
    },
  },
  {
    id: 'analytics_viewer',
    name: 'Analytics Viewer',
    description: 'Read-only analytics and insights.',
    permissions: ['overview', 'analytics'],
    actions: {
      overview: ['view'],
      analytics: ['view'],
    },
  },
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

export function normalizeExhibitionRole(role: string | undefined): ExhibitionRole {
  if (role === 'exhibition_admin' || role === 'store_admin') {
    return 'exhibition_admin';
  }
  return 'staff';
}

export function extractPermissionList(
  permissions: ExhibitionMember['permissions'] | undefined
): ExhibitionPermission[] {
  if (!permissions) return [];
  if (Array.isArray(permissions)) {
    return permissions;
  }
  if (typeof permissions === 'object') {
    return Object.keys(permissions).filter((k) => {
      const actions = permissions[k as ExhibitionPermission];
      return Array.isArray(actions) && actions.length > 0;
    }) as ExhibitionPermission[];
  }
  return [];
}

export function detectPermissionTemplate(
  permissions: ExhibitionPermission[]
): PermissionTemplateId {
  const sorted = [...permissions].sort().join(',');
  for (const tpl of PERMISSION_TEMPLATES) {
    if ([...tpl.permissions].sort().join(',') === sorted) {
      return tpl.id;
    }
  }
  return 'custom';
}

function isActiveMember(m: { status?: string }): boolean {
  return !m.status || m.status === 'active';
}

export function canUserAccessExhibition(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  _orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'>
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (exhibition.created_by && exhibition.created_by === userId) return true;

  return exMemberships.some(
    (m) => m.exhibition_id === exhibition.id && m.user_id === userId && isActiveMember(m)
  );
}

export function canUserManageExhibition(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  _orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'>
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (exhibition.created_by && exhibition.created_by === userId) return true;

  return exMemberships.some(
    (m) =>
      m.exhibition_id === exhibition.id &&
      m.user_id === userId &&
      isActiveMember(m) &&
      normalizeExhibitionRole(m.role) === 'exhibition_admin'
  );
}

export function hasExhibitionPermission(
  userId: string | null | undefined,
  globalRole: Profile['role'] | undefined,
  orgMemberships: OrganizationMember[],
  exMemberships: ExhibitionMember[],
  exhibition: Pick<Exhibition, 'id' | 'organization_id' | 'created_by'> | null,
  permission: ExhibitionPermission,
  action?: PermissionAction
): boolean {
  if (!userId) return false;
  if (globalRole === 'admin') return true;
  if (!exhibition) return false;

  if (canUserManageExhibition(userId, globalRole, orgMemberships, exMemberships, exhibition)) {
    return true;
  }

  const membership = exMemberships.find(
    (m) => m.exhibition_id === exhibition.id && m.user_id === userId && isActiveMember(m)
  );
  if (!membership) return false;

  if (Array.isArray(membership.permissions)) {
    return membership.permissions.includes(permission);
  }

  if (membership.permissions && typeof membership.permissions === 'object') {
    const allowedActions = membership.permissions[permission];
    if (!Array.isArray(allowedActions) || allowedActions.length === 0) return false;
    if (!action) return true;
    return allowedActions.includes(action) || allowedActions.includes('manage');
  }

  return false;
}
