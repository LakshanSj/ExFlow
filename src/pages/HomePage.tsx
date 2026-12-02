import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { type Exhibition } from '../lib/supabase';
import { fetchPublishedExhibitions } from '../services/visitorExhibitionService';
import { getExhibitionPublicPath } from '../utils/exhibitionSlug';
import { getEffectiveExhibitionStatus } from '../utils/exhibitionPermissions';
import { useNetworkStatus } from '../contexts/NetworkContext';
import { VisitorShell } from '../components/layout/VisitorShell';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  OfflineNotice,
  SearchInput,
  Skeleton,
} from '../components/ui';

type StatusFilter = 'all' | 'active' | 'upcoming' | 'recent';

function classifyExhibitionTiming(ex: Exhibition): 'active' | 'upcoming' | 'recent' {
  const effective = getEffectiveExhibitionStatus(ex);
  if (effective === 'active') return 'active';
  const today = new Date().toISOString().split('T')[0];
  if (ex.start_date && ex.start_date > today) return 'upcoming';
  if (ex.start_date && (!ex.end_date || ex.end_date >= today)) return 'active';
  return 'recent';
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
  const [searchParams, setSearchParams] = useSearchParams();
  const { isOnline, lastSyncedAt, syncNow } = useNetworkStatus();

  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const searchQuery = searchParams.get('q') ?? '';
  const statusFilter = (searchParams.get('status') as StatusFilter) || 'all';
  const venueFilter = searchParams.get('venue') ?? 'all';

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

  const loadDiscovery = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPublishedExhibitions();
      setExhibitions(data);
    } catch (err) {
      console.error('Error loading exhibitions:', err);
      setLoadError('Unable to load exhibitions right now. Please check your connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscovery();
  }, [loadDiscovery]);

  const venueOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        exhibitions
          .map((e) => e.venues?.name || e.location)
          .filter((v): v is string => Boolean(v && v.trim()))
      )
    );
    return names;
  }, [exhibitions]);

  const counts = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let recent = 0;
    for (const ex of exhibitions) {
      const t = classifyExhibitionTiming(ex);
      if (t === 'active') active++;
      else if (t === 'upcoming') upcoming++;
      else recent++;
    }
    return { all: exhibitions.length, active, upcoming, recent };
  }, [exhibitions]);

  const filteredExhibitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exhibitions.filter((ex) => {
      const timing = classifyExhibitionTiming(ex);
      if (statusFilter !== 'all' && timing !== statusFilter) return false;

      const venueLabel = ex.venues?.name || ex.location || '';
      if (venueFilter !== 'all' && venueLabel !== venueFilter) return false;

      if (q) {
        const haystack = [ex.title, ex.description, ex.location, ex.venues?.name, ex.venues?.location]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [exhibitions, statusFilter, venueFilter, searchQuery]);

  return (
    <VisitorShell venueName="ExFlow">
      <div className="visitor-container py-6 sm:py-8 space-y-6">
        {!isOnline && (
          <OfflineNotice isOffline={!isOnline} lastSyncedAt={lastSyncedAt} onSync={syncNow} />
        )}

        {/* Editorial Discovery Header */}
        <section className="bg-white border border-[#111111] rounded-[12px] p-5 sm:p-8 shadow-[5px_5px_0_0_#111111]">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#111111] text-white text-[11px] font-bold uppercase tracking-[0.08em] mb-3">
                <span className="w-2 h-2 rounded-full bg-[#E9411B]" aria-hidden="true" />
                <span>Exhibition Discovery</span>
              </div>
              <h1 className="text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] text-[#111111] leading-[1.08] m-0">
                Explore Live &amp; Upcoming Exhibitions
              </h1>
              <div className="w-14 h-1 bg-[#E9411B] my-3.5" aria-hidden="true" />
              <p className="text-[14px] sm:text-[15px] text-[#57534E] leading-relaxed m-0">
                Select an exhibition to view its dedicated schedule, exhibitors, booths, facilities, and interactive indoor floor map.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-[12px] font-semibold">
              <div className="px-3.5 py-2.5 rounded-[8px] bg-[#F4F3EE] border border-[#D6D3CB]">
                <div className="text-[18px] font-extrabold text-[#111111]">{counts.all}</div>
                <div className="text-[#57534E] uppercase tracking-wider text-[10px]">Published</div>
              </div>
              <div className="px-3.5 py-2.5 rounded-[8px] bg-[#FFF1EE] border border-[#FDBA74]">
                <div className="text-[18px] font-extrabold text-[#E9411B]">{counts.active}</div>
                <div className="text-[#9A3412] uppercase tracking-wider text-[10px]">Active Now</div>
              </div>
              <div className="px-3.5 py-2.5 rounded-[8px] bg-[#ECFDF5] border border-[#A7F3D0]">
                <div className="text-[18px] font-extrabold text-[#065F46]">{counts.upcoming}</div>
                <div className="text-[#065F46] uppercase tracking-wider text-[10px]">Upcoming</div>
              </div>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="mt-6 pt-5 border-t border-[#EAE7E0] flex flex-col gap-3.5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <SearchInput
                  value={searchQuery}
                  onChange={(e) => updateFilterParam('q', e.target.value)}
                  placeholder="Search exhibitions by name, venue, or location..."
                  aria-label="Search published exhibitions"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All Exhibitions (${counts.all})` },
                  { id: 'active', label: `Active Now (${counts.active})` },
                  { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                  { id: 'recent', label: `Recently Published (${counts.recent})` },
                ] as const
              ).map((tab) => (
                <Chip
                  key={tab.id}
                  active={statusFilter === tab.id}
                  onClick={() => updateFilterParam('status', tab.id)}
                >
                  {tab.label}
                </Chip>
              ))}

              {venueOptions.length > 1 && (
                <select
                  value={venueFilter}
                  onChange={(e) => updateFilterParam('venue', e.target.value)}
                  aria-label="Filter by venue"
                  className="ml-auto px-3 py-1.5 rounded-[8px] border border-[#D6D3CB] bg-white text-[13px] font-medium text-[#111111]"
                >
                  <option value="all">All Venues</option>
                  {venueOptions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </section>

        {/* Exhibition Cards Grid */}
        {loadError ? (
          <ErrorState message={loadError} onRetry={loadDiscovery} />
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="overflow-hidden p-0">
                <Skeleton className="h-44 w-full rounded-none" />
                <div className="p-5 space-y-3">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </Card>
            ))}
          </div>
        ) : filteredExhibitions.length === 0 ? (
          <EmptyState
            icon={<Search size={28} />}
            title={
              exhibitions.length === 0
                ? 'No published exhibitions available'
                : 'No exhibitions match your search'
            }
            description={
              exhibitions.length === 0
                ? 'Organizers can publish an exhibition from the ExFlow Organizer portal to make it discoverable here.'
                : 'Try clearing your search query or switching to All Exhibitions.'
            }
            actionLabel={
              searchQuery || statusFilter !== 'all' || venueFilter !== 'all'
                ? 'Reset Filters'
                : undefined
            }
            onAction={
              searchQuery || statusFilter !== 'all' || venueFilter !== 'all'
                ? () => setSearchParams({}, { replace: true })
                : undefined
            }
          />
        ) : (
          <section
            aria-label="Published Exhibitions"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {filteredExhibitions.map((ex) => {
              const timing = classifyExhibitionTiming(ex);
              const badgeStyle =
                timing === 'active'
                  ? { label: 'Active Now', bg: '#E9411B', text: '#FFFFFF' }
                  : timing === 'upcoming'
                    ? { label: 'Upcoming', bg: '#111111', text: '#FFFFFF' }
                    : { label: 'Published', bg: '#FFFFFF', text: '#111111' };

              const venueLabel = ex.venues?.name
                ? `${ex.venues.name}${ex.venues.location ? ` · ${ex.venues.location}` : ''}`
                : ex.location || 'Venue TBA';

              const targetUrl = getExhibitionPublicPath(ex);

              return (
                <article
                  key={ex.id}
                  className="bg-white border border-[#111111] rounded-[12px] overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 shadow-[3px_3px_0_0_#111111]"
                >
                  {/* Cover Image */}
                  <div className="relative h-44 bg-[#F4F3EE] border-b border-[#D6D3CB] overflow-hidden">
                    {ex.image_url ? (
                      <img
                        src={ex.image_url}
                        alt={ex.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                        <div
                          className="w-10 h-1 mb-2.5"
                          style={{ backgroundColor: ex.brand_color || '#E9411B' }}
                        />
                        <Compass size={26} className="text-[#111111] mb-1.5" />
                        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
                          ExFlow Exhibition
                        </span>
                      </div>
                    )}

                    <span
                      className="absolute top-3 right-3 px-2.5 py-1 rounded-[4px] text-[10px] font-extrabold uppercase tracking-[0.08em] border border-[#111111]"
                      style={{ backgroundColor: badgeStyle.bg, color: badgeStyle.text }}
                    >
                      {badgeStyle.label}
                    </span>

                    {ex.is_featured && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-white/95 border border-[#111111] text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                        <Sparkles size={11} className="text-[#E9411B]" />
                        Featured
                      </span>
                    )}
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div>
                      <h2 className="text-[18px] font-extrabold text-[#111111] tracking-tight leading-snug m-0">
                        {ex.title}
                      </h2>
                      {ex.description && (
                        <p className="text-[13px] text-[#57534E] leading-relaxed mt-1.5 mb-0 line-clamp-2">
                          {ex.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-auto pt-2 space-y-1.5 text-[12.5px] text-[#57534E]">
                      <div className="flex items-center gap-2">
                        <MapPin size={14} className="text-[#E9411B] shrink-0" />
                        <span className="truncate font-medium text-[#111111]">{venueLabel}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CalendarDays size={14} className="shrink-0" />
                        <span>{formatEventDates(ex.start_date, ex.end_date)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="px-5 py-3.5 bg-[#FAF9F6] border-t border-[#EAE7E0]">
                    <Link
                      to={targetUrl}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#111111] text-white text-[13px] font-bold no-underline hover:bg-[#E9411B] transition-colors"
                    >
                      <span>Explore Exhibition</span>
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </VisitorShell>
  );
}
