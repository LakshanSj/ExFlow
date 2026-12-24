import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Compass,
  LayoutGrid,
  List,
  Map as MapIcon,
  MapPin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { Exhibition } from '../../lib/supabase';
import { fetchPublishedExhibitions } from '../../services/visitorExhibitionService';
import { getEffectiveExhibitionStatus } from '../../utils/exhibitionPermissions';
import { PreviewShell } from './PreviewShell';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui';

type StatusFilter = 'all' | 'active' | 'upcoming' | 'published';
type SortOption = 'soonest' | 'newest' | 'title_asc';
type ViewMode = 'list' | 'grid';

function classifyTiming(ex: Exhibition): 'active' | 'upcoming' | 'published' {
  const eff = getEffectiveExhibitionStatus(ex);
  if (eff === 'active') return 'active';
  const today = new Date().toISOString().split('T')[0];
  if (ex.start_date && ex.start_date > today) return 'upcoming';
  if (ex.start_date && (!ex.end_date || ex.end_date >= today)) return 'active';
  return 'published';
}

function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return 'Dates TBA';
  try {
    const fmt = (d: string, withYear = true) =>
      new Date(d).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        ...(withYear ? { year: 'numeric' } : {}),
      });
    if (start && end && start !== end) return `${fmt(start, false)} – ${fmt(end, true)}`;
    return fmt((start || end)!, true);
  } catch {
    return start || end || 'Dates TBA';
  }
}

function statusMeta(timing: 'active' | 'upcoming' | 'published') {
  if (timing === 'active') {
    return { label: 'Live Now', dot: '#E9411B', text: '#C23110', bg: '#FFF1EE' };
  }
  if (timing === 'upcoming') {
    return { label: 'Upcoming', dot: '#0F9D92', text: '#0B7A71', bg: '#EBF7F6' };
  }
  return { label: 'Venue Guide', dot: '#57534E', text: '#57534E', bg: '#F4F3EE' };
}

export function PreviewExhibitionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const query = searchParams.get('q') ?? '';
  const statusFilter = (searchParams.get('status') as StatusFilter) || 'all';
  const venueFilter = searchParams.get('venue') ?? 'all';
  const sortBy = (searchParams.get('sort') as SortOption) || 'soonest';

  const setParam = useCallback(
    (key: string, val: string, defaultVal = 'all') => {
      const next = new URLSearchParams(searchParams);
      if (!val || val === defaultVal) next.delete(key);
      else next.set(key, val);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublishedExhibitions();
      setExhibitions(data);
    } catch {
      setError('Could not load exhibitions right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let published = 0;
    for (const ex of exhibitions) {
      const t = classifyTiming(ex);
      if (t === 'active') active++;
      else if (t === 'upcoming') upcoming++;
      else published++;
    }
    return { all: exhibitions.length, active, upcoming, published };
  }, [exhibitions]);

  const venueOptions = useMemo(() => {
    const s = new Set<string>();
    for (const ex of exhibitions) {
      const v = ex.venues?.name || ex.location;
      if (v) s.add(v);
    }
    return Array.from(s).sort();
  }, [exhibitions]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = exhibitions.filter((ex) => {
      const timing = classifyTiming(ex);
      if (statusFilter !== 'all' && timing !== statusFilter) return false;

      const vLabel = ex.venues?.name || ex.location || '';
      if (venueFilter !== 'all' && vLabel !== venueFilter) return false;

      if (q) {
        const hay = [ex.title, ex.description, ex.location, ex.venues?.name, ex.venues?.location]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'newest') {
        return (b.created_at || '').localeCompare(a.created_at || '');
      }
      // Soonest first (missing start dates last)
      const aDate = a.start_date || '9999-12-31';
      const bDate = b.start_date || '9999-12-31';
      return aDate.localeCompare(bDate) || a.title.localeCompare(b.title);
    });
  }, [exhibitions, query, statusFilter, venueFilter, sortBy]);

  const hasActiveFilters =
    Boolean(query.trim()) || statusFilter !== 'all' || venueFilter !== 'all' || sortBy !== 'soonest';

  return (
    <PreviewShell mode="global">
      <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-9">
        {/* Directory Header */}
        <header className="mb-5 border-b border-[#111111] pb-4">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
            Catalog
          </p>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.03em] text-[#111111] sm:text-[32px]">
              All Exhibitions
            </h1>
            {!loading && (
              <span className="font-mono text-[12px] text-[#57534E]">
                {filteredAndSorted.length} of {exhibitions.length} shown
              </span>
            )}
          </div>
        </header>

        {/* Search, Filter, Sort & View Controls Toolbar */}
        <section className="mb-5 space-y-3.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_auto_auto]">
            {/* Search */}
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setParam('q', e.target.value, '')}
                placeholder="Search exhibitions or venues..."
                aria-label="Search exhibitions directory"
                className="h-11 w-full rounded-[8px] border border-[#D6D3CB] bg-white pl-9 pr-9 text-[14px] text-[#111111] placeholder:text-[#78716C] focus:border-[#111111] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setParam('q', '', '')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1 text-[#57534E]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:contents">
              {/* Venue Filter */}
              {venueOptions.length > 0 && (
                <select
                  value={venueFilter}
                  onChange={(e) => setParam('venue', e.target.value)}
                  aria-label="Filter by venue"
                  className="h-11 w-full min-w-0 rounded-[8px] border border-[#D6D3CB] bg-white px-3 text-[13px] font-medium text-[#111111]"
                >
                  <option value="all">All Venues</option>
                  {venueOptions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}

              {/* Sort */}
              <select
                value={sortBy}
                onChange={(e) => setParam('sort', e.target.value, 'soonest')}
                aria-label="Sort exhibitions"
                className={`h-11 w-full min-w-0 rounded-[8px] border border-[#D6D3CB] bg-white px-3 text-[13px] font-medium text-[#111111] ${
                  venueOptions.length === 0 ? 'col-span-2' : ''
                }`}
              >
                <option value="soonest">Sort: Soonest First</option>
                <option value="newest">Sort: Newest Published</option>
                <option value="title_asc">Sort: Title (A–Z)</option>
              </select>
            </div>

            {/* List / Grid Toggle */}
            <div
              className="hidden h-11 items-center rounded-[8px] border border-[#D6D3CB] bg-[#EAE8E1] p-1 sm:inline-flex"
              role="group"
              aria-label="View layout"
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border-0 transition-colors ${
                  viewMode === 'list' ? 'bg-white text-[#111111] shadow-xs' : 'bg-transparent text-[#57534E]'
                }`}
              >
                <List size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border-0 transition-colors ${
                  viewMode === 'grid' ? 'bg-white text-[#111111] shadow-xs' : 'bg-transparent text-[#57534E]'
                }`}
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>

          {/* Status Underline Tabs + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7]">
            <div
              role="tablist"
              aria-label="Filter exhibitions by status"
              className="flex items-center gap-5 overflow-x-auto exnav-no-scrollbar"
            >
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'active', label: `Live (${counts.active})` },
                  { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setParam('status', tab.id)}
                    className={`relative shrink-0 cursor-pointer border-0 bg-transparent pb-2.5 text-[13px] transition-colors ${
                      active ? 'font-bold text-[#111111]' : 'font-medium text-[#57534E] hover:text-[#111111]'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#E9411B]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setSearchParams({}, { replace: true })}
                className="mb-2 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent text-[12px] font-bold text-[#E9411B] hover:underline"
              >
                <RotateCcw size={12} />
                Reset filters
              </button>
            )}
          </div>
        </section>

        {/* Results */}
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : loading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <EmptyState
            icon={<Compass size={28} />}
            title="No matching exhibitions"
            description="Try a different search term, venue, or status filter."
            actionLabel="Reset filters"
            onAction={() => setSearchParams({}, { replace: true })}
          />
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredAndSorted.map((ex) => {
              const timing = classifyTiming(ex);
              const meta = statusMeta(timing);
              const href = `/exhibitions/${ex.slug || ex.id}`;
              return (
                <article
                  key={ex.id}
                  className="flex flex-col overflow-hidden rounded-[10px] border border-[#D6D3CB] bg-white transition-colors hover:border-[#111111]"
                >
                  {ex.image_url ? (
                    <img
                      src={ex.image_url}
                      alt={ex.title}
                      loading="lazy"
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-[16/9] w-full items-end bg-[#111111] p-4"
                      aria-hidden="true"
                    >
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">
                        Floor Guide Ready
                      </span>
                    </div>
                  )}

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em]"
                        style={{ backgroundColor: meta.bg, color: meta.text }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.dot }}
                          aria-hidden="true"
                        />
                        {meta.label}
                      </span>
                      <h2 className="m-0 mt-2 text-[19px] font-extrabold tracking-[-0.02em] text-[#111111]">
                        {ex.title}
                      </h2>
                      {ex.description && (
                        <p className="m-0 mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#57534E]">
                          {ex.description}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#57534E]">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={12} className="text-[#E9411B]" />
                          {formatDateRange(ex.start_date, ex.end_date)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-[#0F9D92]" />
                          {ex.venues?.name || ex.location || 'Venue TBA'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#E2DFD7] pt-3.5">
                      <Link
                        to={href}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#111111] px-4 text-[13px] font-bold text-white no-underline hover:bg-[#2C2A27] transition-colors"
                      >
                        <span>Venue Pass</span>
                        <ArrowRight size={14} />
                      </Link>
                      <Link
                        to={`${href}/map`}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] bg-[#0F9D92] px-4 text-[13px] font-bold text-white no-underline hover:bg-[#0B7A71] transition-colors"
                      >
                        <MapIcon size={14} />
                        <span>Map</span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <ul className="m-0 list-none divide-y divide-[#E2DFD7] border-t border-b border-[#E2DFD7] bg-white p-0">
            {filteredAndSorted.map((ex) => {
              const timing = classifyTiming(ex);
              const meta = statusMeta(timing);
              const href = `/exhibitions/${ex.slug || ex.id}`;
              const hours =
                ex.opening_time || ex.closing_time
                  ? `${ex.opening_time || '09:00'} – ${ex.closing_time || '18:00'}`
                  : null;
              return (
                <li
                  key={ex.id}
                  className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-5"
                >
                  <Link to={href} className="shrink-0 no-underline">
                    {ex.image_url ? (
                      <img
                        src={ex.image_url}
                        alt={ex.title}
                        loading="lazy"
                        className="aspect-[16/10] w-full rounded-[6px] border border-[#E2DFD7] object-cover sm:h-24 sm:w-36 sm:aspect-auto"
                      />
                    ) : (
                      <div
                        className="hidden h-24 w-36 items-center justify-center rounded-[6px] bg-[#111111] font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white/75 sm:flex"
                        aria-hidden="true"
                      >
                        Guide
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em]"
                      style={{ backgroundColor: meta.bg, color: meta.text }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: meta.dot }}
                        aria-hidden="true"
                      />
                      {meta.label}
                    </span>

                    <h2 className="m-0 mt-1.5 text-[18px] font-extrabold tracking-[-0.02em] text-[#111111]">
                      <Link to={href} className="text-inherit no-underline hover:text-[#E9411B]">
                        {ex.title}
                      </Link>
                    </h2>

                    {ex.description && (
                      <p className="m-0 mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#57534E]">
                        {ex.description}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#57534E]">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays size={12} className="text-[#E9411B]" />
                        {formatDateRange(ex.start_date, ex.end_date)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="text-[#0F9D92]" />
                        {ex.venues?.name || ex.location || 'Venue TBA'}
                      </span>
                      {hours && (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />
                          {hours}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2 sm:flex-col">
                    <Link
                      to={href}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#111111] px-4 text-[12.5px] font-bold text-white no-underline hover:bg-[#2C2A27] transition-colors sm:flex-none"
                    >
                      <span>Venue Pass</span>
                      <ArrowRight size={13} />
                    </Link>
                    <Link
                      to={`${href}/map`}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-[#0F9D92] bg-[#EBF7F6] px-4 text-[12.5px] font-bold text-[#0B7A71] no-underline hover:bg-[#0F9D92] hover:text-white transition-colors"
                    >
                      <MapIcon size={13} />
                      <span>Map</span>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PreviewShell>
  );
}
