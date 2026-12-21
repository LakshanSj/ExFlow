import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, CalendarDays, Map, Heart, User, Shield } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useHasAdminAccess } from '../../hooks/useHasAdminAccess';

const FAVORITES_STORAGE_KEY = 'exhibition_selected_stalls_v1';

function readSavedCount(): number {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function VisitorBottomNav() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const hasAdminAccess = useHasAdminAccess();
  const [savedCount, setSavedCount] = useState<number>(() => readSavedCount());

  useEffect(() => {
    const sync = () => setSavedCount(readSavedCount());
    window.addEventListener('storage', sync);
    window.addEventListener('exnav:favorites-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('exnav:favorites-updated', sync);
    };
  }, []);

  const items = [
    {
      label: 'Discover',
      to: '/',
      icon: Compass,
      active: pathname === '/',
    },
    {
      label: 'Shows',
      to: '/exhibitions',
      icon: CalendarDays,
      active: pathname.startsWith('/exhibitions') || pathname.startsWith('/e/'),
    },
    {
      label: 'Map',
      to: '/map',
      icon: Map,
      active: pathname === '/map',
    },
    {
      label: 'Saved',
      to: '/stores',
      icon: Heart,
      active: pathname.startsWith('/stores'),
      badge: savedCount > 0 ? savedCount : undefined,
    },
    !user
      ? {
          label: 'Sign In',
          to: '/admin/login',
          icon: User,
          active: false,
          external: true,
        }
      : hasAdminAccess
        ? {
            label: 'Admin',
            to: '/admin/',
            icon: Shield,
            active: false,
            external: true,
          }
        : {
            label: 'Profile',
            to: '/profile',
            icon: User,
            active: pathname === '/profile',
            external: false,
          },
  ];

  return (
    <nav
      aria-label="Visitor navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-[1200] bg-white border-t border-[#111111]/15"
      style={{ paddingBottom: 'var(--safe-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const cls = [
            'relative flex flex-col items-center justify-center min-h-[56px] py-1.5 px-1 text-[11px] font-semibold no-underline transition-colors',
            item.active ? 'bg-[#111111] text-white' : 'text-[#57534E] hover:text-[#111111]',
          ].join(' ');
          const content = (
            <>
              <div className="relative flex items-center justify-center w-6 h-6">
                <Icon size={18} strokeWidth={item.active ? 2.25 : 1.9} />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-[4px] bg-[#E9411B] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className="mt-0.5 leading-tight">{item.label}</span>
            </>
          );
          if ('external' in item && item.external) {
            return (
              <a key={item.label} href={item.to} className={cls}>
                {content}
              </a>
            );
          }
          return (
            <Link
              key={item.label}
              to={item.to}
              aria-current={item.active ? 'page' : undefined}
              className={cls}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
