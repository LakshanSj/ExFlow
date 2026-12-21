import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchExhibitionAssignments } from '../services/exhibitionAssignmentService';

/**
 * Returns true if the current authenticated user is a global Administrator,
 * Exhibition Admin, or Exhibition Staff member.
 */
export function useHasAdminAccess(): boolean {
  const { user, profile } = useAuth();
  const [hasMembership, setHasMembership] = useState(false);

  const isGlobalAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!user || user.is_anonymous || isGlobalAdmin) {
      setHasMembership(false);
      return;
    }

    let cancelled = false;
    Promise.all([
      supabase
        .from('exhibition_members')
        .select('id, status')
        .eq('user_id', user.id),
      supabase
        .from('organization_members')
        .select('id, role, status')
        .eq('user_id', user.id),
      fetchExhibitionAssignments().catch(() => ({} as Record<string, string[]>)),
    ])
      .then(([exRes, orgRes, legacyAssignments]) => {
        if (cancelled) return;
        const hasEx = (exRes.data || []).some(
          (m: { status?: string | null }) => !m.status || m.status === 'active'
        );
        const hasOrg = (orgRes.data || []).some(
          (m: { role?: string; status?: string | null }) =>
            (!m.status || m.status === 'active') && m.role === 'admin'
        );
        const hasLegacy = (legacyAssignments[user.id]?.length ?? 0) > 0;
        setHasMembership(Boolean(hasEx || hasOrg || hasLegacy));
      })
      .catch(() => {
        if (!cancelled) setHasMembership(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, isGlobalAdmin]);

  return Boolean(user && !user.is_anonymous && (isGlobalAdmin || hasMembership));
}
