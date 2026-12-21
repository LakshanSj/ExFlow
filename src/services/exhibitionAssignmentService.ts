import {
  supabase,
  type ExhibitionPermission,
  type ExhibitionRole,
  type PermissionTemplateId,
} from '../lib/supabase';
import {
  ALL_EXHIBITION_PERMISSIONS,
  PERMISSION_TEMPLATES,
} from '../utils/exhibitionPermissions';

const ASSIGNMENTS_KEY = 'exhibition_admin_assignments';
const STAFF_ROLES_KEY = 'exhibition_staff_role_profiles';

/**
 * The three simplified administrative roles in ExFlow:
 * - admin:            Global Administrator
 * - exhibition_admin: Exhibition Admin (assigned exhibitions only)
 * - staff:            Exhibition Staff (assigned exhibitions + permission template/custom)
 */
export type AdminAccountRole = 'admin' | 'exhibition_admin' | 'staff';

/** Legacy role aliases supported when reading pre-migration records */
export type StaffAccountRole =
  | AdminAccountRole
  | 'org_admin'
  | 'store_admin'
  | 'exhibition_manager'
  | 'exhibition_staff';

export interface PerExhibitionAssignment {
  exhibitionId: string;
  role: ExhibitionRole;
  permissions: ExhibitionPermission[];
  templateId?: PermissionTemplateId;
}

export interface StaffRoleAssignment {
  staffRole: StaffAccountRole;
  exhibitionId?: string | null;
  exhibitionIds?: string[];
  perExhibition?: Record<string, PerExhibitionAssignment>;
  permissions?: ExhibitionPermission[];
  templateId?: PermissionTemplateId;
  status?: 'active' | 'suspended';
}

export type ExhibitionAssignmentsMap = Record<string, string[]>;
export type StaffRoleMap = Record<string, StaffRoleAssignment>;

export function normalizeAdminAccountRole(role: string | undefined): AdminAccountRole {
  if (role === 'admin' || role === 'org_admin') return 'admin';
  if (role === 'exhibition_admin' || role === 'store_admin') return 'exhibition_admin';
  return 'staff';
}

export async function fetchExhibitionAssignments(): Promise<ExhibitionAssignmentsMap> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', ASSIGNMENTS_KEY)
      .maybeSingle();

    if (error || !data?.value || typeof data.value !== 'object') {
      return {};
    }
    return data.value as ExhibitionAssignmentsMap;
  } catch {
    return {};
  }
}

export async function fetchStaffRoleMap(): Promise<StaffRoleMap> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', STAFF_ROLES_KEY)
      .maybeSingle();

    if (error || !data?.value || typeof data.value !== 'object') {
      return {};
    }
    return data.value as StaffRoleMap;
  } catch {
    return {};
  }
}

/**
 * Global profiles.role only uses 'admin' | 'visitor'.
 */
export function toDatabaseProfileRole(staffRole: StaffAccountRole): 'admin' | 'visitor' {
  return normalizeAdminAccountRole(staffRole) === 'admin' ? 'admin' : 'visitor';
}

export async function saveStaffRoleAssignment(params: {
  userId: string;
  staffRole: AdminAccountRole;
  exhibitionIds?: string[];
  exhibitionId?: string | null;
  permissions?: ExhibitionPermission[];
  templateId?: PermissionTemplateId;
  status?: 'active' | 'suspended';
  schemaReady: boolean;
}): Promise<void> {
  const {
    userId,
    staffRole,
    exhibitionIds,
    exhibitionId,
    permissions,
    templateId,
    status = 'active',
    schemaReady,
  } = params;
  if (!userId) return;

  const isExhibitionScoped = staffRole === 'exhibition_admin' || staffRole === 'staff';
  const targetIds = Array.from(
    new Set(
      [
        ...(exhibitionIds || []),
        ...(exhibitionId ? [exhibitionId] : []),
      ].filter(Boolean)
    )
  );

  let resolvedPermissions: ExhibitionPermission[] = ALL_EXHIBITION_PERMISSIONS;
  if (staffRole === 'staff') {
    if (templateId && templateId !== 'custom') {
      const tpl = PERMISSION_TEMPLATES.find((t) => t.id === templateId);
      resolvedPermissions = tpl ? tpl.permissions : ['overview'];
    } else {
      resolvedPermissions =
        permissions && permissions.length > 0 ? permissions : ['overview'];
    }
  }

  // 1. Update exhibition assignments map in app_settings
  const currentAssignments = await fetchExhibitionAssignments();
  const nextAssignments: ExhibitionAssignmentsMap = { ...currentAssignments };
  if (isExhibitionScoped && targetIds.length > 0 && status === 'active') {
    nextAssignments[userId] = targetIds;
  } else {
    delete nextAssignments[userId];
  }

  // 2. Update staff role & permissions map in app_settings
  const currentRoles = await fetchStaffRoleMap();
  const perExhibition: Record<string, PerExhibitionAssignment> = {};
  for (const exId of targetIds) {
    perExhibition[exId] = {
      exhibitionId: exId,
      role: staffRole === 'exhibition_admin' ? 'exhibition_admin' : 'staff',
      permissions: resolvedPermissions,
      templateId,
    };
  }

  const nextRoles: StaffRoleMap = {
    ...currentRoles,
    [userId]: {
      staffRole,
      exhibitionId: isExhibitionScoped ? targetIds[0] || null : null,
      exhibitionIds: isExhibitionScoped ? targetIds : [],
      perExhibition: isExhibitionScoped ? perExhibition : {},
      permissions: resolvedPermissions,
      templateId,
      status,
    },
  };

  await Promise.all([
    supabase.from('app_settings').upsert(
      { key: ASSIGNMENTS_KEY, value: nextAssignments, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    ),
    supabase.from('app_settings').upsert(
      { key: STAFF_ROLES_KEY, value: nextRoles, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    ),
  ]);

  // 3. Sync §12 relational tables when migrated
  if (schemaReady) {
    await supabase.from('exhibition_members').delete().eq('user_id', userId);
    if (isExhibitionScoped && targetIds.length > 0) {
      const rows = targetIds.map((exId) => ({
        exhibition_id: exId,
        user_id: userId,
        role: staffRole === 'exhibition_admin' ? 'exhibition_admin' : 'staff',
        permissions: resolvedPermissions,
        status,
      }));
      await supabase.from('exhibition_members').upsert(rows, {
        onConflict: 'exhibition_id,user_id',
      });
    }
  }
}

export async function assignExhibitionAdministrator(
  userId: string,
  exhibitionId: string,
  schemaReady: boolean
): Promise<void> {
  return saveStaffRoleAssignment({
    userId,
    staffRole: 'exhibition_admin',
    exhibitionIds: [exhibitionId],
    schemaReady,
  });
}
