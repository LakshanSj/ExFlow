import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, CalendarDays, Map, Heart, User, Shield, Store } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useHasAdminAccess } from '../../hooks/useHasAdminAccess';
import { VisitorBottomNav } from './VisitorBottomNav';
import '../../styles/visitor-theme.css';

export interface VisitorShellProps {
  children: ReactNode;
  venueName?: string;
  logoUrl?: string;
}

/**
 * Shared mobile-first shell for visitor screens with compact desktop top bar
 * and mobile bottom navigation aligned with the editorial template system.
 */
export function VisitorShell({
  children,
  venueName = 'ExFlow',
  logoUrl,
}: VisitorShellProps) {
  const { pathname } = useLocation();
  const { user, profile } = useAuth();
  const hasAdminAccess = useHasAdminAccess();

  const desktopLinks = [
    { label: 'Discover', to: '/', icon: Compass, active: pathname === '/' },
    { label: 'Exhibitions', to: '/exhibitions', icon: CalendarDays, active: pathname.startsWith('/exhibitions') || pathname.startsWith('/e/') },
    { label: 'Map', to: '/map', icon: Map, active: pathname === '/map' },
    { label: 'Directory', to: '/stores', icon: Heart, active: pathname.startsWith('/stores') },
    ...(!user
      ? [{ label: 'Sign In', to: '/admin/login', icon: User, active: false, external: true }]
      : !hasAdminAccess
        ? [{ label: 'Profile', to: '/profile', icon: User, active: pathname === '/profile', external: false }]
        : []),
  ];

  return (
    <div className="visitor-shell">
      {/* Compact Desktop Top Navigation */}
      <header className="hidden lg:block sticky top-0 z-[1100] bg-[#F4F3EE]/95 backdrop-blur-md border-b border-[#D6D3CB]">
        <div className="visitor-container h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 no-underline text-[#111111]">
            {logoUrl && (
              <img src={logoUrl} alt={venueName} className="h-8 w-8 rounded-[6px] object-contain bg-white border border-[#D6D3CB] p-0.5" />
            )}
            <span className="text-[19px] font-extrabold tracking-tight">{venueName}</span>
            <span className="w-2 h-2 rounded-[2px] bg-[#E9411B]" aria-hidden="true" />
          </Link>

          <nav aria-label="Desktop visitor navigation" className="flex items-center gap-1">
            {desktopLinks.map((item) => {
              const Icon = item.icon;
              const cls = [
                'inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-[14px] font-medium no-underline transition-colors',
                item.active
                  ? 'bg-[#111111] text-white font-semibold'
                  : 'text-[#57534E] hover:bg-[#EAE8E1] hover:text-[#111111]',
              ].join(' ');
              if ('external' in item && item.external) {
                return (
                  <a key={item.to + item.label} href={item.to} className={cls}>
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </a>
                );
              }
              return (
                <Link
                  key={item.to + item.label}
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={cls}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            {profile?.role === 'store_admin' && (
              <Link
                to="/exhibitor"
                className="inline-flex items-center gap-1.5 ml-2 px-3 py-2 rounded-[8px] text-[13px] font-semibold bg-[#0F9D92]/12 text-[#0B7A71] no-underline hover:bg-[#0F9D92]/20 transition-colors"
              >
                <Store size={15} />
                <span>Exhibitor Portal</span>
              </Link>
            )}
            {hasAdminAccess && (
              <a
                href="/admin/"
                className="inline-flex items-center gap-1.5 ml-2 px-3 py-2 rounded-[8px] text-[13px] font-semibold bg-[#10233F] text-white no-underline hover:bg-[#172B4D] transition-colors"
              >
                <Shield size={15} />
                <span>Admin</span>
              </a>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main>{children}</main>

      {/* Mobile / Tablet Bottom Navigation */}
      <VisitorBottomNav />
    </div>
  );
}
