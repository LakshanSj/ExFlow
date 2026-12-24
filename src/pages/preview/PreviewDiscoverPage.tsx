import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Compass,
  Map as MapIcon,
  MapPin,
  Search,
} from 'lucide-react';
import type { Exhibition } from '../../lib/supabase';
import { fetchPublishedExhibitions } from '../../services/visitorExhibitionService';
import { getEffectiveExhibitionStatus } from '../../utils/exhibitionPermissions';
import { PreviewShell } from './PreviewShell';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui';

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

function ExhibitionMedia({
  exhibition,
  aspectClass,
  dark = false,
}: {
  exhibition: Exhibition;
  aspectClass: string;
  dark?: boolean;
}) {
  if (exhibition.image_url) {
    return (
      <div className={`relative w-full overflow-hidden bg-[#1D1C1A] ${aspectClass}`}>
        <img
          src={exhibition.image_url}
          alt={exhibition.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const accent = exhibition.brand_color || '#E9411B';
  return (
    <div
      className={`relative flex w-full items-end overflow-hidden p-4 sm:p-5 h-28 sm:h-auto ${aspectClass} ${
        dark ? 'bg-[#1A1917]' : 'bg-[#111111]'
      }`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <div className="relative flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: accent }} />
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/80">
          Interactive Floor Guide
        </span>
      </div>
    </div>
  );
}

export function PreviewDiscoverPage() {
  const navigate = useNavigate();
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickQuery, setQuickQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublishedExhibitions();
      setExhibitions(data);
    } catch {
      setError('Could not load published exhibitions right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    navigate(trimmed ? `/exhibitions?q=${encodeURIComponent(trimmed)}` : '/exhibitions');
  };

  // Prioritize active/featured exhibition as the editorial hero spotlight
  const ordered = useMemo(() => {
    return [...exhibitions].sort((a, b) => {
      const aScore = (a.is_featured ? 2 : 0) + (classifyTiming(a) === 'active' ? 1 : 0);
      const bScore = (b.is_featured ? 2 : 0) + (classifyTiming(b) === 'active' ? 1 : 0);
      return bScore - aScore;
    });
  }, [exhibitions]);

  const spotlight = ordered[0] ?? null;
  const showcase = ordered.slice(1, 5);

  const venuesSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of exhibitions) {
      const label = ex.venues?.name || ex.location;
      if (!label) continue;
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [exhibitions]);

  return (
    <PreviewShell mode="global">
      <div className="mx-auto max-w-[1200px] overflow-x-hidden px-4 py-5 sm:px-6 sm:py-9 space-y-8 sm:space-y-12">
        {/* Editorial Masthead + Quick Search Redirect to /exhibitions */}
        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#E9411B]">
              Live Venue Guides
            </p>
            <h1 className="m-0 mt-1 text-[28px] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#111111] sm:text-[38px]">
              Discover Exhibitions
            </h1>
          </div>

          <form
            onSubmit={handleQuickSearch}
            className="flex w-full items-center gap-2 md:max-w-[380px]"
          >
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]"
              />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Jump to an exhibition or venue..."
                aria-label="Search exhibitions"
                className="h-11 w-full rounded-[8px] border border-[#D6D3CB] bg-white pl-9 pr-3 text-[13.5px] text-[#111111] placeholder:text-[#78716C] focus:border-[#111111] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-11 shrink-0 cursor-pointer rounded-[8px] border-0 bg-[#111111] px-4 text-[13px] font-bold text-white hover:bg-[#2C2A27] transition-colors"
            >
              Find
            </button>
          </form>
        </section>

        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : loading ? (
          <div className="space-y-6">
            <Skeleton className="h-[320px] w-full" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
            </div>
          </div>
        ) : !spotlight ? (
          <EmptyState
            icon={<Compass size={28} />}
            title="No published exhibitions yet"
            description="Check back soon for live and upcoming exhibitions."
          />
        ) : (
          <>
            {/* Dark Ink Editorial Hero Spotlight */}
            <article className="group overflow-hidden rounded-[12px] bg-[#111111] text-white lg:grid lg:grid-cols-[1.35fr_1fr]">
              <Link
                to={`/exhibitions/${spotlight.slug || spotlight.id}`}
                className="block no-underline"
              >
                <ExhibitionMedia
                  exhibition={spotlight}
                  aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[360px]"
                  dark
                />
              </Link>

              <div className="flex flex-col justify-between p-5 sm:p-7 lg:p-9">
                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          classifyTiming(spotlight) === 'active' ? '#E9411B' : '#0F9D92',
                      }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white/75">
                      {classifyTiming(spotlight) === 'active'
                        ? 'Live Now · Spotlight'
                        : classifyTiming(spotlight) === 'upcoming'
                        ? 'Upcoming Spotlight'
                        : 'Featured Guide'}
                    </span>
                  </div>

                  <h2 className="m-0 text-[24px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-[32px] lg:text-[36px]">
                    {spotlight.title}
                  </h2>

                  <p className="m-0 mt-3 line-clamp-3 text-[14px] leading-relaxed text-white/75 sm:text-[15px]">
                    {spotlight.description ||
                      'Explore exhibitors, booths, schedule highlights, and interactive indoor navigation.'}
                  </p>
                </div>

                <div className="mt-6 space-y-4 border-t border-white/15 pt-4">
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-white/85">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={14} className="shrink-0 text-[#E9411B]" />
                      {formatDateRange(spotlight.start_date, spotlight.end_date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={14} className="shrink-0 text-[#0F9D92]" />
                      {spotlight.venues?.name || spotlight.location || 'Venue TBA'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Link
                      to={`/exhibitions/${spotlight.slug || spotlight.id}`}
                      className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[8px] bg-[#E9411B] px-4 text-[14px] font-bold text-white no-underline hover:bg-[#D13612] transition-colors sm:px-5"
                    >
                      <span>Enter Venue Pass</span>
                      <ArrowRight size={15} />
                    </Link>
                    <Link
                      to={`/exhibitions/${spotlight.slug || spotlight.id}/map`}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] bg-[#0F9D92] px-4 text-[14px] font-bold text-white no-underline hover:bg-[#0B7A71] transition-colors sm:px-5"
                    >
                      <MapIcon size={15} />
                      <span>Map</span>
                    </Link>
                  </div>
                </div>
              </div>
            </article>

            {/* Happening & Upcoming Visual Showcase Rail */}
            {showcase.length > 0 && (
              <section aria-labelledby="showcase-heading">
                <div className="mb-4 flex items-baseline justify-between border-b border-[#111111] pb-2">
                  <h2
                    id="showcase-heading"
                    className="m-0 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#111111]"
                  >
                    Happening &amp; Upcoming
                  </h2>
                  <Link
                    to="/exhibitions"
                    className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[#E9411B] no-underline hover:underline"
                  >
                    <span>View all ({exhibitions.length})</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>

                <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 snap-x snap-mandatory exnav-no-scrollbar md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0">
                  {showcase.map((ex) => {
                    const timing = classifyTiming(ex);
                    return (
                      <Link
                        key={ex.id}
                        to={`/exhibitions/${ex.slug || ex.id}`}
                        className="group w-[82vw] max-w-[340px] shrink-0 snap-start overflow-hidden rounded-[10px] border border-[#D6D3CB] bg-white no-underline transition-colors hover:border-[#111111] md:w-auto md:max-w-none"
                      >
                        <ExhibitionMedia exhibition={ex} aspectClass="aspect-[16/9]" />
                        <div className="p-4 sm:p-5">
                          <div className="mb-2 flex items-center gap-2">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: timing === 'active' ? '#E9411B' : '#0F9D92',
                              }}
                              aria-hidden="true"
                            />
                            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
                              {timing === 'active'
                                ? 'Live Now'
                                : timing === 'upcoming'
                                ? 'Upcoming'
                                : 'Venue Guide'}
                            </span>
                          </div>
                          <h3 className="m-0 text-[18px] font-extrabold leading-snug tracking-[-0.02em] text-[#111111] group-hover:text-[#E9411B] transition-colors">
                            {ex.title}
                          </h3>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#57534E]">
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
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Browse by Venue Strip */}
            {venuesSummary.length > 0 && (
              <section aria-labelledby="venues-heading">
                <div className="mb-3 flex items-baseline justify-between border-b border-[#E2DFD7] pb-2">
                  <h2
                    id="venues-heading"
                    className="m-0 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#111111]"
                  >
                    Browse by Venue
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {venuesSummary.map(({ name, count }) => (
                    <Link
                      key={name}
                      to={`/exhibitions?venue=${encodeURIComponent(name)}`}
                      className="flex items-center justify-between gap-3 rounded-[8px] border border-[#D6D3CB] bg-white px-4 py-3.5 no-underline transition-colors hover:border-[#111111]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Building2 size={16} className="shrink-0 text-[#0F9D92]" />
                        <span className="truncate text-[14px] font-bold text-[#111111]">
                          {name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#57534E]">
                        {count} {count === 1 ? 'show' : 'shows'}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Bottom Directory CTA */}
            <section className="hidden lg:flex lg:flex-row lg:items-center justify-between gap-4 border-t border-b border-[#111111] py-6">
              <div>
                <h2 className="m-0 text-[19px] font-extrabold tracking-[-0.02em] text-[#111111]">
                  Looking for a specific exhibition?
                </h2>
                <p className="m-0 mt-1 text-[13.5px] text-[#57534E]">
                  Search, filter by venue or status, and sort all published exhibitions.
                </p>
              </div>
              <Link
                to="/exhibitions"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-[#111111] bg-white px-5 text-[13.5px] font-bold text-[#111111] no-underline hover:bg-[#111111] hover:text-white transition-colors"
              >
                <span>Browse Full Directory</span>
                <ArrowRight size={15} />
              </Link>
            </section>
          </>
        )}
      </div>
    </PreviewShell>
  );
}
