import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Store,
  Megaphone,
  Users,
  Activity,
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
import { VenueSettingsPanel, type SlotRow } from '../../components/admin/VenueSettingsPanel';
import { fetchLiveCounterConfig, saveLiveCounterConfig } from '../../services/appSettingsService';
import { useRealtimeOnlineCount } from '../../services/presenceService';
import { useVisitorStats } from '../../services/visitorStatsService';
import { useExhibition } from '../../contexts/ExhibitionContext';

interface DashboardStats {
  registeredCount: number;
  anonymousCount: number;
  exhibitionsCount: number;
  storesCount: number;
  announcementsCount: number;
  engagementCount: number | null;
}

interface ActivityItem {
  id: string;
  type: 'visitor_location' | 'announcement';
  title: string;
  subtitle: string;
  time: string;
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
  const { selectedExhibitionId, schemaReady } = useExhibition();
  const [stats, setStats] = useState<DashboardStats>({
    registeredCount: 0,
    anonymousCount: 0,
    exhibitionsCount: 0,
    storesCount: 0,
    announcementsCount: 0,
    engagementCount: null,
  });
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [activeEvent, setActiveEvent] = useState<ActiveExhibitionSummary | null>(null);
  const [popularDestinations, setPopularDestinations] = useState<PopularDestination[]>([]);
  const [emergencyAlertCount, setEmergencyAlertCount] = useState(0);

  // Settings states
  const [entranceLat, setEntranceLat] = useState('6.535472');
  const [entranceLng, setEntranceLng] = useState('80.401000');
  const [entranceThreshold, setEntranceThreshold] = useState('20');

  const [exitGateNodeId, setExitGateNodeId] = useState<string>('');
  const [exitLat, setExitLat] = useState('6.53586');
  const [exitLng, setExitLng] = useState('80.40035');
  const [exitGateLabel, setExitGateLabel] = useState('Main Exit Gate');
  const [availableNodes, setAvailableNodes] = useState<Array<{ id: string; label: string; floor?: string; type?: string; latitude: number; longitude: number }>>([]);

  const [premisesLat, setPremisesLat] = useState('6.535472');
  const [premisesLng, setPremisesLng] = useState('80.401000');
  const [premisesRadius, setPremisesRadius] = useState('150');
  const [schoolBoundaryEnabled, setSchoolBoundaryEnabled] = useState(true);
  const [allowBoundaryBypass, setAllowBoundaryBypass] = useState(true);
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');

  const { realtimeCount } = useRealtimeOnlineCount();

  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [liveSlots, setLiveSlots] = useState<SlotRow[]>([
    { id: 'slot-1', label: 'Morning Opening', start_time: '09:00', end_time: '11:00', count: '80', interval: '30' },
    { id: 'slot-2', label: 'Late Morning', start_time: '11:00', end_time: '13:00', count: '200', interval: '20' },
    { id: 'slot-3', label: 'Afternoon Peak', start_time: '13:00', end_time: '16:00', count: '260', interval: '15' },
    { id: 'slot-4', label: 'Late Afternoon', start_time: '16:00', end_time: '19:00', count: '190', interval: '20' },
    { id: 'slot-5', label: 'Evening Wind-down', start_time: '19:00', end_time: '21:00', count: '110', interval: '30' },
  ]);
  const [liveOutsideCount, setLiveOutsideCount] = useState('0');
  const [liveCounterSaving, setLiveCounterSaving] = useState(false);

  const { stats: visitorStats, loading: visitorStatsLoading, saveStats: saveVisitorStatsData } = useVisitorStats();
  const [dayUserCountInput, setDayUserCountInput] = useState<string>('');
  const [allTimeUserCountInput, setAllTimeUserCountInput] = useState<string>('');
  const [visitorStatsSaving, setVisitorStatsSaving] = useState(false);

  useEffect(() => {
    if (visitorStats) {
      setDayUserCountInput(String(visitorStats.today_count));
      setAllTimeUserCountInput(String(visitorStats.all_time_count));
    }
  }, [visitorStats.today_count, visitorStats.all_time_count]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleSaveVisitorStats = async (e: React.FormEvent) => {
    e.preventDefault();
    setVisitorStatsSaving(true);
    try {
      const todayCount = Math.max(0, parseInt(dayUserCountInput, 10) || 0);
      const allTimeCount = Math.max(0, parseInt(allTimeUserCountInput, 10) || 0);
      await saveVisitorStatsData({
        today_date: visitorStats.today_date,
        today_count: todayCount,
        all_time_count: allTimeCount,
      });
      showToast('Total visitor counts updated.');
    } catch (err) {
      console.error('Error saving visitor stats:', err);
      alert('Failed to save visitor counts.');
    } finally {
      setVisitorStatsSaving(false);
    }
  };

  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);

        try {
          await supabase.rpc('delete_expired_anonymous_profiles');
        } catch {
          // Optional cleanup RPC
        }

        const storesCountQ = selectedExhibitionId
          ? supabase.from('stores').select('id', { count: 'exact', head: true }).eq('exhibition_id', selectedExhibitionId)
          : supabase.from('stores').select('id', { count: 'exact', head: true });
        const annCountQ = schemaReady && selectedExhibitionId
          ? supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('exhibition_id', selectedExhibitionId).in('type', ['info', 'warning', 'emergency'])
          : supabase.from('announcements').select('id', { count: 'exact', head: true }).in('type', ['info', 'warning', 'emergency']);
        const emergCountQ = schemaReady && selectedExhibitionId
          ? supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('exhibition_id', selectedExhibitionId).eq('type', 'emergency').eq('is_active', true)
          : supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('type', 'emergency').eq('is_active', true);
        const engCountQ = schemaReady && selectedExhibitionId
          ? supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('exhibition_id', selectedExhibitionId)
          : supabase.from('analytics_events').select('id', { count: 'exact', head: true });
        const anonCountQ = schemaReady && selectedExhibitionId
          ? supabase.from('visitor_locations').select('id', { count: 'exact', head: true }).eq('exhibition_id', selectedExhibitionId).is('user_id', null)
          : supabase.from('visitor_locations').select('id', { count: 'exact', head: true }).is('user_id', null);

        const [
          registeredRes,
          anonymousRes,
          exhibitionsRes,
          storesRes,
          announcementsRes,
          emergencyRes,
          engagementRes,
          featuredEventRes,
        ] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_anonymous', false),
          anonCountQ,
          supabase.from('exhibitions').select('id', { count: 'exact', head: true }),
          storesCountQ,
          annCountQ,
          emergCountQ,
          engCountQ,
          selectedExhibitionId
            ? supabase.from('exhibitions').select('id, title, location, start_date, end_date').eq('id', selectedExhibitionId).limit(1)
            : supabase
                .from('exhibitions')
                .select('id, title, location, start_date, end_date')
                .eq('is_active', true)
                .order('is_featured', { ascending: false })
                .limit(1),
        ]);

        setStats({
          registeredCount: registeredRes.count ?? 0,
          anonymousCount: anonymousRes.count ?? 0,
          exhibitionsCount: exhibitionsRes.count ?? 0,
          storesCount: storesRes.count ?? 0,
          announcementsCount: announcementsRes.count ?? 0,
          engagementCount: engagementRes.error ? null : (engagementRes.count ?? 0),
        });
        setEmergencyAlertCount(emergencyRes.count ?? 0);
        if (featuredEventRes.data && featuredEventRes.data.length > 0) {
          setActiveEvent(featuredEventRes.data[0]);
        }

        const popQuery = schemaReady && selectedExhibitionId
          ? supabase
              .from('analytics_events')
              .select('target_name, event_type')
              .eq('exhibition_id', selectedExhibitionId)
              .in('event_type', ['store_view', 'route_calculation'])
              .order('created_at', { ascending: false })
              .limit(250)
          : supabase
              .from('analytics_events')
              .select('target_name, event_type')
              .in('event_type', ['store_view', 'route_calculation'])
              .order('created_at', { ascending: false })
              .limit(250);

        const [settingsRes, nodesRes, popularRes] = await Promise.all([
          supabase.from('announcements').select('*').eq('type', 'settings').limit(1),
          supabase.from('navigation_nodes').select('id, label, floor, type, latitude, longitude').order('label'),
          popQuery,
        ]);

        if (nodesRes.data) setAvailableNodes(nodesRes.data);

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
        }

        if (settingsRes.data && settingsRes.data.length > 0) {
          const s = settingsRes.data[0];
          setSettingsId(s.id);
          try {
            const parsed = JSON.parse(s.message);
            setEntranceLat(String(parsed.entrance_latitude ?? '6.53586'));
            setEntranceLng(String(parsed.entrance_longitude ?? '80.40035'));
            setEntranceThreshold(String(parsed.entrance_threshold_meters ?? '20'));
            setExitGateNodeId(parsed.exit_gate_node_id || '');
            setExitLat(String(parsed.exit_latitude ?? parsed.entrance_latitude ?? '6.53586'));
            setExitLng(String(parsed.exit_longitude ?? parsed.entrance_longitude ?? '80.40035'));
            setExitGateLabel(parsed.exit_gate_label || 'Main Exit Gate');
            setPremisesLat(String(parsed.premises_center_latitude ?? '6.535472'));
            setPremisesLng(String(parsed.premises_center_longitude ?? '80.401000'));
            setPremisesRadius(String(parsed.premises_radius_meters ?? '150'));
            setSchoolBoundaryEnabled(parsed.school_boundary_enabled !== false);
            setAllowBoundaryBypass(parsed.allow_boundary_bypass !== false);
            setGoogleMapsUrl(parsed.google_maps_url || '');
          } catch (e) {
            console.error('Error parsing settings:', e);
          }
        }

        const liveConfig = await fetchLiveCounterConfig();
        setLiveOutsideCount(String(liveConfig.outside_hours_count ?? 0));
        if (liveConfig.time_slots && liveConfig.time_slots.length > 0) {
          setLiveSlots(
            liveConfig.time_slots.map((s) => ({
              id: s.id,
              label: s.label,
              start_time: `${String(s.start_hour).padStart(2, '0')}:${String(s.start_minute).padStart(2, '0')}`,
              end_time: `${String(s.end_hour).padStart(2, '0')}:${String(s.end_minute).padStart(2, '0')}`,
              count: String(s.initial_visitor_count),
              interval: String(s.fluctuation_interval_sec),
            }))
          );
        }

        const recentAnnQ = schemaReady && selectedExhibitionId
          ? supabase.from('announcements').select('id, title, created_at').eq('exhibition_id', selectedExhibitionId).in('type', ['info', 'warning', 'emergency']).order('created_at', { ascending: false }).limit(5)
          : supabase.from('announcements').select('id, title, created_at').in('type', ['info', 'warning', 'emergency']).order('created_at', { ascending: false }).limit(5);
        const recentLocQ = schemaReady && selectedExhibitionId
          ? supabase.from('visitor_locations').select('id, session_id, updated_at').eq('exhibition_id', selectedExhibitionId).is('user_id', null).order('updated_at', { ascending: false }).limit(5)
          : supabase.from('visitor_locations').select('id, session_id, updated_at').is('user_id', null).order('updated_at', { ascending: false }).limit(5);

        const [recentAnnouncements, recentProfiles, recentVisitorLocations] = await Promise.all([
          recentAnnQ,
          supabase.from('profiles').select('id, name, created_at').eq('is_anonymous', false).order('created_at', { ascending: false }).limit(5),
          recentLocQ,
        ]);

        const rawItems: Array<{ id: string; type: 'visitor_location' | 'announcement'; title: string; subtitle: string; timestamp: number }> = [];
        recentAnnouncements.data?.forEach((ann) =>
          rawItems.push({ id: ann.id, type: 'announcement', title: `Announcement: ${ann.title}`, subtitle: 'Published', timestamp: new Date(ann.created_at).getTime() })
        );
        recentProfiles.data?.forEach((prof) =>
          rawItems.push({ id: prof.id, type: 'visitor_location', title: prof.name || 'Visitor', subtitle: 'Registered account', timestamp: new Date(prof.created_at).getTime() })
        );
        recentVisitorLocations.data?.forEach((loc) =>
          rawItems.push({
            id: loc.id,
            type: 'visitor_location',
            title: `Guest (${loc.session_id ? loc.session_id.substring(0, 8) : 'Anon'})`,
            subtitle: 'Active location session',
            timestamp: new Date(loc.updated_at).getTime(),
          })
        );

        setActivities(
          rawItems
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 7)
            .map((item) => ({
              id: item.id,
              type: item.type,
              title: item.title,
              subtitle: item.subtitle,
              time: new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }))
        );
      } catch (err) {
        console.error('Error loading dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [selectedExhibitionId]);

  const handleSelectExitNode = (nodeId: string) => {
    setExitGateNodeId(nodeId);
    if (!nodeId) return;
    const node = availableNodes.find((n) => n.id === nodeId);
    if (node) {
      setExitLat(String(node.latitude));
      setExitLng(String(node.longitude));
      if (!exitGateLabel || exitGateLabel === 'Main Exit Gate') {
        setExitGateLabel(node.label);
      }
    }
  };

  const persistSettingsPayload = async (payload: Record<string, unknown>, successMsg: string) => {
    setSettingsSaving(true);
    try {
      let existingPayload: Record<string, unknown> = {};
      if (settingsId) {
        const { data: curr } = await supabase.from('announcements').select('message').eq('id', settingsId).single();
        if (curr?.message) {
          try {
            existingPayload = JSON.parse(curr.message);
          } catch {
            // ignore
          }
        }
      }

      const announcementPayload = {
        title: 'System Exhibition Settings',
        message: JSON.stringify({ ...existingPayload, ...payload }),
        type: 'settings',
        is_active: true,
      };

      if (settingsId) {
        const { error } = await supabase.from('announcements').update({ ...announcementPayload, updated_at: new Date().toISOString() }).eq('id', settingsId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('announcements').insert(announcementPayload).select();
        if (error) throw error;
        if (data?.[0]) setSettingsId(data[0].id);
      }
      showToast(successMsg);
    } catch (err) {
      console.error('Error saving settings:', err);
      alert('Failed to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleQuickToggleBoundary = (enabled: boolean) => {
    setSchoolBoundaryEnabled(enabled);
    persistSettingsPayload(
      {
        entrance_latitude: parseFloat(entranceLat) || 6.53586,
        entrance_longitude: parseFloat(entranceLng) || 80.40035,
        entrance_threshold_meters: parseFloat(entranceThreshold) || 20,
        exit_gate_node_id: exitGateNodeId || null,
        exit_latitude: parseFloat(exitLat) || parseFloat(entranceLat) || 6.53586,
        exit_longitude: parseFloat(exitLng) || parseFloat(entranceLng) || 80.40035,
        exit_gate_label: exitGateLabel.trim() || 'Main Exit Gate',
        premises_center_latitude: parseFloat(premisesLat) || 6.535472,
        premises_center_longitude: parseFloat(premisesLng) || 80.401000,
        premises_radius_meters: parseFloat(premisesRadius) || 150,
        school_boundary_enabled: enabled,
        show_school_boundary: enabled,
        allow_boundary_bypass: allowBoundaryBypass,
        google_maps_url: googleMapsUrl.trim(),
      },
      enabled ? 'Venue boundary enabled on map.' : 'Venue boundary hidden from map.'
    );
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      entrance_latitude: parseFloat(entranceLat),
      entrance_longitude: parseFloat(entranceLng),
      entrance_threshold_meters: parseFloat(entranceThreshold),
      exit_gate_node_id: exitGateNodeId || null,
      exit_latitude: parseFloat(exitLat) || parseFloat(entranceLat) || 6.53586,
      exit_longitude: parseFloat(exitLng) || parseFloat(entranceLng) || 80.40035,
      exit_gate_label: exitGateLabel.trim() || 'Main Exit Gate',
      premises_center_latitude: parseFloat(premisesLat),
      premises_center_longitude: parseFloat(premisesLng),
      premises_radius_meters: parseFloat(premisesRadius),
      school_boundary_enabled: schoolBoundaryEnabled,
      show_school_boundary: schoolBoundaryEnabled,
      allow_boundary_bypass: allowBoundaryBypass,
      google_maps_url: googleMapsUrl.trim(),
    };
    if (isNaN(payload.entrance_latitude) || isNaN(payload.entrance_longitude) || isNaN(payload.premises_radius_meters)) {
      alert('Please enter valid numeric coordinates and distance values.');
      return;
    }
    persistSettingsPayload(payload, 'Navigation & boundary settings saved.');
  };

  const handleSaveLiveCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSlots = liveSlots.map((row) => {
      const [sh, sm] = row.start_time.split(':').map(Number);
      const [eh, em] = row.end_time.split(':').map(Number);
      return {
        id: row.id,
        label: row.label.trim() || 'Unnamed Slot',
        start_hour: sh,
        start_minute: sm,
        end_hour: eh,
        end_minute: em,
        initial_visitor_count: Math.max(0, parseInt(row.count, 10) || 0),
        fluctuation_interval_sec: Math.max(5, parseInt(row.interval, 10) || 30),
      };
    });
    setLiveCounterSaving(true);
    try {
      const newConfig = {
        time_slots: parsedSlots,
        outside_hours_count: Math.max(0, parseInt(liveOutsideCount, 10) || 0),
      };
      await saveLiveCounterConfig(newConfig);
      if (settingsId) {
        const { data: currAnn } = await supabase.from('announcements').select('message').eq('id', settingsId).single();
        let payload: Record<string, unknown> = {};
        if (currAnn?.message) {
          try { payload = JSON.parse(currAnn.message); } catch {}
        }
        payload.live_counter = newConfig;
        await supabase.from('announcements').update({ message: JSON.stringify(payload), updated_at: new Date().toISOString() }).eq('id', settingsId);
      }
      showToast('Live counter schedule saved.');
    } catch (err) {
      console.error('Error saving live counter config:', err);
      alert('Failed to save live counter settings.');
    } finally {
      setLiveCounterSaving(false);
    }
  };

  const updateSlot = (id: string, field: string, value: string) =>
    setLiveSlots((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  const addSlot = () =>
    setLiveSlots((prev) => [...prev, { id: `slot-${Date.now()}`, label: 'New Period', start_time: '09:00', end_time: '21:00', count: '100', interval: '30' }]);
  const removeSlot = (id: string) =>
    setLiveSlots((prev) => prev.filter((s) => s.id !== id));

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
            <Link to="/nodes" className="btn btn-ghost btn-sm">
              <Navigation2 size={14} /> Map Editor
            </Link>
            <Link to="/stores" className="btn btn-primary btn-sm">
              <Store size={14} /> Manage Exhibitors
            </Link>
          </>
        }
      />

      {toastMessage && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '0.5rem',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#047857',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          {toastMessage}
        </div>
      )}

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
          hint={`${stats.exhibitionsCount} active/configured events`}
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
          { to: '/events', label: 'Manage Events', desc: 'Schedules & featured expos', icon: <CalendarDays size={16} color="#2563EB" /> },
          { to: '/announcements', label: 'Publish Alert', desc: 'Send visitor notification', icon: <Megaphone size={16} color="#B45309" /> },
          { to: '/emergency', label: 'Emergency & Streams', desc: 'Contacts & live video links', icon: <PhoneCall size={16} color="#BE123C" /> },
          { to: '/analytics', label: 'Traffic & Heatmaps', desc: 'View crowd & route insights', icon: <BarChart3 size={16} color="#0F766E" /> },
        ].map((q) => (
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

        <div className="admin-card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--admin-text)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Activity size={16} color="var(--admin-primary)" /> Recent Activity
            </h2>
            <Link to="/visitors" style={{ fontSize: '0.78rem', color: 'var(--admin-primary)', fontWeight: 600, textDecoration: 'none' }}>
              Live Visitors
            </Link>
          </div>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {[1, 2, 3].map((i) => <span key={i} className="skeleton" style={{ width: '100%', height: '1.6rem' }} />)}
            </div>
          ) : activities.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
              No recent visitor or announcement activity.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {activities.map((act) => (
                <div key={act.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--admin-border)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--admin-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {act.title}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>{act.subtitle}</div>
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)', flexShrink: 0 }}>{act.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Venue & Operational Settings */}
      <VenueSettingsPanel
        entranceLat={entranceLat}
        setEntranceLat={setEntranceLat}
        entranceLng={entranceLng}
        setEntranceLng={setEntranceLng}
        entranceThreshold={entranceThreshold}
        setEntranceThreshold={setEntranceThreshold}
        exitGateNodeId={exitGateNodeId}
        onSelectExitNode={handleSelectExitNode}
        exitLat={exitLat}
        setExitLat={setExitLat}
        exitLng={exitLng}
        setExitLng={setExitLng}
        exitGateLabel={exitGateLabel}
        setExitGateLabel={setExitGateLabel}
        availableNodes={availableNodes}
        premisesLat={premisesLat}
        setPremisesLat={setPremisesLat}
        premisesLng={premisesLng}
        setPremisesLng={setPremisesLng}
        premisesRadius={premisesRadius}
        setPremisesRadius={setPremisesRadius}
        schoolBoundaryEnabled={schoolBoundaryEnabled}
        onQuickToggleBoundary={handleQuickToggleBoundary}
        allowBoundaryBypass={allowBoundaryBypass}
        setAllowBoundaryBypass={setAllowBoundaryBypass}
        googleMapsUrl={googleMapsUrl}
        setGoogleMapsUrl={setGoogleMapsUrl}
        settingsSaving={settingsSaving}
        onSaveSettings={handleSaveSettings}
        liveSlots={liveSlots}
        onUpdateSlot={updateSlot}
        onAddSlot={addSlot}
        onRemoveSlot={removeSlot}
        liveOutsideCount={liveOutsideCount}
        setLiveOutsideCount={setLiveOutsideCount}
        liveCounterSaving={liveCounterSaving}
        onSaveLiveCounter={handleSaveLiveCounter}
        dayUserCountInput={dayUserCountInput}
        setDayUserCountInput={setDayUserCountInput}
        allTimeUserCountInput={allTimeUserCountInput}
        setAllTimeUserCountInput={setAllTimeUserCountInput}
        visitorStatsLoading={visitorStatsLoading}
        visitorStatsSaving={visitorStatsSaving}
        onSaveVisitorStats={handleSaveVisitorStats}
      />
    </main>
  );
}
