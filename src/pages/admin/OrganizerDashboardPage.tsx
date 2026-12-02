import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Calendar,
  MapPin,
  Users,
  Activity,
  ArrowRight,
  ExternalLink,
  Layers,
  CheckCircle2,
  Clock,
  Archive,
  Building2,
  Store,
  Compass,
} from 'lucide-react';
import { supabase, type ExhibitionStatus } from '../../lib/supabase';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { StatCard } from '../../components/admin/StatCard';
import {
  EXHIBITION_STATUS_META,
  getEffectiveExhibitionStatus,
  isExhibitionPubliclyVisible,
  isExhibitionUpcoming,
} from '../../utils/exhibitionPermissions';
import { getExhibitionPublicPath } from '../../utils/exhibitionSlug';

type StatusFilter = 'default' | 'all' | ExhibitionStatus;
type SortOption = 'newest' | 'start_date' | 'visitors' | 'title';

interface RecentActivityRow {
  id: string;
  exhibition_id: string | null;
  exhibitionTitle: string;
  event_type: string;
  target_name: string;
  created_at: string;
}

export function OrganizerDashboardPage() {
  const navigate = useNavigate();
  const {
    exhibitions,
    venues,
    activeOrg,
    loading: contextLoading,
    schemaReady,
    selectExhibition,
    isOrgAdmin,
  } = useExhibition();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('default');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [visitorCountsByEx, setVisitorCountsByEx] = useState<Record<string, number>>({});
  const [storeCountsByEx, setStoreCountsByEx] = useState<Record<string, number>>({});
  const [totalUniqueVisitors, setTotalUniqueVisitors] = useState<number>(0);
  const [recentActivity, setRecentActivity] = useState<RecentActivityRow[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadMetrics() {
      if (exhibitions.length === 0) {
        setVisitorCountsByEx({});
        setStoreCountsByEx({});
        setTotalUniqueVisitors(0);
        setRecentActivity([]);
        setStatsLoading(false);
        return;
      }

      setStatsLoading(true);
      try {
        const exIds = exhibitions.map((e) => e.id);
        const exTitleMap = new Map(exhibitions.map((e) => [e.id, e.title]));

        const [storesRes, analyticsRes, locationsRes, profilesRes] = await Promise.all([
          supabase.from('stores').select('id, exhibition_id').in('exhibition_id', exIds),
          supabase
            .from('analytics_events')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(300),
          supabase
            .from('visitor_locations')
            .select('*'),
          supabase
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'visitor'),
        ]);

        if (cancelled) return;

        // Store counts per exhibition
        const sCounts: Record<string, number> = {};
        for (const row of storesRes.data || []) {
          if (row.exhibition_id) {
            sCounts[row.exhibition_id] = (sCounts[row.exhibition_id] || 0) + 1;
          }
        }
        setStoreCountsByEx(sCounts);

        // Visitor / engagement counts per exhibition
        const vSets: Record<string, Set<string>> = {};
        const globalVisitors = new Set<string>();

        const locRows = (locationsRes.data || []) as Array<{ id: string; exhibition_id?: string | null; user_id: string | null; session_id: string | null }>;
        for (const loc of locRows) {
          const key = loc.user_id || loc.session_id || loc.id;
          globalVisitors.add(key);
          if (loc.exhibition_id && exTitleMap.has(loc.exhibition_id)) {
            if (!vSets[loc.exhibition_id]) vSets[loc.exhibition_id] = new Set();
            vSets[loc.exhibition_id].add(key);
          }
        }

        const activityRows: RecentActivityRow[] = [];
        const evRows = (analyticsRes.data || []) as Array<{ id: string; exhibition_id?: string | null; event_type: string; target_name: string; user_id: string | null; created_at: string }>;
        for (const ev of evRows) {
          if (ev.exhibition_id && exTitleMap.has(ev.exhibition_id)) {
            const vKey = ev.user_id || ev.id;
            if (!vSets[ev.exhibition_id]) vSets[ev.exhibition_id] = new Set();
            vSets[ev.exhibition_id].add(vKey);
            globalVisitors.add(vKey);
          }
          if (activityRows.length < 8) {
            activityRows.push({
              id: ev.id,
              exhibition_id: ev.exhibition_id ?? null,
              exhibitionTitle: ev.exhibition_id
                ? exTitleMap.get(ev.exhibition_id) || 'Exhibition'
                : 'Platform',
              event_type: ev.event_type,
              target_name: ev.target_name,
              created_at: ev.created_at,
            });
          }
        }

        const vCounts: Record<string, number> = {};
        for (const id of exIds) {
          vCounts[id] = vSets[id]?.size || 0;
        }
        setVisitorCountsByEx(vCounts);
        setTotalUniqueVisitors(Math.max(globalVisitors.size, profilesRes.count || 0));
        setRecentActivity(activityRows);
      } catch (err) {
        console.error('Error loading organizer dashboard metrics:', err);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }

    if (!contextLoading) {
      loadMetrics();
    }

    return () => {
      cancelled = true;
    };
  }, [exhibitions, contextLoading, schemaReady]);

  // Summary metrics
  const summary = useMemo(() => {
    const now = new Date();
    let upcoming = 0;
    let active = 0;
    let completed = 0;
    let archived = 0;

    for (const ex of exhibitions) {
      const status = getEffectiveExhibitionStatus(ex);
      if (status === 'active') active++;
      else if (status === 'completed') completed++;
      else if (status === 'archived') archived++;
      if (isExhibitionUpcoming(ex, now)) upcoming++;
    }

    return {
      total: exhibitions.length,
      upcoming,
      active,
      completed,
      archived,
    };
  }, [exhibitions]);

  const venueNameMap = useMemo(
    () => new Map(venues.map((v) => [v.id, v])),
    [venues]
  );

  // Filter & sort exhibition cards
  const filteredExhibitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = exhibitions.filter((ex) => {
      const status = getEffectiveExhibitionStatus(ex);
      if (statusFilter === 'default' && status === 'archived') return false;
      if (statusFilter !== 'default' && statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }

      if (q) {
        const venue = ex.venue_id ? venueNameMap.get(ex.venue_id) : null;
        const haystack = [ex.title, ex.location, ex.description, venue?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'visitors') {
        return (visitorCountsByEx[b.id] || 0) - (visitorCountsByEx[a.id] || 0);
      }
      if (sortBy === 'start_date') {
        const da = a.start_date ? new Date(a.start_date).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.start_date ? new Date(b.start_date).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [exhibitions, statusFilter, searchQuery, sortBy, venueNameMap, visitorCountsByEx]);

  const handleManageExhibition = (exId: string) => {
    selectExhibition(exId);
    navigate('/exhibition/dashboard');
  };

  const handleResumeDraft = (exId: string) => {
    selectExhibition(exId);
    navigate(`/create/${exId}`);
  };

  const formatDateRange = (start?: string | null, end?: string | null) => {
    if (!start && !end) return 'Dates TBA';
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
    return fmt((start || end)!);
  };

  const loading = contextLoading || statsLoading;

  return (
    <main className="admin-page">
      <AdminPageHeader
        title={activeOrg ? `${activeOrg.name} — Organizer Hub` : 'Organizer Hub'}
        subtitle="Create, publish, and monitor all exhibitions managed by your organization from one workspace."
        actions={
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {isOrgAdmin && (
              <Link to="/venues" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                <Building2 size={15} />
                Venues ({venues.length})
              </Link>
            )}
            <Link to="/create" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
              <Plus size={15} />
              Create Exhibition
            </Link>
          </div>
        }
      />

      {/* Organizer KPI Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '1rem',
          marginBottom: '1.75rem',
        }}
      >
        <StatCard
          label="Total Exhibitions"
          value={summary.total}
          icon={<Layers size={18} color="#111111" />}
          iconBg="#F4F3EE"
          hint={`${summary.archived} archived`}
          loading={loading}
        />
        <StatCard
          label="Active Now"
          value={summary.active}
          icon={<Activity size={18} color="#E9411B" />}
          iconBg="#FFF1EE"
          hint="Live operations"
          loading={loading}
        />
        <StatCard
          label="Upcoming"
          value={summary.upcoming}
          icon={<Clock size={18} color="#0F9D92" />}
          iconBg="#ECFDF5"
          hint="Scheduled or draft"
          loading={loading}
        />
        <StatCard
          label="Completed"
          value={summary.completed}
          icon={<CheckCircle2 size={18} color="#16A34A" />}
          iconBg="#F0FDF4"
          hint="Analytics retained"
          loading={loading}
        />
        <StatCard
          label="Total Visitors"
          value={totalUniqueVisitors}
          icon={<Users size={18} color="#111111" />}
          iconBg="#F4F3EE"
          hint="Across all exhibitions"
          loading={loading}
        />
      </div>

      {/* Filter & Search Toolbar */}
      <section
        className="admin-card"
        style={{
          padding: '1rem 1.25rem',
          marginBottom: '1.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.85rem',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '380px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '0.75rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--admin-text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exhibitions by name, venue, or location..."
            className="admin-input"
            style={{ paddingLeft: '2.25rem', width: '100%' }}
            aria-label="Search exhibitions"
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          {(
            [
              { id: 'default', label: 'Current' },
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Draft' },
              { id: 'completed', label: 'Completed' },
              { id: 'archived', label: 'Archived' },
            ] as const
          ).map((tab) => {
            const selected = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={selected ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                style={{
                  borderRadius: '6px',
                  fontWeight: 600,
                }}
              >
                {tab.label}
              </button>
            );
          })}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="admin-input"
            style={{ width: 'auto', minWidth: '140px', padding: '0.38rem 0.65rem', fontSize: '0.8rem' }}
            aria-label="Sort exhibitions"
          >
            <option value="newest">Sort: Newest</option>
            <option value="start_date">Sort: Start Date</option>
            <option value="visitors">Sort: Visitors</option>
            <option value="title">Sort: Name (A–Z)</option>
          </select>
        </div>
      </section>

      {/* Main Content Grid: Exhibition Cards + Recent Activity */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 320px',
          gap: '1.5rem',
          alignItems: 'start',
        }}
        className="organizer-hub-grid"
      >
        <style>{`
          @media (max-width: 1120px) {
            .organizer-hub-grid {
              grid-template-columns: 1fr !important;
            }
          }
        `}</style>

        {/* Exhibitions Card Grid */}
        <section aria-label="Exhibitions">
          {loading ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                gap: '1.15rem',
              }}
            >
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="admin-card"
                  style={{ height: 310, opacity: 0.55 }}
                />
              ))}
            </div>
          ) : filteredExhibitions.length === 0 ? (
            <div
              className="admin-card"
              style={{
                padding: '3rem 1.5rem',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.85rem',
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
                  color: '#111111',
                }}
              >
                <Compass size={24} />
              </div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#111111' }}>
                {exhibitions.length === 0
                  ? 'No exhibitions created yet'
                  : 'No exhibitions match your filters'}
              </h2>
              <p style={{ margin: 0, maxWidth: '42ch', fontSize: '0.88rem', color: 'var(--admin-text-muted)' }}>
                {exhibitions.length === 0
                  ? 'Launch your first exhibition with the 4-step wizard — select a reusable venue, configure booths, and publish a QR code.'
                  : 'Try clearing your search query or switching the status filter (including Archived).'}
              </p>
              <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.35rem' }}>
                {searchQuery || statusFilter !== 'default' ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('default');
                    }}
                  >
                    Reset Filters
                  </button>
                ) : null}
                <Link to="/create" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                  <Plus size={15} />
                  Create Exhibition
                </Link>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))',
                gap: '1.15rem',
              }}
            >
              {filteredExhibitions.map((ex) => {
                const status = getEffectiveExhibitionStatus(ex);
                const statusMeta = EXHIBITION_STATUS_META[status];
                const venue = ex.venue_id ? venueNameMap.get(ex.venue_id) : null;
                const visitorCount = visitorCountsByEx[ex.id] || 0;
                const storeCount = storeCountsByEx[ex.id] || 0;
                const isPublic = isExhibitionPubliclyVisible(ex);

                return (
                  <article
                    key={ex.id}
                    className="admin-card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                      border: '1px solid #D6D3CB',
                      background: '#FFFFFF',
                    }}
                  >
                    {/* Cover Image / Editorial Header */}
                    <div
                      style={{
                        height: 136,
                        background: '#111111',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                    >
                      {ex.image_url ? (
                        <img
                          src={ex.image_url}
                          alt={ex.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: '#F4F3EE',
                            borderBottom: '1px solid #D6D3CB',
                            color: '#111111',
                          }}
                        >
                          <div style={{ textAlign: 'center' }}>
                            <div
                              style={{
                                width: 32,
                                height: 4,
                                background: ex.brand_color || '#E9411B',
                                margin: '0 auto 0.5rem',
                              }}
                            />
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#57534E' }}>
                              ExFlow Exhibition
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Status Pill */}
                      <span
                        style={{
                          position: 'absolute',
                          top: '0.65rem',
                          right: '0.65rem',
                          padding: '0.2rem 0.55rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          borderRadius: '4px',
                          background: statusMeta.bg,
                          color: statusMeta.color,
                          border: `1px solid ${statusMeta.border}`,
                        }}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    {/* Card Body */}
                    <div style={{ padding: '1.1rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      <div>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: '1.05rem',
                            fontWeight: 800,
                            color: '#111111',
                            letterSpacing: '-0.02em',
                            lineHeight: 1.25,
                          }}
                        >
                          {ex.title}
                        </h3>
                        {ex.description && (
                          <p
                            style={{
                              margin: '0.3rem 0 0',
                              fontSize: '0.8rem',
                              color: '#57534E',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {ex.description}
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.78rem', color: '#57534E', marginTop: 'auto' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <MapPin size={13} style={{ flexShrink: 0, color: '#E9411B' }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {venue ? `${venue.name}${venue.location ? ` · ${venue.location}` : ''}` : (ex.location || 'Venue TBA')}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Calendar size={13} style={{ flexShrink: 0 }} />
                          <span>{formatDateRange(ex.start_date, ex.end_date)}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', paddingTop: '0.25rem' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: '#111111' }}>
                            <Users size={13} />
                            {visitorCount} visitors
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: '#111111' }}>
                            <Store size={13} />
                            {storeCount} stalls
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      style={{
                        padding: '0.85rem 1.1rem',
                        borderTop: '1px solid #EAE7E0',
                        background: '#FAF9F6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleManageExhibition(ex.id)}
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, justifyContent: 'center' }}
                      >
                        <span>Manage Exhibition</span>
                        <ArrowRight size={14} />
                      </button>

                      {status === 'draft' ? (
                        <button
                          type="button"
                          onClick={() => handleResumeDraft(ex.id)}
                          className="btn btn-ghost btn-sm"
                          title="Resume Draft Setup"
                        >
                          Resume
                        </button>
                      ) : isPublic ? (
                        <a
                          href={getExhibitionPublicPath(ex)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm btn-icon"
                          title="Open Public Exhibition Page"
                          aria-label={`Open public page for ${ex.title}`}
                        >
                          <ExternalLink size={14} />
                        </a>
                      ) : (
                        <span
                          className="btn btn-ghost btn-sm btn-icon"
                          title="Archived / Completed"
                          style={{ opacity: 0.55, cursor: 'default' }}
                        >
                          <Archive size={14} />
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Recent Exhibition Activity */}
        <aside className="admin-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#111111' }}>
              Recent Exhibition Activity
            </h2>
            <Activity size={16} color="#E9411B" />
          </div>

          {recentActivity.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
              Visitor views, route lookups, and live activity across your exhibitions will appear here.
            </p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  style={{
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid #EAE7E0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#E9411B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {item.exhibitionTitle}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--admin-text-muted)' }}>
                      {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111111' }}>
                    {item.target_name}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>
                    {item.event_type.replace(/_/g, ' ')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
