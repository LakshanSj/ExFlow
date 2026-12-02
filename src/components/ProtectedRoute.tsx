import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase, type Profile } from '../lib/supabase';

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
  const [checkingMembership, setCheckingMembership] = useState(false);
  const [hasOrgOrExMembership, setHasOrgOrExMembership] = useState(false);

  useEffect(() => {
    if (!allowOrganizerAccess || !user || user.is_anonymous || profile?.role === 'admin') {
      setHasOrgOrExMembership(false);
      setCheckingMembership(false);
      return;
    }

    let cancelled = false;
    setCheckingMembership(true);
    Promise.all([
      supabase.from('organization_members').select('id').eq('user_id', user.id).limit(1),
      supabase.from('exhibition_members').select('id').eq('user_id', user.id).limit(1),
    ])
      .then(([orgRes, exRes]) => {
        if (cancelled) return;
        const hasAccess =
          (orgRes.data && orgRes.data.length > 0) ||
          (exRes.data && exRes.data.length > 0);
        setHasOrgOrExMembership(Boolean(hasAccess));
      })
      .catch(() => {
        if (!cancelled) setHasOrgOrExMembership(false);
      })
      .finally(() => {
        if (!cancelled) setCheckingMembership(false);
      });

    return () => {
      cancelled = true;
    };
  }, [allowOrganizerAccess, user, profile?.role]);

  if (loading || checkingMembership) {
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
