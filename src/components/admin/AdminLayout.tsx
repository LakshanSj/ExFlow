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
  ChevronDown,
  BarChart3,
  ExternalLink,
  UserCheck,
  Coffee,
  PhoneCall,
  Building2,
  Settings,
  Compass,
  QrCode,
  Plus,
  Layers,
  Clock,
  FileText,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import type { ExhibitionPermission } from '../../lib/supabase';
import {
  EXHIBITION_STATUS_META,
  getEffectiveExhibitionStatus,
  isExhibitionPubliclyVisible,
} from '../../utils/exhibitionPermissions';
import { getExhibitionPublicPath } from '../../utils/exhibitionSlug';

interface NavItem {
  to: string;
  icon: ReactNode;
  label: string;
  permission?: ExhibitionPermission;
  requiresOrgAdmin?: boolean;
}

interface NavGroup {
  id: string;
  section: string;
  exhibitionScoped?: boolean;
  items: NavItem[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    id: 'hub',
    section: 'Administrator Hub',
    items: [
      { to: '/dashboard', icon: <Layers size={17} />, label: 'All Exhibitions' },
      { to: '/create', icon: <Plus size={17} />, label: 'Create Exhibition' },
      { to: '/venues', icon: <Compass size={17} />, label: 'Venues & Maps', requiresOrgAdmin: true },
      { to: '/users', icon: <UserCheck size={17} />, label: 'Users & Roles', requiresOrgAdmin: true },
    ],
  },
  {
    id: 'overview',
    section: 'Overview',
    exhibitionScoped: true,
    items: [
      { to: '/exhibition/dashboard', icon: <LayoutDashboard size={17} />, label: 'Exhibition Dashboard', permission: 'overview' },
      { to: '/exhibition/details', icon: <FileText size={17} />, label: 'Exhibition Details', permission: 'overview' },
      { to: '/exhibition/schedule', icon: <Clock size={17} />, label: 'Schedule', permission: 'schedule' },
    ],
  },
  {
    id: 'events',
    section: 'Event Management',
    exhibitionScoped: true,
    items: [
      { to: '/stores', icon: <Store size={17} />, label: 'Exhibitors & Stalls', permission: 'exhibitors' },
      { to: '/categories', icon: <Tag size={17} />, label: 'Categories', permission: 'exhibitors' },
      { to: '/facilities', icon: <Coffee size={17} />, label: 'Facilities', permission: 'exhibitors' },
      { to: '/announcements', icon: <Megaphone size={17} />, label: 'Announcements', permission: 'announcements' },
    ],
  },
  {
    id: 'venue',
    section: 'Venue & Navigation',
    exhibitionScoped: true,
    items: [
      { to: '/blocks', icon: <Building2 size={17} />, label: 'Buildings & Floors', permission: 'map' },
      { to: '/nodes', icon: <Navigation2 size={17} />, label: 'Map Editor & Nodes', permission: 'map' },
    ],
  },
  {
    id: 'operations',
    section: 'Visitor Operations',
    exhibitionScoped: true,
    items: [
      { to: '/visitors', icon: <Users size={17} />, label: 'Live Visitors', permission: 'visitors' },
      { to: '/emergency', icon: <PhoneCall size={17} />, label: 'Broadcast & Emergency', permission: 'announcements' },
    ],
  },
  {
    id: 'distribution',
    section: 'Distribution',
    exhibitionScoped: true,
    items: [
      { to: '/qr', icon: <QrCode size={17} />, label: 'Share & QR Center', permission: 'qr' },
    ],
  },
  {
    id: 'analytics',
    section: 'Analytics',
    exhibitionScoped: true,
    items: [
      { to: '/analytics', icon: <BarChart3 size={17} />, label: 'Insights & Heatmaps', permission: 'analytics' },
    ],
  },
  {
    id: 'settings',
    section: 'Settings',
    exhibitionScoped: true,
    items: [
      { to: '/exhibition/settings', icon: <Settings size={17} />, label: 'Exhibition Settings', permission: 'settings' },
      { to: '/exhibition/team', icon: <UserCheck size={17} />, label: 'Exhibition Team', permission: 'team' },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Organizer Hub',
  '/create': 'Create Exhibition',
  '/venues': 'Venues & Physical Infrastructure',
  '/exhibition/dashboard': 'Exhibition Dashboard',
  '/exhibition/details': 'Exhibition Details',
  '/exhibition/schedule': 'Exhibition Schedule',
  '/exhibition/settings': 'Exhibition Settings',
  '/events': 'Exhibitions & Events',
  '/exhibitions': 'Exhibitions & Events',
  '/stores': 'Exhibitors & Stalls',
  '/categories': 'Categories',
  '/facilities': 'Facilities',
  '/announcements': 'Announcements',
  '/blocks': 'Buildings & Floors',
  '/nodes': 'Map Editor & Nodes',
  '/visitors': 'Live Visitors',
  '/emergency': 'Broadcast & Emergency',
  '/analytics': 'Insights & Heatmaps',
  '/qr': 'Share & QR Center',
  '/onboarding': 'Venue Onboarding Wizard',
  '/users': 'Exhibition Team & Permissions',
};

export function AdminLayout({ children }: { children: ReactNode }) {
  const { signOut, profile } = useAuth();
  const {
    exhibitions,
    selectedExhibitionId,
    selectedExhibition,
    selectExhibition,
    hasPermission,
    isAdministrator,
    canManageSelected,
    isExhibitionAdminOnly,
  } = useExhibition();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectExhibitionChange = (nextId: string) => {
    if (!nextId) {
      selectExhibition(null);
      navigate('/dashboard');
      return;
    }
    selectExhibition(nextId);
    if (location.pathname === '/dashboard' || location.pathname.startsWith('/create')) {
      navigate('/exhibition/dashboard');
    }
  };

  const sidebarClass = [
    'admin-sidebar',
    collapsed ? 'collapsed' : '',
    mobileOpen ? 'open' : '',
  ].filter(Boolean).join(' ');

  const currentTitle = location.pathname.startsWith('/create')
    ? 'Create Exhibition'
    : ROUTE_TITLES[location.pathname] ?? 'Organizer Portal';
  const roleLabel = isAdministrator
    ? 'Administrator'
    : canManageSelected
      ? 'Exhibition Admin'
      : 'Exhibition Staff';

  const selectedStatus = selectedExhibition
    ? EXHIBITION_STATUS_META[getEffectiveExhibitionStatus(selectedExhibition)]
    : null;

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className={sidebarClass} aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <div className="admin-sidebar-logo">
            <MapPin size={17} color="#fff" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="admin-sidebar-brand">ExFlow Organizer</div>
            {!collapsed && (
              <div style={{ fontSize: '0.68rem', color: '#98A2B3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Multi-Exhibition Platform
              </div>
            )}
          </div>
        </div>

        {/* Persistent Exhibition Selector (Exhibition Admin / Staff only) */}
        {!collapsed && !isAdministrator && (
          <div
            style={{
              padding: '0.75rem 0.85rem',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(255,255,255,0.03)',
            }}
          >
            <label
              htmlFor="sidebar-exhibition-selector"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.66rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#98A2B3',
                marginBottom: '0.35rem',
              }}
            >
              <span>{isExhibitionAdminOnly ? 'Assigned Exhibition' : 'Active Exhibition'}</span>
              {selectedStatus && (
                <span
                  style={{
                    fontSize: '0.62rem',
                    padding: '0.08rem 0.35rem',
                    borderRadius: '3px',
                    background: selectedStatus.bg,
                    color: selectedStatus.color,
                  }}
                >
                  {selectedStatus.label}
                </span>
              )}
            </label>
            <select
              id="sidebar-exhibition-selector"
              value={selectedExhibitionId || ''}
              disabled={isExhibitionAdminOnly && exhibitions.length <= 1}
              onChange={(e) => handleSelectExhibitionChange(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.6rem',
                borderRadius: '6px',
                background: '#1E2430',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.14)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: isExhibitionAdminOnly && exhibitions.length <= 1 ? 'default' : 'pointer',
              }}
            >
              {!isExhibitionAdminOnly && <option value="">All Exhibitions (Hub)</option>}
              {exhibitions.length === 0 && isExhibitionAdminOnly && (
                <option value="">No Exhibition Assigned</option>
              )}
              {exhibitions.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="admin-sidebar-nav">
          {ADMIN_NAV_GROUPS.map((group) => {
            if (isAdministrator && group.exhibitionScoped) {
              return null;
            }
            if (!isAdministrator && group.id === 'hub') {
              return null;
            }
            const visibleItems = group.items.filter((item) => {
              if (item.requiresOrgAdmin && !isAdministrator) return false;
              if (!isAdministrator && item.to === '/users') return false;
              if (item.permission && !hasPermission(item.permission)) {
                return false;
              }
              return true;
            });

            if (visibleItems.length === 0) return null;
            const isGroupCollapsed = Boolean(collapsedGroups[group.id]);

              return (
                <div key={group.id} style={{ marginBottom: '0.25rem' }}>
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="admin-sidebar-section"
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span>{group.section}</span>
                      <ChevronDown
                        size={12}
                        style={{
                          transform: isGroupCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                          transition: 'transform 0.15s ease',
                          opacity: 0.7,
                        }}
                      />
                    </button>
                  )}

                  {(!isGroupCollapsed || collapsed) &&
                    visibleItems.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/dashboard'}
                        className={({ isActive }) => `admin-nav-item${isActive ? ' active' : ''}`}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                      >
                        <span className="nav-icon">{item.icon}</span>
                        <span className="admin-nav-label">{item.label}</span>
                      </NavLink>
                    ))}
                </div>
              );
            })}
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
              {selectedExhibition && location.pathname !== '/dashboard' && (
                <>
                  {!isExhibitionAdminOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: 'var(--admin-text-muted)',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Hub
                      </button>
                      <span style={{ color: 'var(--admin-text-muted)', fontSize: '0.8rem' }}>/</span>
                    </>
                  )}
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#E9411B',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      maxWidth: '180px',
                    }}
                  >
                    {selectedExhibition.title}
                  </span>
                  <span style={{ color: 'var(--admin-text-muted)', fontSize: '0.8rem' }}>/</span>
                </>
              )}
              <span
                className="admin-topbar-title"
                style={{
                  color: 'var(--admin-text)',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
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
            {selectedExhibition && isExhibitionPubliclyVisible(selectedExhibition) && (
              <a
                href={getExhibitionPublicPath(selectedExhibition)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm"
                title={`Open public page for ${selectedExhibition.title}`}
              >
                <CalendarDays size={14} />
                <span className="hidden md:inline">Public Link</span>
              </a>
            )}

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
