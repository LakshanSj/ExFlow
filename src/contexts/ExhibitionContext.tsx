import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  supabase,
  type Exhibition,
  type ExhibitionMember,
  type ExhibitionPermission,
  type Organization,
  type OrganizationMember,
  type PermissionAction,
  type Venue,
} from '../lib/supabase';
import { useAuth } from './AuthContext';
import {
  ALL_EXHIBITION_PERMISSIONS,
  canUserAccessExhibition,
  canUserManageExhibition,
  hasExhibitionPermission,
} from '../utils/exhibitionPermissions';
import {
  fetchExhibitionAssignments,
  fetchStaffRoleMap,
  normalizeAdminAccountRole,
} from '../services/exhibitionAssignmentService';

const SELECTED_EXHIBITION_KEY = 'exnav_selected_exhibition_id';

interface ExhibitionContextValue {
  organizations: Organization[];
  activeOrg: Organization | null;
  orgMemberships: OrganizationMember[];
  exhibitionMemberships: ExhibitionMember[];
  exhibitions: Exhibition[];
  venues: Venue[];
  selectedExhibitionId: string | null;
  selectedExhibition: Exhibition | null;
  selectedVenue: Venue | null;
  loading: boolean;
  schemaReady: boolean;
  isAdministrator: boolean;
  isOrgAdmin: boolean;
  isExhibitionAdminOnly: boolean;
  canManageSelected: boolean;
  selectExhibition: (id: string | null) => void;
  hasPermission: (permission: ExhibitionPermission, action?: PermissionAction) => boolean;
  refreshExhibitions: () => Promise<void>;
}

const ExhibitionContext = createContext<ExhibitionContextValue | null>(null);

export function ExhibitionProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgMemberships, setOrgMemberships] = useState<OrganizationMember[]>([]);
  const [exhibitionMemberships, setExhibitionMemberships] = useState<ExhibitionMember[]>([]);
  const [rawExhibitions, setRawExhibitions] = useState<Exhibition[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [selectedExhibitionId, setSelectedExhibitionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_EXHIBITION_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);

  const refreshExhibitions = useCallback(async () => {
    if (!user || user.is_anonymous) {
      setOrganizations([]);
      setOrgMemberships([]);
      setExhibitionMemberships([]);
      setRawExhibitions([]);
      setVenues([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [exRes, orgRes, orgMemRes, exMemRes, venueRes, assignments, staffRoleMap] =
        await Promise.all([
          supabase.from('exhibitions').select('*').order('created_at', { ascending: false }),
          supabase.from('organizations').select('*').order('created_at', { ascending: true }),
          supabase.from('organization_members').select('*').eq('user_id', user.id),
          supabase.from('exhibition_members').select('*').eq('user_id', user.id),
          supabase.from('venues').select('*').order('created_at', { ascending: false }),
          fetchExhibitionAssignments(),
          fetchStaffRoleMap(),
        ]);

      const missingTable = Boolean(orgRes.error || venueRes.error || exMemRes.error);
      setSchemaReady(!missingTable);

      const loadedOrgs = orgRes.error ? [] : ((orgRes.data || []) as Organization[]);
      const loadedOrgMem = orgMemRes.error ? [] : ((orgMemRes.data || []) as OrganizationMember[]);
      const dbExMem = exMemRes.error ? [] : ((exMemRes.data || []) as ExhibitionMember[]);

      // Merge fallback app_settings assignments when §12 tables are not yet migrated
      // or for legacy pre-migration records
      const assignedIds = assignments[user.id] || [];
      const userStaffConfig = staffRoleMap[user.id];
      const mergedExMem: ExhibitionMember[] = [...dbExMem];

      if (userStaffConfig?.status !== 'suspended') {
        for (const exId of assignedIds) {
          if (!mergedExMem.some((m) => m.exhibition_id === exId)) {
            const perEx = userStaffConfig?.perExhibition?.[exId];
            const normalizedRole = normalizeAdminAccountRole(
              perEx?.role || userStaffConfig?.staffRole
            );
            const isStaff = normalizedRole === 'staff';
            const perms =
              perEx?.permissions ||
              (isStaff && userStaffConfig?.permissions?.length
                ? userStaffConfig.permissions
                : ALL_EXHIBITION_PERMISSIONS);

            mergedExMem.push({
              id: `assigned-${user.id}-${exId}`,
              exhibition_id: exId,
              user_id: user.id,
              role: isStaff ? 'staff' : 'exhibition_admin',
              permissions: perms,
              status: userStaffConfig?.status || 'active',
              created_at: new Date().toISOString(),
            });
          }
        }
      }

      const loadedVenues = venueRes.error ? [] : ((venueRes.data || []) as Venue[]);
      const loadedEx = exRes.error ? [] : ((exRes.data || []) as Exhibition[]);

      setOrganizations(loadedOrgs);
      setOrgMemberships(loadedOrgMem);
      setExhibitionMemberships(mergedExMem);
      setVenues(loadedVenues);
      setRawExhibitions(loadedEx);
    } catch (err) {
      console.error('Error loading multi-exhibition context:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshExhibitions();
  }, [refreshExhibitions]);

  const exhibitions = useMemo(() => {
    return rawExhibitions.filter((ex) =>
      canUserAccessExhibition(
        user?.id,
        profile?.role,
        orgMemberships,
        exhibitionMemberships,
        ex
      )
    );
  }, [rawExhibitions, user?.id, profile?.role, orgMemberships, exhibitionMemberships]);

  // Global Administrator role check (combines Super Admin & Organization Admin)
  const isAdministrator = useMemo(() => profile?.role === 'admin', [profile?.role]);

  // Exhibition-scoped admin/staff user (non-global Administrator)
  const isExhibitionAdminOnly = useMemo(() => {
    if (isAdministrator) return false;
    return profile?.role === 'store_admin' || exhibitionMemberships.length > 0;
  }, [isAdministrator, profile?.role, exhibitionMemberships.length]);

  // Validate persisted selectedExhibitionId against authorized exhibitions
  // Auto-select when user is scoped to a single exhibition
  useEffect(() => {
    if (loading) return;
    if (selectedExhibitionId && !exhibitions.some((e) => e.id === selectedExhibitionId)) {
      setSelectedExhibitionId(null);
      try {
        localStorage.removeItem(SELECTED_EXHIBITION_KEY);
      } catch {
        // ignore
      }
      return;
    }
    if (!selectedExhibitionId && isExhibitionAdminOnly && exhibitions.length === 1) {
      const onlyId = exhibitions[0].id;
      setSelectedExhibitionId(onlyId);
      try {
        localStorage.setItem(SELECTED_EXHIBITION_KEY, onlyId);
      } catch {
        // ignore
      }
    }
  }, [loading, selectedExhibitionId, exhibitions, isExhibitionAdminOnly]);

  const selectExhibition = useCallback(
    (id: string | null) => {
      if (id && !exhibitions.some((e) => e.id === id)) {
        return;
      }
      setSelectedExhibitionId(id);
      try {
        if (id) {
          localStorage.setItem(SELECTED_EXHIBITION_KEY, id);
        } else {
          localStorage.removeItem(SELECTED_EXHIBITION_KEY);
        }
      } catch {
        // ignore
      }
    },
    [exhibitions]
  );

  const selectedExhibition = useMemo(
    () => exhibitions.find((e) => e.id === selectedExhibitionId) || null,
    [exhibitions, selectedExhibitionId]
  );

  const selectedVenue = useMemo(() => {
    if (!selectedExhibition?.venue_id) return null;
    return venues.find((v) => v.id === selectedExhibition.venue_id) || null;
  }, [venues, selectedExhibition?.venue_id]);

  const activeOrg = useMemo(() => organizations[0] || null, [organizations]);

  const canManageSelected = useMemo(() => {
    if (!selectedExhibition) return isAdministrator;
    return canUserManageExhibition(
      user?.id,
      profile?.role,
      orgMemberships,
      exhibitionMemberships,
      selectedExhibition
    );
  }, [
    selectedExhibition,
    isAdministrator,
    user?.id,
    profile?.role,
    orgMemberships,
    exhibitionMemberships,
  ]);

  const hasPermission = useCallback(
    (permission: ExhibitionPermission, action?: PermissionAction) =>
      hasExhibitionPermission(
        user?.id,
        profile?.role,
        orgMemberships,
        exhibitionMemberships,
        selectedExhibition,
        permission,
        action
      ),
    [user?.id, profile?.role, orgMemberships, exhibitionMemberships, selectedExhibition]
  );

  return (
    <ExhibitionContext.Provider
      value={{
        organizations,
        activeOrg,
        orgMemberships,
        exhibitionMemberships,
        exhibitions,
        venues,
        selectedExhibitionId,
        selectedExhibition,
        selectedVenue,
        loading,
        schemaReady,
        isAdministrator,
        isOrgAdmin: isAdministrator,
        isExhibitionAdminOnly,
        canManageSelected,
        selectExhibition,
        hasPermission,
        refreshExhibitions,
      }}
    >
      {children}
    </ExhibitionContext.Provider>
  );
}

export function useExhibition(): ExhibitionContextValue {
  const ctx = useContext(ExhibitionContext);
  if (!ctx) {
    throw new Error('useExhibition must be used within an ExhibitionProvider');
  }
  return ctx;
}
