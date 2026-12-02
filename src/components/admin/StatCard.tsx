import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: ReactNode;
  iconBg?: string;
  loading?: boolean;
  hint?: string;
  unavailable?: boolean;
}

export function StatCard({
  label,
  value,
  icon,
  iconBg = 'rgba(37, 99, 235, 0.1)',
  loading = false,
  hint,
  unavailable = false,
}: StatCardProps) {
  return (
    <div className="stat-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span className="stat-card-label">{label}</span>
        <div
          className="stat-card-icon"
          style={{
            background: iconBg,
            width: 36,
            height: 36,
            borderRadius: '0.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </div>
      </div>
      {loading ? (
        <span className="skeleton" style={{ width: '4rem', height: '1.75rem' }} />
      ) : unavailable ? (
        <div className="stat-card-value" style={{ color: 'var(--admin-text-muted)', fontSize: '1.1rem' }}>
          Unavailable
        </div>
      ) : (
        <div className="stat-card-value">{value}</div>
      )}
      {hint && (
        <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>
          {hint}
        </div>
      )}
    </div>
  );
}
