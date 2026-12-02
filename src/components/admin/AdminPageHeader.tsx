import type { ReactNode } from 'react';

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

/**
 * Consistent SaaS page header for all Admin Portal views.
 */
export function AdminPageHeader({ title, subtitle, badge, actions }: AdminPageHeaderProps) {
  return (
    <div className="admin-page-header">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <h1 className="admin-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="admin-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </div>
  );
}
