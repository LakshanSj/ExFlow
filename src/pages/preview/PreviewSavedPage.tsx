import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, MapPin, Navigation, Trash2 } from 'lucide-react';
import { supabase, type Store } from '../../lib/supabase';
import { PreviewShell } from './PreviewShell';
import { EmptyState, Skeleton } from '../../components/ui';

const FAVORITES_STORAGE_KEY = 'exhibition_selected_stalls_v1';

interface SavedStoreRow extends Store {
  exhibitions?: { id: string; slug?: string | null; title: string } | null;
}

function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function PreviewSavedPage() {
  const navigate = useNavigate();
  const [ids, setIds] = useState<string[]>(() => readSavedIds());
  const [items, setItems] = useState<SavedStoreRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const savedIds = readSavedIds();
      setIds(savedIds);
      if (savedIds.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('stores')
          .select('*, categories:category_id(id, name, color), exhibitions:exhibition_id(id, slug, title)')
          .in('id', savedIds);
        if (!error && active) {
          setItems((data || []) as SavedStoreRow[]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleRemove = (storeId: string) => {
    const next = ids.filter((id) => id !== storeId);
    setIds(next);
    setItems((prev) => prev.filter((item) => item.id !== storeId));
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('exnav:favorites-updated'));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <PreviewShell mode="global">
      <div className="mx-auto max-w-[920px] px-4 py-6 sm:px-6 sm:py-10">
        <header className="mb-6 pb-4 border-b border-[#E2DFD7]">
          <p className="m-0 text-[11px] font-bold uppercase tracking-[0.1em] text-[#57534E]">
            Your Venue Pass
          </p>
          <h1 className="m-0 mt-1 text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-[#111111]">
            Saved Booths &amp; Stops
          </h1>
          <p className="m-0 mt-1.5 text-[14px] text-[#57534E]">
            Stored locally on this device. Tap any saved stop to jump straight to its floor map.
          </p>
        </header>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bookmark size={26} />}
            title="No saved booths yet"
            description="Bookmark exhibitors, booths, or facilities while exploring an exhibition to build your quick-access list."
            actionLabel="Browse Exhibitions"
            onAction={() => navigate('/')}
          />
        ) : (
          <ul className="m-0 list-none divide-y divide-[#E2DFD7] border-t border-b border-[#E2DFD7] bg-white p-0">
            {items.map((item) => {
              const exKey = item.exhibitions?.slug || item.exhibitions?.id;
              const mapHref = exKey
                ? `/exhibitions/${exKey}/map?to=${item.id}`
                : `/map?to=${item.id}`;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5"
                >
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
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#57534E]">
                      {item.exhibitions?.title && (
                        <span>{item.exhibitions.title}</span>
                      )}
                      {item.floor && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-[#E9411B]" />
                          Floor {item.floor}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      to={mapHref}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#0F9D92] px-3 text-[12.5px] font-bold text-white no-underline hover:bg-[#0B7A71] transition-colors"
                    >
                      <Navigation size={13} />
                      <span className="hidden sm:inline">Route</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`Remove ${item.name} from saved`}
                      className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#E11D48] hover:text-[#E11D48] transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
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
