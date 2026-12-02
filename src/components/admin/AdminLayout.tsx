import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  MapPin,
  LayoutDashboard,
  CalendarDays,
  Store,
  Tag,
  Navigation2,
  Megaphone,
  Users,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  BarChart3,
  ExternalLink,
  UserCheck,
  Coffee,
  PhoneCall,
  Building2,
  Settings,
  Compass,
  QrCode,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface NavItem {
  to: string;
  icon: ReactNode;
  label: string;
  external?: boolean;
}

interface NavGroup {
  section: string;
  items: NavItem[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    section: 'Overview',
    items: [
      { to: '/dashboard', icon: <LayoutDashboard size={17} />, label: 'Dashboard' },
    ],
  },
  {
    section: 'Event Management',
    items: [
      { to: '/events', icon: <CalendarDays size={17} />, label: 'Events' },
      { to: '/qr', icon: <QrCode size={17} />, label: 'Share & QR Center' },
      { to: '/stores', icon: <Store size={17} />, label: 'Exhibitors & Stalls' },
      { to: '/categories', icon: <Tag size={17} />, label: 'Categories' },
      { to: '/facilities', icon: <Coffee size={17} />, label: 'Facilities' },
      { to: '/announcements', icon: <Megaphone size={17} />, label: 'Announcements' },
    ],
  },
  {
    section: 'Venue Builder',
    items: [
      { to: '/blocks', icon: <Building2 size={17} />, label: 'Buildings & Floors' },
      { to: '/nodes', icon: <Navigation2 size={17} />, label: 'Map Editor & Nodes' },
    ],
  },
  {
    section: 'Live Operations',
    items: [
      { to: '/visitors', icon: <Users size={17} />, label: 'Live Visitors' },
      { to: '/emergency', icon: <PhoneCall size={17} />, label: 'Broadcast & Emergency' },
    ],
  },
  {
    section: 'Analytics',
    items: [
      { to: '/analytics', icon: <BarChart3 size={17} />, label: 'Insights & Heatmaps' },
    ],
  },
  {
    section: 'Platform',
    items: [
      { to: '/onboarding', icon: <Compass size={17} />, label: 'Venue Onboarding' },
      { to: '/users', icon: <UserCheck size={17} />, label: 'Team & Roles' },
      { to: '/dashboard#venue-settings', icon: <Settings size={17} />, label: 'Venue Settings' },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/events': 'Events & Exhibitions',
  '/exhibitions': 'Events & Exhibitions',
  '/stores': 'Exhibitors & Stalls',
  '/categories': 'Categories',
  '/facilities': 'Facilities',
  '/announcements': 'Announcements',
  '/blocks': 'Buildings & Floors',
  '/nodes': 'Venue Map Editor & Nodes',
  '/visitors': 'Live Visitors',
  '/emergency': 'Broadcast & Emergency',
  '/analytics': 'Analytics & Heatmaps',
  '/qr': 'Exhibition Share & QR Center',
  '/onboarding': 'Venue Onboarding Wizard',
  '/users': 'Team & Roles',
};

export function AdminLayout({ children }: { children: ReactNode }) {
  const { signOut, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const sidebarClass = [
    'admin-sidebar',
    collapsed ? 'collapsed' : '',
    mobileOpen ? 'open' : '',
  ].filter(Boolean).join(' ');

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'Organizer Portal';
  const roleLabel = profile?.role === 'store_admin' ? 'Exhibitor Admin' : 'Administrator';

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className={sidebarClass} aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <div className="admin-sidebar-logo">
            <MapPin size={17} color="#fff" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="admin-sidebar-brand">ExNav Organizer</div>
            {!collapsed && (
              <div style={{ fontSize: '0.68rem', color: '#98A2B3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Venue Control Platform
              </div>
            )}
          </div>
        </div>

        <nav className="admin-sidebar-nav">
          {profile?.role === 'store_admin' ? (
            <>
              <div className="admin-sidebar-section">Management</div>
              <NavLink
                to="/stores"
                className={({ isActive }) => `admin-nav-item${isActive ? ' active' : ''}`}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? 'My Store' : undefined}
              >
                <span className="nav-icon"><Store size={17} /></span>
                <span className="admin-nav-label">My Exhibitor Stall</span>
              </NavLink>
            </>
          ) : (
            ADMIN_NAV_GROUPS.map((group) => (
              <div key={group.section} style={{ marginBottom: '0.25rem' }}>
                {!collapsed && (
                  <div className="admin-sidebar-section">{group.section}</div>
                )}
                {group.items.map((item) =>
                  item.external ? (
                    <a
                      key={item.to}
                      href={item.to}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-nav-item"
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                    >
                      <span className="nav-icon">{item.icon}</span>
                      <span className="admin-nav-label" style={{ flex: 1 }}>{item.label}</span>
                      {!collapsed && <ExternalLink size={12} style={{ opacity: 0.6 }} />}
                    </a>
                  ) : (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/dashboard'}
                      className={({ isActive }) =>
                        `admin-nav-item${isActive && !item.to.includes('#') ? ' active' : ''}`
                      }
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                    >
                      <span className="nav-icon">{item.icon}</span>
                      <span className="admin-nav-label">{item.label}</span>
                    </NavLink>
                  )
                )}
              </div>
            ))
          )}
        </nav>

        <div className="admin-sidebar-footer">
          <button
            className="admin-nav-item"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            type="button"
          >
            <span className="nav-icon">
              <ChevronLeft
                size={17}
                style={{ transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
              />
            </span>
            <span className="admin-nav-label">Collapse</span>
          </button>

          <button
            className="admin-nav-item"
            onClick={handleSignOut}
            id="admin-sign-out"
            type="button"
            style={{ marginTop: '0.15rem', color: '#FDA29B' }}
          >
            <span className="nav-icon"><LogOut size={17} /></span>
            <span className="admin-nav-label">Sign Out</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="admin-sidebar-overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="admin-content">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <button
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              style={{ display: 'none' }}
              id="admin-mobile-menu-btn"
              type="button"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <span className="admin-topbar-title" style={{ color: 'var(--admin-text)', fontSize: '0.95rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentTitle}
              </span>
            </div>
            <style>{`
              @media (max-width: 768px) {
                #admin-mobile-menu-btn { display: inline-flex !important; }
              }
            `}</style>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <a
              href="/"
              className="btn btn-ghost btn-sm"
              id="admin-home-btn"
              title="Open Visitor Portal"
            >
              <ExternalLink size={14} />
              <span className="hidden sm:inline">Visitor Portal</span>
            </a>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingLeft: '0.65rem', borderLeft: '1px solid var(--admin-border)' }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '9999px',
                  background: 'var(--admin-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#fff',
                  flexShrink: 0,
                }}
              >
                {profile?.name?.[0]?.toUpperCase() ?? 'A'}
              </div>
              <div className="hidden sm:block" style={{ lineHeight: 1.25 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--admin-text)' }}>
                  {profile?.name ?? 'Admin'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--admin-text-muted)' }}>
                  {roleLabel}
                </div>
              </div>
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
