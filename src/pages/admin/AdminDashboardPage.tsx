import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Store,
  Megaphone,
  Users,
  Radio,
  Navigation2,
  BarChart3,
  PhoneCall,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { StatCard } from '../../components/admin/StatCard';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { useRealtimeOnlineCount } from '../../services/presenceService';
import { useVisitorStats } from '../../services/visitorStatsService';
import { useExhibition } from '../../contexts/ExhibitionContext';

interface DashboardStats {
  registeredCount: number;
  anonymousCount: number;
  eventsCount: number;
  storesCount: number;
  announcementsCount: number;
  engagementCount: number | null;
}

interface ActiveExhibitionSummary {
  id: string;
  title: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
}

interface PopularDestination {
  name: string;
  count: number;
}

export function AdminDashboardPage() {
  const { selectedExhibitionId, hasPermission } = useExhibition();
  const [stats, setStats] = useState<DashboardStats>({
    registeredCount: 0,
    anonymousCount: 0,
    eventsCount: 0,
    storesCount: 0,
    announcementsCount: 0,
    engagementCount: null,
  });
  const [loading, setLoading] = useState(true);
  const [activeEvent, setActiveEvent] = useState<ActiveExhibitionSummary | null>(null);
  const [popularDestinations, setPopularDestinations] = useState<PopularDestination[]>([]);
  const [emergencyAlertCount, setEmergencyAlertCount] = useState(0);

  const { realtimeCount } = useRealtimeOnlineCount(selectedExhibitionId ?? null);
  const { stats: visitorStats, loading: visitorStatsLoading } = useVisitorStats(selectedExhibitionId);

  useEffect(() => {
    async function loadDashboardData() {
      if (!selectedExhibitionId) {
        setStats({
          registeredCount: 0,
          anonymousCount: 0,
          eventsCount: 0,
          storesCount: 0,
          announcementsCount: 0,
          engagementCount: 0,
        });
        setEmergencyAlertCount(0);
        setActiveEvent(null);
        setPopularDestinations([]);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        try {
          await supabase.rpc('delete_expired_anonymous_profiles');
        } catch {
          // Optional cleanup RPC
        }

        const [
          registeredRes,
          anonymousRes,
          eventsRes,
          storesRes,
          announcementsRes,
          emergencyRes,
          engagementRes,
          featuredEventRes,
        ] = await Promise.all([
          supabase
            .from('visitor_locations')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId)
            .not('user_id', 'is', null),
          supabase
            .from('visitor_locations')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId)
            .is('user_id', null),
          supabase
            .from('exhibition_events')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId),
          supabase
            .from('stores')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId),
          supabase
            .from('announcements')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId)
            .in('type', ['info', 'warning', 'emergency']),
          supabase
            .from('announcements')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId)
            .eq('type', 'emergency')
            .eq('is_active', true),
          supabase
            .from('analytics_events')
            .select('id', { count: 'exact', head: true })
            .eq('exhibition_id', selectedExhibitionId),
          supabase
            .from('exhibitions')
            .select('id, title, location, start_date, end_date')
            .eq('id', selectedExhibitionId)
            .limit(1),
        ]);

        setStats({
          registeredCount: registeredRes.count ?? 0,
          anonymousCount: anonymousRes.count ?? 0,
          eventsCount: eventsRes.count ?? 0,
          storesCount: storesRes.count ?? 0,
          announcementsCount: announcementsRes.count ?? 0,
          engagementCount: engagementRes.error ? null : (engagementRes.count ?? 0),
        });
        setEmergencyAlertCount(emergencyRes.count ?? 0);
        if (featuredEventRes.data && featuredEventRes.data.length > 0) {
          setActiveEvent(featuredEventRes.data[0]);
        } else {
          setActiveEvent(null);
        }

        const popularRes = await supabase
          .from('analytics_events')
          .select('target_name, event_type')
          .eq('exhibition_id', selectedExhibitionId)
          .in('event_type', ['store_view', 'route_calculation'])
          .order('created_at', { ascending: false })
          .limit(250);

        if (popularRes.data) {
          const counts = new Map<string, number>();
          popularRes.data.forEach((ev) => {
            if (ev.target_name) {
              counts.set(ev.target_name, (counts.get(ev.target_name) ?? 0) + 1);
            }
          });
          setPopularDestinations(
            Array.from(counts.entries())
              .map(([name, count]) => ({ name, count }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 5)
          );
        } else {
          setPopularDestinations([]);
        }
      } catch (err) {
        console.error('Error loading dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [selectedExhibitionId]);

  return (
    <main className="admin-page">
      <AdminPageHeader
        title="Organizer Dashboard"
        subtitle={
          activeEvent
            ? `${activeEvent.title}${activeEvent.location ? ` · ${activeEvent.location}` : ''}`
            : 'Real-time venue operations, visitor presence, and navigation configuration'
        }
        badge={
          emergencyAlertCount > 0 ? (
            <span className="admin-badge admin-badge-red">
              <AlertTriangle size={12} /> {emergencyAlertCount} Active Emergency
            </span>
          ) : (
            <span className="admin-badge admin-badge-green">
              <CheckCircle2 size={12} /> System Operational
            </span>
          )
        }
        actions={
          <>
            {hasPermission('map') && (
              <Link to="/nodes" className="btn btn-ghost btn-sm">
                <Navigation2 size={14} /> Map Editor
              </Link>
            )}
            {hasPermission('exhibitors') && (
              <Link to="/stores" className="btn btn-primary btn-sm">
                <Store size={14} /> Manage Exhibitors
              </Link>
            )}
          </>
        }
      />

      {/* KPI Grid */}
      <section className="stat-cards-grid">
        <StatCard
          label="Active Visitors Online"
          value={realtimeCount}
          icon={<Radio size={18} color="#0F766E" />}
          iconBg="rgba(20, 184, 166, 0.14)"
          hint="Live Supabase Realtime presence"
        />
        <StatCard
          label="Total Visitors (Today / All-Time)"
          value={visitorStatsLoading ? '—' : `${visitorStats.today_count} / ${visitorStats.all_time_count}`}
          icon={<Users size={18} color="#2563EB" />}
          iconBg="rgba(37, 99, 235, 0.1)"
          loading={visitorStatsLoading}
          hint={`${stats.registeredCount} registered · ${stats.anonymousCount} anonymous`}
        />
        <StatCard
          label="Exhibitors & Stalls"
          value={stats.storesCount}
          icon={<Store size={18} color="#2563EB" />}
          iconBg="rgba(37, 99, 235, 0.1)"
          loading={loading}
          hint={`${stats.eventsCount} scheduled events`}
        />
        <StatCard
          label="Destination Engagement"
          value={stats.engagementCount ?? 0}
          unavailable={stats.engagementCount === null && !loading}
          icon={<TrendingUp size={18} color="#0F766E" />}
          iconBg="rgba(20, 184, 166, 0.14)"
          loading={loading}
          hint="Total logged views & routes"
        />
        <StatCard
          label="Broadcasts & Alerts"
          value={stats.announcementsCount}
          icon={<Megaphone size={18} color="#B45309" />}
          iconBg="rgba(245, 158, 11, 0.14)"
          loading={loading}
          hint={emergencyAlertCount > 0 ? `${emergencyAlertCount} active emergency` : 'No active emergencies'}
        />
      </section>

      {/* Quick Actions */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
        {[
          { to: '/events', label: 'Manage Events', desc: 'Schedules & featured expos', icon: <CalendarDays size={16} color="#2563EB" />, perm: 'schedule' as const },
          { to: '/announcements', label: 'Publish Alert', desc: 'Send visitor notification', icon: <Megaphone size={16} color="#B45309" />, perm: 'announcements' as const },
          { to: '/emergency', label: 'Emergency & Streams', desc: 'Contacts & live video links', icon: <PhoneCall size={16} color="#BE123C" />, perm: 'announcements' as const },
          { to: '/analytics', label: 'Traffic & Heatmaps', desc: 'View crowd & route insights', icon: <BarChart3 size={16} color="#0F766E" />, perm: 'analytics' as const },
        ].filter((q) => hasPermission(q.perm)).map((q) => (
          <Link
            key={q.to}
            to={q.to}
            className="admin-card"
            style={{
              padding: '0.9rem 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              textDecoration: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: 34, height: 34, borderRadius: '0.5rem', background: 'var(--admin-surface-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {q.icon}
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--admin-text)' }}>{q.label}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>{q.desc}</div>
              </div>
            </div>
            <ArrowRight size={15} color="#94A3B8" />
          </Link>
        ))}
      </section>

      {/* Popular Destinations + Recent Activity */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="admin-card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--admin-text)' }}>
              Popular Destinations
            </h2>
            <Link to="/analytics" style={{ fontSize: '0.78rem', color: 'var(--admin-primary)', fontWeight: 600, textDecoration: 'none' }}>
              Full Analytics
            </Link>
          </div>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {[1, 2, 3].map((i) => <span key={i} className="skeleton" style={{ width: '100%', height: '1.6rem' }} />)}
            </div>
          ) : popularDestinations.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
              No destination engagement events recorded yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {popularDestinations.map((item, idx) => (
                <div key={item.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--admin-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                    <span className="admin-badge admin-badge-slate">#{idx + 1}</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--admin-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.name}
                    </span>
                  </div>
                  <span className="admin-badge admin-badge-blue">{item.count} events</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
