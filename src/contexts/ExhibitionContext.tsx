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
  type Venue,
} from '../lib/supabase';
import { useAuth } from './AuthContext';
import {
  ALL_EXHIBITION_PERMISSIONS,
  canUserAccessExhibition,
  canUserManageExhibition,
  hasExhibitionPermission,
} from '../utils/exhibitionPermissions';
import { fetchExhibitionAssignments } from '../services/exhibitionAssignmentService';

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
  isOrgAdmin: boolean;
  isExhibitionAdminOnly: boolean;
  canManageSelected: boolean;
  selectExhibition: (id: string | null) => void;
  hasPermission: (permission: ExhibitionPermission) => boolean;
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
      const [exRes, orgRes, orgMemRes, exMemRes, venueRes, assignments] = await Promise.all([
        supabase.from('exhibitions').select('*').order('created_at', { ascending: false }),
        supabase.from('organizations').select('*').order('created_at', { ascending: true }),
        supabase.from('organization_members').select('*').eq('user_id', user.id),
        supabase.from('exhibition_members').select('*').eq('user_id', user.id),
        supabase.from('venues').select('*').order('created_at', { ascending: false }),
        fetchExhibitionAssignments(),
      ]);

      // Detect if §12 multi-exhibition tables are present yet (PostgREST PGRST205 or PG 42P01)
      const missingTable = Boolean(orgRes.error || venueRes.error || exMemRes.error);

      setSchemaReady(!missingTable);

      const loadedOrgs = orgRes.error ? [] : ((orgRes.data || []) as Organization[]);
      const loadedOrgMem = orgMemRes.error ? [] : ((orgMemRes.data || []) as OrganizationMember[]);
      const dbExMem = exMemRes.error ? [] : ((exMemRes.data || []) as ExhibitionMember[]);
      const assignedIds = assignments[user.id] || [];
      const mergedExMem: ExhibitionMember[] = [...dbExMem];
      for (const exId of assignedIds) {
        if (!mergedExMem.some((m) => m.exhibition_id === exId)) {
          mergedExMem.push({
            id: `assigned-${user.id}-${exId}`,
            exhibition_id: exId,
            user_id: user.id,
            role: 'manager',
            permissions: ALL_EXHIBITION_PERMISSIONS,
            created_at: new Date().toISOString(),
          });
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

  // Filter exhibitions strictly by backend/frontend authorization rules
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

  const isOrgAdmin = useMemo(() => {
    if (profile?.role === 'admin') return true;
    return orgMemberships.some((m) => m.role === 'org_admin');
  }, [profile?.role, orgMemberships]);

  const isExhibitionAdminOnly = useMemo(() => {
    if (profile?.role === 'store_admin') return true;
    return !isOrgAdmin && exhibitionMemberships.length > 0;
  }, [profile?.role, isOrgAdmin, exhibitionMemberships.length]);

  // Validate persisted selectedExhibitionId against authorized exhibitions
  // and auto-select assigned exhibition for Exhibition Administrators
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
    if (!selectedExhibitionId && isExhibitionAdminOnly && exhibitions.length > 0) {
      const firstId = exhibitions[0].id;
      setSelectedExhibitionId(firstId);
      try {
        localStorage.setItem(SELECTED_EXHIBITION_KEY, firstId);
      } catch {
        // ignore
      }
    }
  }, [loading, selectedExhibitionId, exhibitions, isExhibitionAdminOnly]);

  const selectExhibition = useCallback(
    (id: string | null) => {
      if (id && !exhibitions.some((e) => e.id === id)) {
        // Reject unauthorized or nonexistent exhibition selection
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
        // ignore storage errors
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
    if (!selectedExhibition) return isOrgAdmin;
    return canUserManageExhibition(
      user?.id,
      profile?.role,
      orgMemberships,
      exhibitionMemberships,
      selectedExhibition
    );
  }, [
    selectedExhibition,
    isOrgAdmin,
    user?.id,
    profile?.role,
    orgMemberships,
    exhibitionMemberships,
  ]);

  const hasPermission = useCallback(
    (permission: ExhibitionPermission) =>
      hasExhibitionPermission(
        user?.id,
        profile?.role,
        orgMemberships,
        exhibitionMemberships,
        selectedExhibition,
        permission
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
        isOrgAdmin,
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
