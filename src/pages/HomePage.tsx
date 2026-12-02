import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Megaphone,
  Navigation,
  PhoneCall,
  Radio,
  Search,
  Store,
  Video,
  VolumeX,
} from 'lucide-react';
import {
  supabase,
  type Exhibition,
  type Store as StoreType,
  type NavigationNode,
} from '../lib/supabase';
import { parseEventDescription } from '../utils/events';
import { getExhibitionPublicPath } from '../utils/exhibitionSlug';
import { isFacilityStore } from '../utils/facilities';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkStatus } from '../contexts/NetworkContext';
import { useLiveBroadcast } from '../contexts/LiveBroadcastContext';
import { GPSPermissionBanner } from '../components/GPSPermissionBanner';
import { EmergencyContactsModal } from '../components/EmergencyContactsModal';
import { VideoLivesModal } from '../components/VideoLivesModal';
import { StallTourSelectModal } from '../components/StallTourSelectModal';
import { VisitorShell } from '../components/layout/VisitorShell';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  OfflineNotice,
  SearchInput,
  Skeleton,
} from '../components/ui';

export const HOME_INTRO_FADE_DELAY_MS = 3900;

type StatusFilter = 'all' | 'active' | 'upcoming' | 'ended';

function getExhibitionStatus(ex: Exhibition): 'active' | 'upcoming' | 'ended' {
  const today = new Date().toISOString().split('T')[0];
  if (ex.start_date && ex.start_date > today) return 'upcoming';
  if (ex.end_date && ex.end_date < today) return 'ended';
  return 'active';
}

function formatEventDates(startStr: string | null, endStr: string | null): string {
  if (!startStr && !endStr) return 'Dates TBA';
  try {
    if (startStr && (!endStr || startStr === endStr)) {
      return new Date(startStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (startStr && endStr) {
      const s = new Date(startStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const e = new Date(endStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return `${s} – ${e}`;
    }
  } catch {
    return startStr || endStr || '';
  }
  return endStr || '';
}

export function HomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { status: networkStatus, isOnline, lastSyncedAt, syncNow } = useNetworkStatus();
  const { activeBroadcast, isPlaying, handleListen, handleMute } = useLiveBroadcast();

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [stores, setStores] = useState<StoreType[]>([]);
  const [nodes, setNodes] = useState<NavigationNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // URL-serializable search and filter state
  const searchQuery = searchParams.get('q') ?? '';
  const statusFilter = (searchParams.get('status') as StatusFilter) || 'all';
  const locationFilter = searchParams.get('loc') ?? 'all';

  // Modals
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
  const [isVideoLivesModalOpen, setIsVideoLivesModalOpen] = useState(false);
  const [isStallTourModalOpen, setIsStallTourModalOpen] = useState(false);

  const updateFilterParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(searchParams);
      if (!value || value === 'all') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const handleUnread = (e: Event) => {
      setUnreadNotifications((e as CustomEvent).detail);
    };
    window.addEventListener('announcements-unread-count', handleUnread);
    window.dispatchEvent(new CustomEvent('request-announcements-unread-count'));
    return () => {
      window.removeEventListener('announcements-unread-count', handleUnread);
    };
  }, []);

  const handleOpenAnnouncements = () => {
    window.dispatchEvent(new CustomEvent('open-announcements-history'));
  };

  const loadDiscoveryData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [exhibitionsRes, storesRes, nodesRes] = await Promise.all([
        supabase
          .from('exhibitions')
          .select('*')
          .eq('is_active', true)
          .order('is_featured', { ascending: false })
          .order('start_date', { ascending: true }),
        supabase
          .from('stores')
          .select('*, categories:category_id (id, name, color), exhibitions:exhibition_id (id, title)')
          .eq('is_active', true)
          .order('name'),
        supabase.from('navigation_nodes').select('*'),
      ]);

      if (exhibitionsRes.error) throw exhibitionsRes.error;

      setExhibitions(exhibitionsRes.data || []);
      const allStores = (storesRes.data || []) as StoreType[];
      setStores(allStores.filter((s) => !isFacilityStore(s)));
      setNodes(nodesRes.data || []);
    } catch (err) {
      console.error('Error loading exhibitions:', err);
      setLoadError('Could not load published exhibitions. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscoveryData();
  }, [loadDiscoveryData]);

  // Distinct real locations from published exhibitions
  const availableLocations = useMemo(() => {
    const locs = new Set<string>();
    exhibitions.forEach((ex) => {
      if (ex.location && ex.location.trim()) {
        locs.add(ex.location.trim());
      }
    });
    return Array.from(locs);
  }, [exhibitions]);

  // Filter exhibitions by search query, status, and location
  const filteredExhibitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exhibitions.filter((ex) => {
      const st = getExhibitionStatus(ex);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (locationFilter !== 'all' && (ex.location || '').trim() !== locationFilter) return false;
      if (!q) return true;
      const parsed = parseEventDescription(ex.description);
      return (
        ex.title.toLowerCase().includes(q) ||
        (ex.location && ex.location.toLowerCase().includes(q)) ||
        (parsed.description && parsed.description.toLowerCase().includes(q))
      );
    });
  }, [exhibitions, searchQuery, statusFilter, locationFilter]);

  const stallCountByExhibition = useMemo(() => {
    const map = new Map<string, number>();
    stores.forEach((st) => {
      if (st.exhibition_id) {
        map.set(st.exhibition_id, (map.get(st.exhibition_id) ?? 0) + 1);
      }
    });
    return map;
  }, [stores]);

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  return (
    <VisitorShell venueName="ExFlow">
      <div className="visitor-container py-5 sm:py-8 space-y-6">
        {/* ── Compact Editorial Top Header ───────────────────────────────── */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D6D3CB]">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#57534E]">
              Multi-Exhibition Navigation Platform
            </p>
            <h1 className="text-[26px] sm:text-[30px] font-extrabold text-[#111111] tracking-tight leading-tight mt-0.5">
              Find an exhibition
            </h1>
          </div>

          {/* Live Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            {activeBroadcast && (
              <button
                type="button"
                onClick={() => (isPlaying ? handleMute() : handleListen())}
                aria-label={isPlaying ? 'Mute live voice broadcast' : 'Listen to live voice broadcast'}
                className={[
                  'w-11 h-11 rounded-[8px] border flex items-center justify-center transition-colors cursor-pointer',
                  isPlaying
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-[#D6D3CB] hover:border-[#111111]',
                ].join(' ')}
              >
                {isPlaying ? <VolumeX size={18} /> : <Radio size={18} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsVideoLivesModalOpen(true)}
              aria-label="Live video streams"
              title="Video Streams"
              className="w-11 h-11 rounded-[8px] bg-white border border-[#D6D3CB] text-[#111111] hover:border-[#111111] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Video size={18} />
            </button>
            <button
              type="button"
              onClick={handleOpenAnnouncements}
              aria-label={`Announcements${unreadNotifications > 0 ? ` (${unreadNotifications} unread)` : ''}`}
              title="Announcements"
              className="relative w-11 h-11 rounded-[8px] bg-white border border-[#D6D3CB] text-[#111111] hover:border-[#111111] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Megaphone size={18} />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-[4px] bg-[#E9411B] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsEmergencyModalOpen(true)}
              aria-label="Emergency contacts"
              title="Emergency Contacts"
              className="w-11 h-11 rounded-[8px] bg-[#FFF1F2] border border-[#FECDD3] text-[#E11D48] hover:bg-[#FFE4E6] flex items-center justify-center transition-colors cursor-pointer"
            >
              <PhoneCall size={18} />
            </button>
          </div>
        </header>

        {/* ── Notices & Role Shortcuts ───────────────────────────────────── */}
        <OfflineNotice
          isOffline={!isOnline}
          isStale={networkStatus === 'stale'}
          lastSyncedAt={lastSyncedAt}
          onSync={syncNow}
        />

        <GPSPermissionBanner inFlow />

        {profile?.role === 'store_admin' && (
          <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3 border-[#111111]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[8px] bg-[#111111] text-white flex items-center justify-center shrink-0">
                <Store size={17} />
              </div>
              <div>
                <p className="text-[14px] font-semibold text-[#111111]">Exhibitor Portal</p>
                <p className="text-[13px] text-[#57534E]">Manage your booth details, promotions, and analytics.</p>
              </div>
            </div>
            <Link
              to="/exhibitor"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#111111] text-white text-[13px] font-semibold no-underline hover:bg-[#262626]"
            >
              Open Portal <ArrowRight size={14} />
            </Link>
          </Card>
        )}

        {/* ── Search & Filters (URL-serializable) ────────────────────────── */}
        <section aria-label="Search and filter exhibitions" className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            role="search"
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="flex-1">
              <SearchInput
                value={searchQuery}
                onChange={(e) => updateFilterParam('q', e.target.value)}
                onClear={() => updateFilterParam('q', '')}
                leadingIcon={<Search size={18} />}
                placeholder="Search by exhibition name, venue, or keyword..."
                aria-label="Search exhibitions"
              />
            </div>
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Navigation size={16} />}
              onClick={() => navigate('/map')}
              className="shrink-0"
            >
              Open Map
            </Button>
          </form>

          {/* Status & Location Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 exnav-no-scrollbar">
            {(['all', 'active', 'upcoming', 'ended'] as StatusFilter[]).map((st) => (
              <Chip
                key={st}
                active={statusFilter === st}
                onClick={() => updateFilterParam('status', st)}
              >
                {st === 'all'
                  ? 'All Dates'
                  : st === 'active'
                    ? 'Active Now'
                    : st === 'upcoming'
                      ? 'Upcoming'
                      : 'Ended'}
              </Chip>
            ))}

            {availableLocations.map((loc) => (
              <Chip
                key={loc}
                tone="teal"
                active={locationFilter === loc}
                onClick={() =>
                  updateFilterParam('loc', locationFilter === loc ? 'all' : loc)
                }
              >
                {loc}
              </Chip>
            ))}
          </div>
        </section>

        {/* ── Error State ────────────────────────────────────────────────── */}
        {loadError && <ErrorState message={loadError} onRetry={loadDiscoveryData} />}

        {/* ── Published Exhibitions Grid (3 desktop, 2 tablet, 1 mobile) ─── */}
        <section aria-label="Published exhibitions">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] font-bold text-[#111111]">
              {loading
                ? 'Loading exhibitions...'
                : `${filteredExhibitions.length} Exhibition${filteredExhibitions.length === 1 ? '' : 's'}`}
            </h2>
            <Link
              to="/search"
              className="text-[13px] font-semibold text-[#111111] underline underline-offset-4 hover:text-[#E9411B]"
            >
              Search stalls &amp; facilities
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-[260px]" />
              ))}
            </div>
          ) : exhibitions.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={22} />}
              title="No published exhibitions yet"
              description="Organizers can create and publish an exhibition from the Admin Portal to generate a public link, QR code, and interactive map."
              actionLabel={profile?.role === 'admin' ? 'Go to Admin Portal' : 'Sign in as Organizer'}
              onAction={() => {
                if (profile?.role === 'admin') {
                  window.location.href = '/admin/';
                } else {
                  navigate('/login');
                }
              }}
            />
          ) : filteredExhibitions.length === 0 ? (
            <EmptyState
              icon={<Search size={20} />}
              title="No exhibitions match your filters"
              description="Try clearing your search query or date/location filters."
              actionLabel="Reset filters"
              onAction={clearFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExhibitions.map((ex) => {
                const status = getExhibitionStatus(ex);
                const parsed = parseEventDescription(ex.description);
                const stallCount = stallCountByExhibition.get(ex.id) ?? 0;
                const publicPath = getExhibitionPublicPath(ex);

                return (
                  <Card
                    key={ex.id}
                    padding="none"
                    className="flex flex-col justify-between overflow-hidden border-[#111111]/20 hover:border-[#111111]"
                  >
                    <div>
                      {/* Optional Cover Image */}
                      {ex.image_url && (
                        <div className="h-36 w-full bg-[#111111] overflow-hidden border-b border-[#D6D3CB]">
                          <img
                            src={ex.image_url}
                            alt={ex.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <div className="p-4 space-y-2.5">
                        {/* Status + Date Row */}
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={[
                              'inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-bold uppercase tracking-wider',
                              status === 'active'
                                ? 'bg-[#E9411B] text-white'
                                : status === 'upcoming'
                                  ? 'bg-[#0F9D92] text-white'
                                  : 'bg-[#EAE8E1] text-[#57534E]',
                            ].join(' ')}
                          >
                            {status === 'active' ? 'Now On' : status === 'upcoming' ? 'Upcoming' : 'Ended'}
                          </span>
                          <span className="text-[12px] font-medium text-[#57534E] tabular-nums">
                            {formatEventDates(ex.start_date, ex.end_date)}
                          </span>
                        </div>

                        {/* Title & Location */}
                        <div>
                          <h3 className="text-[18px] font-bold text-[#111111] leading-snug">
                            {ex.title}
                          </h3>
                          {ex.location && (
                            <p className="flex items-center gap-1.5 text-[13px] text-[#57534E] mt-1">
                              <MapPin size={13} className="shrink-0 text-[#E9411B]" />
                              <span className="truncate">{ex.location}</span>
                            </p>
                          )}
                        </div>

                        {/* Summary */}
                        {parsed.description && (
                          <p className="text-[14px] text-[#57534E] line-clamp-2">
                            {parsed.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Metadata Strip + Split Template Action Bar */}
                    <div className="border-t border-[#D6D3CB]">
                      <div className="px-4 py-2 bg-[#F4F3EE] flex items-center justify-between text-[12px] font-medium text-[#57534E] border-b border-[#D6D3CB]">
                        <span className="tabular-nums">
                          {stallCount > 0 ? `${stallCount} Exhibitors` : 'Directory'}
                        </span>
                        <Link
                          to={`/map?exhibition=${ex.id}`}
                          className="inline-flex items-center gap-1 text-[#111111] font-semibold no-underline hover:text-[#E9411B]"
                        >
                          <Navigation size={12} />
                          Open Map
                        </Link>
                      </div>

                      <Link
                        to={publicPath}
                        className="flex items-stretch justify-between bg-[#111111] text-white no-underline hover:bg-[#262626] transition-colors"
                      >
                        <span className="px-4 py-3 text-[14px] font-semibold">
                          View exhibition
                        </span>
                        <span className="w-12 bg-[#E9411B] flex items-center justify-center shrink-0">
                          <ArrowRight size={17} />
                        </span>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Preserved Modals */}
      <EmergencyContactsModal
        isOpen={isEmergencyModalOpen}
        onClose={() => setIsEmergencyModalOpen(false)}
      />
      <VideoLivesModal
        isOpen={isVideoLivesModalOpen}
        onClose={() => setIsVideoLivesModalOpen(false)}
      />
      <StallTourSelectModal
        isOpen={isStallTourModalOpen}
        onClose={() => setIsStallTourModalOpen(false)}
        stores={stores}
        nodes={nodes}
        onConfirmTour={(selectedStoreIds) => {
          setIsStallTourModalOpen(false);
          navigate(`/map?tourStalls=${selectedStoreIds.join(',')}`);
        }}
        onOpenFreeMap={() => {
          setIsStallTourModalOpen(false);
          navigate('/map');
        }}
      />
    </VisitorShell>
  );
}
