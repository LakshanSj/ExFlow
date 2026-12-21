import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { ShieldAlert, Compass, Layers } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import type { ExhibitionPermission, PermissionAction } from '../../lib/supabase';

function GuardLoader() {
  return (
    <main className="admin-page">
      <div className="admin-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
        <div
          className="spinner"
          style={{
            width: 32,
            height: 32,
            margin: '0 auto 0.75rem',
            borderTopColor: 'var(--admin-primary)',
          }}
        />
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--admin-text-muted)' }}>
          Verifying access permissions...
        </p>
      </div>
    </main>
  );
}

function AccessDeniedCard({
  title,
  message,
  backTo = '/exhibition/dashboard',
  backLabel = 'Return to Exhibition Dashboard',
}: {
  title: string;
  message: string;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <main className="admin-page">
      <div
        className="admin-card"
        style={{
          padding: '2.5rem 1.5rem',
          maxWidth: '520px',
          margin: '2rem auto',
          textAlign: 'center',
        }}
      >
        <ShieldAlert size={30} color="#E9411B" style={{ margin: '0 auto 0.75rem' }} />
        <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.15rem', fontWeight: 800 }}>
          {title}
        </h2>
        <p style={{ margin: '0 0 1.15rem', fontSize: '0.86rem', color: 'var(--admin-text-muted)' }}>
          {message}
        </p>
        <Link to={backTo} className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
          {backLabel}
        </Link>
      </div>
    </main>
  );
}

/**
 * 1. RequireAuthentication
 * Ensures the user has a non-anonymous authenticated session.
 */
export function RequireAuthentication({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <GuardLoader />;
  if (!user || user.is_anonymous) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

/**
 * 2. RequireAdministrator
 * Restricts global platform & organization routes exclusively to global Administrators (role === 'admin').
 */
export function RequireAdministrator({ children }: { children: ReactNode }) {
  const { isAdministrator, loading } = useExhibition();
  if (loading && !isAdministrator) return <GuardLoader />;
  if (!isAdministrator) {
    return (
      <AccessDeniedCard
        title="Administrator Access Required"
        message="This section is restricted to global ExFlow Administrators."
      />
    );
  }
  return <>{children}</>;
}

/**
 * 3. RequireExhibitionMembership
 * Validates `:exhibitionId` route param (if present) or active `selectedExhibition`
 * against the user's authorized exhibitions. Prevents URL tampering.
 */
export function RequireExhibitionMembership({ children }: { children: ReactNode }) {
  const { exhibitionId } = useParams<{ exhibitionId?: string }>();
  const {
    exhibitions,
    selectedExhibition,
    selectedExhibitionId,
    selectExhibition,
    loading,
  } = useExhibition();

  const isAuthorizedParam =
    !exhibitionId || exhibitions.some((e) => e.id === exhibitionId);

  useEffect(() => {
    if (!loading && exhibitionId && isAuthorizedParam && exhibitionId !== selectedExhibitionId) {
      selectExhibition(exhibitionId);
    }
  }, [loading, exhibitionId, isAuthorizedParam, selectedExhibitionId, selectExhibition]);

  if (loading) return <GuardLoader />;

  if (exhibitionId && !isAuthorizedParam) {
    return (
      <AccessDeniedCard
        title="Access Denied"
        message="You do not have membership or permission to access this exhibition."
        backTo={exhibitions.length > 0 ? '/exhibition/dashboard' : '/login'}
        backLabel={exhibitions.length > 0 ? 'Go to Authorized Exhibition' : 'Sign In'}
      />
    );
  }

  if (!selectedExhibition) {
    return (
      <main className="admin-page">
        <div
          className="admin-card"
          style={{
            padding: '2.75rem 1.5rem',
            maxWidth: '580px',
            margin: '2rem auto',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.9rem',
          }}
        >
          <Compass size={28} color="#E9411B" />
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
            Select an Exhibition Workspace
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--admin-text-muted)' }}>
            Choose an authorized exhibition to continue.
          </p>
          {exhibitions.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) selectExhibition(e.target.value);
              }}
              className="admin-input"
              style={{ maxWidth: '340px' }}
              aria-label="Choose exhibition"
            >
              <option value="">-- Choose an exhibition --</option>
              {exhibitions.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          )}
          <Link to="/dashboard" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
            <Layers size={14} />
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}

/**
 * 4. RequireExhibitionAdmin
 * Requires global Administrator or Exhibition Admin (`exhibition_admin`) for the active exhibition.
 */
export function RequireExhibitionAdmin({ children }: { children: ReactNode }) {
  const { canManageSelected, selectedExhibition, loading } = useExhibition();
  if (loading) return <GuardLoader />;
  if (!canManageSelected) {
    return (
      <AccessDeniedCard
        title="Exhibition Admin Required"
        message={`Only an Administrator or Exhibition Admin can perform this action for ${selectedExhibition?.title || 'this exhibition'}.`}
      />
    );
  }
  return <>{children}</>;
}

/**
 * 5. RequirePermission
 * Enforces feature-level (and optional action-level) permission on the active exhibition.
 */
export function RequirePermission({
  permission,
  action,
  children,
}: {
  permission: ExhibitionPermission;
  action?: PermissionAction;
  children: ReactNode;
}) {
  const { hasPermission, selectedExhibition, loading } = useExhibition();
  if (loading) return <GuardLoader />;
  if (!hasPermission(permission, action)) {
    return (
      <AccessDeniedCard
        title="Permission Required"
        message={`Your role for ${selectedExhibition?.title || 'this exhibition'} does not include "${permission}"${action ? ` (${action})` : ''} access.`}
      />
    );
  }
  return <>{children}</>;
}
