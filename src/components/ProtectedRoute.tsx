import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase, type Profile } from '../lib/supabase';
import { fetchExhibitionAssignments } from '../services/exhibitionAssignmentService';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** If true, only admin or store_admin users can access this route */
  adminOnly?: boolean;
  /** Optional explicit role allow-list */
  allowedRoles?: Array<Profile['role']>;
  /** Allow users who hold organization_members or exhibition_members access */
  allowOrganizerAccess?: boolean;
}

export function ProtectedRoute({
  children,
  adminOnly = false,
  allowedRoles,
  allowOrganizerAccess = false,
}: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const [hasOrgOrExMembership, setHasOrgOrExMembership] = useState(false);

  const needsOrganizerCheck = Boolean(
    allowOrganizerAccess && user && !user.is_anonymous && profile?.role !== 'admin'
  );

  useEffect(() => {
    if (!needsOrganizerCheck || !user) {
      return;
    }

    let cancelled = false;
    Promise.all([
      supabase
        .from('organization_members')
        .select('id, role, status')
        .eq('user_id', user.id),
      supabase
        .from('exhibition_members')
        .select('id, status')
        .eq('user_id', user.id),
      fetchExhibitionAssignments().catch(() => ({} as Record<string, string[]>)),
    ])
      .then(([orgRes, exRes, legacyAssignments]) => {
        if (cancelled) return;
        const hasOrg = (orgRes.data || []).some(
          (m: { role?: string; status?: string | null }) =>
            (!m.status || m.status === 'active') && m.role === 'admin'
        );
        const hasEx = (exRes.data || []).some(
          (m: { status?: string | null }) => !m.status || m.status === 'active'
        );
        const hasLegacy = (legacyAssignments[user.id]?.length ?? 0) > 0;
        setHasOrgOrExMembership(Boolean(hasOrg || hasEx || hasLegacy));
        setCheckedUserId(user.id);
      })
      .catch(() => {
        if (!cancelled) {
          setHasOrgOrExMembership(false);
          setCheckedUserId(user.id);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsOrganizerCheck, user]);

  const isCheckingMembership = Boolean(needsOrganizerCheck && user && checkedUserId !== user.id);

  if (loading || isCheckingMembership) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--color-bg, #F4F3EE)',
        }}
      >
        <div className="spinner" style={{ width: 36, height: 36, borderTopColor: 'var(--color-primary, #E9411B)' }} />
      </div>
    );
  }

  // If no session or if user is an anonymous visitor (from the public site)
  if (!user || user.is_anonymous) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && (!profile?.role || !allowedRoles.includes(profile.role))) {
    if (!(allowOrganizerAccess && hasOrgOrExMembership)) {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }
  }

  // If this route is restricted to admins/store_admins
  if (adminOnly && profile?.role !== 'admin' && profile?.role !== 'store_admin') {
    if (!(allowOrganizerAccess && hasOrgOrExMembership)) {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }
  }

  return <>{children}</>;
}
