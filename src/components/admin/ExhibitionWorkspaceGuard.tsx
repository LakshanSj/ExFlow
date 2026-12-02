import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Plus, Layers, ShieldAlert } from 'lucide-react';
import { useExhibition } from '../../contexts/ExhibitionContext';
import type { ExhibitionPermission } from '../../lib/supabase';

interface ExhibitionWorkspaceGuardProps {
  children: ReactNode;
  permission?: ExhibitionPermission;
}

export function ExhibitionWorkspaceGuard({
  children,
  permission,
}: ExhibitionWorkspaceGuardProps) {
  const {
    exhibitions,
    selectedExhibition,
    selectExhibition,
    loading,
    hasPermission,
  } = useExhibition();

  if (loading) {
    return (
      <main className="admin-page">
        <div className="admin-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <div
            className="spinner"
            style={{ width: 32, height: 32, margin: '0 auto 0.75rem', borderTopColor: 'var(--admin-primary)' }}
          />
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--admin-text-muted)' }}>
            Loading exhibition workspace...
          </p>
        </div>
      </main>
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
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '10px',
              background: '#F4F3EE',
              border: '1px solid #D6D3CB',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Compass size={24} color="#E9411B" />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#111111' }}>
            Select an Exhibition Workspace
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--admin-text-muted)', maxWidth: '44ch' }}>
            Choose an exhibition to view and manage its isolated exhibitors, schedule, floor map, live visitors, and analytics.
          </p>

          {exhibitions.length > 0 && (
            <div style={{ width: '100%', maxWidth: '340px', marginTop: '0.25rem' }}>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) selectExhibition(e.target.value);
                }}
                className="admin-input"
                aria-label="Choose exhibition to manage"
              >
                <option value="">-- Choose an exhibition --</option>
                {exhibitions.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
            <Link to="/dashboard" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
              <Layers size={14} />
              Back to Organizer Hub
            </Link>
            <Link to="/create" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
              <Plus size={14} />
              Create Exhibition
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (permission && !hasPermission(permission)) {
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
          <ShieldAlert size={28} color="#E9411B" style={{ margin: '0 auto 0.75rem' }} />
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem', fontWeight: 800 }}>
            Permission Required
          </h2>
          <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: 'var(--admin-text-muted)' }}>
            Your role for <strong>{selectedExhibition.title}</strong> does not include access to this section.
          </p>
          <Link to="/exhibition/dashboard" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
            Return to Exhibition Dashboard
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
