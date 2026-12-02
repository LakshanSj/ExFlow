import { useEffect, useLayoutEffect, useState, lazy, Suspense } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  MapPin,
  Clock,
  Mic,
  Store,
  Navigation,
  Share2,
  QrCode,
  Check,
  Download,
  X,
} from 'lucide-react';
import {
  supabase,
  type Exhibition,
  type Store as StoreType,
  type ExhibitionEvent,
} from '../lib/supabase';
import { VisitorShell } from '../components/layout/VisitorShell';
import { Button, Card, Chip, EmptyState, Skeleton } from '../components/ui';
import { parseEventDescription } from '../utils/events';
import {
  findExhibitionBySlugOrId,
  getCanonicalExhibitionUrl,
  getExhibitionPublicPath,
} from '../utils/exhibitionSlug';
import { isFacilityStore } from '../utils/facilities';
import { isExhibitionPubliclyVisible } from '../utils/exhibitionPermissions';

const MapView = lazy(() => import('../components/MapView').then((m) => ({ default: m.MapView })));

function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return 'Dates TBA';
  try {
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
    if (start) return fmt(start);
    return `Until ${fmt(end!)}`;
  } catch {
    return start || end || '';
  }
}

export function ExhibitionDetailPage() {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const navigate = useNavigate();
  const routeKey = slug || id || '';

  const [exhibition, setExhibition] = useState<Exhibition | null>(null);
  const [stores, setStores] = useState<StoreType[]>([]);
  const [events, setEvents] = useState<ExhibitionEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [routeKey]);

  useEffect(() => {
    if (!routeKey) return;
    async function load() {
      try {
        setLoading(true);
        const { data: allEx, error: exErr } = await supabase
          .from('exhibitions')
          .select('*')
          .eq('is_active', true);

        if (exErr) throw exErr;

        const publicExhibitions = ((allEx || []) as Exhibition[]).filter(isExhibitionPubliclyVisible);
        const matched = findExhibitionBySlugOrId(publicExhibitions, routeKey);
        if (!matched) {
          setExhibition(null);
          return;
        }
        setExhibition(matched);

        const [storesRes, eventsRes] = await Promise.all([
          supabase
            .from('stores')
            .select(`
              *,
              categories:category_id (id, name, color),
              exhibitions:exhibition_id (id, title)
            `)
            .eq('exhibition_id', matched.id)
            .eq('is_active', true)
            .order('name'),
          supabase
            .from('exhibition_events')
            .select('*')
            .eq('exhibition_id', matched.id)
            .order('start_time', { ascending: true }),
        ]);

        const allStores = (storesRes.data || []) as StoreType[];
        setStores(allStores.filter((s) => !isFacilityStore(s)));
        setEvents((eventsRes.data || []) as ExhibitionEvent[]);
      } catch (err) {
        console.error('Error loading exhibition detail:', err);
        setExhibition(null);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [routeKey]);

  const canonicalUrl = exhibition ? getCanonicalExhibitionUrl(exhibition) : '';
  const publicPath = exhibition ? getExhibitionPublicPath(exhibition) : '';

  useEffect(() => {
    if (!isQrModalOpen || !canonicalUrl) return;
    QRCode.toDataURL(canonicalUrl, { width: 420, margin: 2, color: { dark: '#111111', light: '#FFFFFF' } })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [isQrModalOpen, canonicalUrl]);

  const handleShare = async () => {
    if (!exhibition) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: exhibition.title, url: canonicalUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <VisitorShell>
        <div className="visitor-container py-6 space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </VisitorShell>
    );
  }

  if (!exhibition) {
    return (
      <VisitorShell>
        <div className="visitor-container py-12">
          <EmptyState
            title="Exhibition unavailable"
            description="This exhibition may be unpublished, archived, or the link may be incorrect."
            actionLabel="Browse all exhibitions"
            onAction={() => navigate('/')}
          />
        </div>
      </VisitorShell>
    );
  }

  const parsedDesc = parseEventDescription(exhibition.description);
  const storeCategories = Array.from(
    new Map(stores.map((s) => s.categories).filter(Boolean).map((c) => [c!.id, c!])).values()
  );
  const filteredStores = activeCategoryFilter
    ? stores.filter((s) => s.category_id === activeCategoryFilter)
    : stores;

  return (
    <VisitorShell venueName={exhibition.title}>
      <div className="visitor-container py-5 sm:py-8 space-y-6 pb-24 lg:pb-8">
        {/* Back link */}
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#57534E] hover:text-[#111111] no-underline"
        >
          <ArrowLeft size={16} />
          All exhibitions
        </Link>

        {/* Hero Identity Card */}
        <Card padding="none" className="overflow-hidden border-[#111111]">
          {exhibition.image_url && (
            <div className="h-48 sm:h-60 w-full bg-[#111111] border-b border-[#D6D3CB]">
              <img
                src={exhibition.image_url}
                alt={exhibition.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-[4px] bg-[#E9411B] text-white text-[11px] font-bold uppercase tracking-wider">
                Published Exhibition
              </span>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#57534E] tabular-nums">
                <Calendar size={14} />
                {formatDateRange(exhibition.start_date, exhibition.end_date)}
              </span>
            </div>

            <div>
              <h1 className="text-[24px] sm:text-[30px] font-extrabold text-[#111111] tracking-tight leading-tight">
                {exhibition.title}
              </h1>
              {exhibition.location && (
                <p className="flex items-center gap-1.5 text-[14px] text-[#57534E] mt-1.5">
                  <MapPin size={15} className="text-[#E9411B] shrink-0" />
                  <span>{exhibition.location}</span>
                </p>
              )}
            </div>

            {parsedDesc.description && (
              <p className="text-[15px] text-[#57534E] leading-relaxed">
                {parsedDesc.description}
              </p>
            )}

            {/* Tabular Stats Strip */}
            <div className="grid grid-cols-3 border border-[#D6D3CB] rounded-[8px] overflow-hidden bg-[#F4F3EE]">
              <div className="p-3 border-r border-[#D6D3CB]">
                <div className="text-[20px] font-extrabold text-[#111111] tabular-nums">{stores.length}</div>
                <div className="text-[12px] text-[#57534E] font-medium">Exhibitors</div>
              </div>
              <div className="p-3 border-r border-[#D6D3CB]">
                <div className="text-[20px] font-extrabold text-[#111111] tabular-nums">{events.length}</div>
                <div className="text-[12px] text-[#57534E] font-medium">Schedule Items</div>
              </div>
              <div className="p-3">
                <div className="text-[14px] font-bold text-[#0F9D92] truncate">Active</div>
                <div className="text-[12px] text-[#57534E] font-medium">Status</div>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                to={`/map?exhibition=${exhibition.id}`}
                className="flex-1 min-w-[200px] flex items-stretch justify-between rounded-[8px] overflow-hidden bg-[#111111] text-white no-underline hover:bg-[#262626] transition-colors"
              >
                <span className="px-4 py-3 text-[14px] font-semibold flex items-center gap-2">
                  <Navigation size={16} />
                  Open Exhibition Map
                </span>
                <span className="w-12 bg-[#E9411B] flex items-center justify-center shrink-0">
                  <ArrowRight size={17} />
                </span>
              </Link>

              <Button
                variant="secondary"
                onClick={() => navigate(`/stores?exhibition=${exhibition.id}`)}
                leftIcon={<Store size={16} />}
              >
                Directory
              </Button>

              <Button
                variant="secondary"
                onClick={handleShare}
                leftIcon={copiedShare ? <Check size={16} className="text-[#16A34A]" /> : <Share2 size={16} />}
              >
                {copiedShare ? 'Copied' : 'Share'}
              </Button>

              <Button
                variant="secondary"
                onClick={() => setIsQrModalOpen(true)}
                leftIcon={<QrCode size={16} />}
              >
                QR
              </Button>
            </div>
          </div>
        </Card>

        {/* Venue Map Preview (when coordinates exist) */}
        {exhibition.latitude != null && exhibition.longitude != null && (
          <Card padding="none" className="overflow-hidden">
            <div className="px-4 py-3 border-b border-[#D6D3CB] flex items-center justify-between bg-white">
              <h2 className="text-[15px] font-bold text-[#111111]">Venue Location</h2>
              <Link
                to={`/map?exhibition=${exhibition.id}`}
                className="text-[13px] font-semibold text-[#111111] underline underline-offset-4 hover:text-[#E9411B]"
              >
                Full interactive map
              </Link>
            </div>
            <div className="h-56 w-full">
              <Suspense fallback={<Skeleton className="w-full h-full" />}>
                <MapView
                  latitude={exhibition.latitude}
                  longitude={exhibition.longitude}
                  stores={stores}
                  zoom={17}
                />
              </Suspense>
            </div>
          </Card>
        )}

        {/* Schedule Section (collapses when empty) */}
        {events.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[18px] font-bold text-[#111111]">Schedule</h2>
            <div className="space-y-2.5">
              {events.map((ev) => (
                <Card key={ev.id} padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#111111]">{ev.title}</h3>
                    {ev.description && (
                      <p className="text-[13px] text-[#57534E] mt-0.5">{ev.description}</p>
                    )}
                    <div className="flex flex-wrap gap-3 text-[12px] text-[#57534E] mt-1.5">
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} /> {ev.location}
                        </span>
                      )}
                      {ev.speaker && (
                        <span className="inline-flex items-center gap-1">
                          <Mic size={12} /> {ev.speaker}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#111111] bg-[#EAE8E1] px-2.5 py-1 rounded-[6px] tabular-nums shrink-0">
                    <Clock size={12} />
                    {new Date(ev.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Participating Exhibitors */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-[#111111]">
              Exhibitors ({filteredStores.length})
            </h2>
            {storeCategories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto exnav-no-scrollbar">
                <Chip
                  active={activeCategoryFilter === ''}
                  onClick={() => setActiveCategoryFilter('')}
                >
                  All
                </Chip>
                {storeCategories.map((c) => (
                  <Chip
                    key={c.id}
                    active={activeCategoryFilter === c.id}
                    onClick={() =>
                      setActiveCategoryFilter((prev) => (prev === c.id ? '' : c.id))
                    }
                  >
                    {c.name}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          {filteredStores.length === 0 ? (
            <EmptyState
              icon={<Store size={20} />}
              title="No exhibitors published yet"
              description="Exhibitor listings for this event will appear here once published."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredStores.map((st) => (
                <Link
                  key={st.id}
                  to={`/stores/${st.id}`}
                  className="flex items-center gap-3 p-3.5 rounded-[10px] bg-white border border-[#D6D3CB] hover:border-[#111111] transition-colors no-underline text-[#111111]"
                >
                  <div className="w-10 h-10 rounded-[8px] bg-[#F4F3EE] border border-[#D6D3CB] flex items-center justify-center shrink-0 overflow-hidden">
                    {st.logo_url ? (
                      <img src={st.logo_url} alt={st.name} className="w-full h-full object-cover" />
                    ) : (
                      <Store size={18} className="text-[#57534E]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold truncate">{st.name}</div>
                    <div className="text-[12px] text-[#57534E] truncate">
                      {st.categories?.name || 'Exhibitor'} · {st.floor || 'Ground'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* QR Code Modal */}
      {isQrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exhibition QR Code"
          className="fixed inset-0 z-[2000] bg-black/50 flex items-center justify-center p-4"
        >
          <Card padding="lg" className="w-full max-w-sm text-center space-y-4 border-[#111111]">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#111111]">Exhibition QR</h3>
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                aria-label="Close QR dialog"
                className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#57534E] hover:bg-[#EAE8E1] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-[13px] text-[#57534E]">{exhibition.title}</p>
            {qrDataUrl && (
              <div className="p-3 bg-white border border-[#D6D3CB] rounded-[8px] inline-block">
                <img src={qrDataUrl} alt={`QR code for ${exhibition.title}`} className="w-48 h-48 block" />
              </div>
            )}
            <code className="block text-[12px] text-[#57534E] break-all bg-[#F4F3EE] p-2 rounded-[6px]">
              {publicPath}
            </code>
            <div className="flex gap-2">
              <Button
                variant="primary"
                fullWidth
                leftIcon={<Download size={15} />}
                onClick={() => {
                  if (!qrDataUrl) return;
                  const link = document.createElement('a');
                  link.href = qrDataUrl;
                  link.download = `${exhibition.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
                  link.click();
                }}
              >
                Save PNG
              </Button>
              <Button variant="secondary" fullWidth onClick={handleShare}>
                {copiedShare ? 'Copied' : 'Copy Link'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </VisitorShell>
  );
}
