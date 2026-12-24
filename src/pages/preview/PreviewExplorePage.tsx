import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, Check, MapPin, Navigation, Search, Store as StoreIcon, X } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import type { Store } from '../../lib/supabase';
import { EmptyState } from '../../components/ui';

type ExploreTab = 'exhibitors' | 'booths' | 'facilities';

const FAVORITES_STORAGE_KEY = 'exhibition_selected_stalls_v1';

function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function PreviewExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { exhibition, exhibitors, facilityStores, categories, basePath } = useVisitorExhibition();

  const tab = ((searchParams.get('tab') as ExploreTab) || 'exhibitors') as ExploreTab;
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [savedIds, setSavedIds] = useState<string[]>(() => readSavedIds());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const setTab = (nextTab: ExploreTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
    setSelectedId(null);
  };

  const toggleSaved = (storeId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(storeId)
        ? prev.filter((id) => id !== storeId)
        : [...prev, storeId];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('exnav:favorites-updated'));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const sourceList: Store[] = tab === 'facilities' ? facilityStores : exhibitors;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceList.filter((item) => {
      if (tab !== 'facilities' && categoryId !== 'all' && item.category_id !== categoryId) {
        return false;
      }
      if (!q) return true;
      return [item.name, item.description, item.categories?.name, item.floor]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sourceList, query, categoryId, tab]);

  const activeItem =
    filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null;

  if (!exhibition) return null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-5 sm:px-6 sm:py-8">
      {/* Sticky Search + Segmented Control */}
      <div className="sticky top-14 z-[200] -mx-4 bg-[#F4F3EE]/95 px-4 pb-3 pt-1 backdrop-blur-md sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:pb-5 sm:pt-0">
        <div
          role="tablist"
          aria-label="Explore exhibition directory"
          className="mb-3 grid grid-cols-3 rounded-[8px] border border-[#D6D3CB] bg-[#EAE8E1] p-1 sm:inline-grid sm:w-[340px]"
        >
          {(
            [
              { id: 'exhibitors', label: 'Exhibitors' },
              { id: 'booths', label: 'Booths' },
              { id: 'facilities', label: 'Facilities' },
            ] as const
          ).map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTab(item.id)}
                className={[
                  'h-9 cursor-pointer rounded-[6px] border-0 text-[12.5px] transition-colors',
                  isActive
                    ? 'bg-white font-bold text-[#111111] shadow-[0_1px_2px_rgba(17,17,17,0.08)]'
                    : 'bg-transparent font-medium text-[#57534E] hover:text-[#111111]',
                ].join(' ')}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${tab}...`}
              aria-label={`Search ${tab}`}
              className="h-11 w-full rounded-[8px] border border-[#D6D3CB] bg-white pl-9 pr-9 text-[14px] text-[#111111]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1 text-[#57534E]"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {tab !== 'facilities' && categories.length > 0 && (
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              aria-label="Filter by category"
              className="h-11 rounded-[8px] border border-[#D6D3CB] bg-white px-3 text-[13.5px] font-medium text-[#111111] sm:w-[210px]"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<StoreIcon size={26} />}
          title={sourceList.length === 0 ? `No ${tab} published yet` : `No matching ${tab}`}
          description={
            sourceList.length === 0
              ? `Published ${tab} for this exhibition will appear here.`
              : 'Try clearing your search or choosing a different category.'
          }
        />
      ) : (
        <div className="lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-8">
          {/* List Column */}
          <ul className="m-0 list-none divide-y divide-[#E2DFD7] border-t border-b border-[#E2DFD7] bg-white p-0">
            {filtered.map((item) => {
              const isSaved = savedIds.includes(item.id);
              const isSelected = activeItem?.id === item.id;
              const isMobileExpanded = selectedId === item.id;
              return (
                <li
                  key={item.id}
                  onClick={() =>
                    setSelectedId((prev) => (prev === item.id ? null : item.id))
                  }
                  className={[
                    'cursor-pointer px-4 py-3.5 transition-colors sm:px-5',
                    isSelected ? 'lg:bg-[#F4F3EE]' : 'hover:bg-[#F4F3EE]/50',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-bold text-[#111111]">
                          {item.name}
                        </span>
                        {item.categories?.name && (
                          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#0B7A71]">
                            {item.categories.name}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-[#57534E]">
                        {item.floor && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} className="text-[#E9411B]" />
                            Floor {item.floor}
                          </span>
                        )}
                        {tab === 'booths' && item.block_node_id && (
                          <span className="font-mono text-[11px]">
                            Assigned block
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaved(item.id);
                        }}
                        aria-label={isSaved ? `Remove ${item.name} from saved` : `Save ${item.name}`}
                        aria-pressed={isSaved}
                        className={[
                          'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border transition-colors',
                          isSaved
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : 'border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#111111]',
                        ].join(' ')}
                      >
                        {isSaved ? <Check size={15} /> : <Bookmark size={15} />}
                      </button>
                      <Link
                        to={`${basePath}/map?to=${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#0F9D92] px-3 text-[12.5px] font-bold text-white no-underline hover:bg-[#0B7A71] transition-colors"
                      >
                        <Navigation size={13} />
                        <span>Route</span>
                      </Link>
                    </div>
                  </div>

                  {isMobileExpanded && (
                    <div className="mt-3 space-y-3 border-t border-[#E2DFD7] pt-3 lg:hidden">
                      <p className="m-0 text-[13.5px] leading-relaxed text-[#57534E]">
                        {item.description ||
                          'Open the indoor map to view location details and get step-by-step walking directions.'}
                      </p>
                      <Link
                        to={`${basePath}/map?to=${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-[#E9411B] px-4 text-[13.5px] font-bold text-white no-underline hover:bg-[#D13612] transition-colors"
                      >
                        <Navigation size={15} />
                        <span>Navigate on Map</span>
                      </Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Desktop Detail Inspector Panel */}
          {activeItem && (
            <aside className="hidden lg:sticky lg:top-[88px] lg:block rounded-[10px] border border-[#111111] bg-white p-6">
              <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#57534E]">
                {activeItem.categories?.name || (tab === 'facilities' ? 'Facility' : 'Exhibitor')}
              </p>
              <h2 className="m-0 mt-1.5 text-[24px] font-extrabold tracking-[-0.025em] text-[#111111]">
                {activeItem.name}
              </h2>
              {activeItem.floor && (
                <p className="m-0 mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#111111]">
                  <MapPin size={14} className="text-[#E9411B]" />
                  Floor {activeItem.floor}
                </p>
              )}
              <p className="m-0 mt-4 text-[14px] leading-relaxed text-[#57534E]">
                {activeItem.description ||
                  'Open the indoor map to view location details and get step-by-step walking directions.'}
              </p>
              <div className="mt-6 flex flex-col gap-2.5 border-t border-[#E2DFD7] pt-5">
                <Link
                  to={`${basePath}/map?to=${activeItem.id}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#E9411B] px-4 text-[14px] font-bold text-white no-underline hover:bg-[#D13612] transition-colors"
                >
                  <Navigation size={15} />
                  <span>Navigate on Map</span>
                </Link>
                <button
                  type="button"
                  onClick={() => toggleSaved(activeItem.id)}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#D6D3CB] bg-white px-4 text-[13.5px] font-semibold text-[#111111] hover:border-[#111111] transition-colors"
                >
                  {savedIds.includes(activeItem.id) ? (
                    <>
                      <Check size={15} />
                      <span>Saved to Venue Pass</span>
                    </>
                  ) : (
                    <>
                      <Bookmark size={15} />
                      <span>Save Booth</span>
                    </>
                  )}
                </button>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
