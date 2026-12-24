import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  Compass,
  Copy,
  Download,
  Grid,
  LayoutGrid,
  Map as MapIcon,
  QrCode,
  Shield,
  Store,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLiveBroadcast } from '../../contexts/LiveBroadcastContext';
import { useHasAdminAccess } from '../../hooks/useHasAdminAccess';
import { getCanonicalExhibitionUrl } from '../../utils/exhibitionSlug';
import type { Exhibition, Venue } from '../../lib/supabase';
import '../../styles/visitor-theme.css';

const FAVORITES_STORAGE_KEY = 'exhibition_selected_stalls_v1';

function readSavedCount(): number {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export interface PreviewShellProps {
  mode: 'global' | 'exhibition';
  children: ReactNode;
  fullBleed?: boolean;
  exhibition?: Exhibition | null;
  venue?: Venue | null;
  basePath?: string;
}

/**
 * Isolated Direction C — Hybrid Venue Pass shell.
 * Guarantees exactly one top bar on desktop and one contextual 4-tab bottom bar on mobile.
 * Keeps admin access outside the primary visitor navigation.
 */
export function PreviewShell({
  mode,
  children,
  fullBleed = false,
  exhibition = null,
  venue = null,
  basePath = '/',
}: PreviewShellProps) {
  const { pathname } = useLocation();
  const { user, profile } = useAuth();
  const hasAdminAccess = useHasAdminAccess();
  const { activeBroadcast, isPlaying, handleListen, handleMute } = useLiveBroadcast();
  const exhibitionBroadcast =
    mode === 'exhibition' &&
    exhibition &&
    activeBroadcast &&
    activeBroadcast.exhibition_id === exhibition.id
      ? activeBroadcast
      : null;
  const [savedCount, setSavedCount] = useState<number>(() => readSavedCount());
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sync = () => setSavedCount(readSavedCount());
    window.addEventListener('storage', sync);
    window.addEventListener('exnav:favorites-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('exnav:favorites-updated', sync);
    };
  }, []);

  const canonicalUrl = exhibition ? getCanonicalExhibitionUrl(exhibition) : '';

  useEffect(() => {
    if (!qrOpen || !canonicalUrl) return;
    QRCode.toDataURL(canonicalUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [qrOpen, canonicalUrl]);

  const handleCopy = async () => {
    if (!canonicalUrl) return;
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  interface NavItem {
    label: string;
    to: string;
    icon: typeof Compass;
    active: boolean;
    badge?: number;
  }

  const globalNav: NavItem[] = [
    {
      label: 'Discover',
      to: '/',
      icon: Compass,
      active: pathname === '/',
    },
    {
      label: 'Exhibitions',
      to: '/exhibitions',
      icon: LayoutGrid,
      active: pathname === '/exhibitions',
    },
    {
      label: 'Map',
      to: '/map',
      icon: MapIcon,
      active: pathname === '/map',
    },
    {
      label: 'Saved',
      to: '/saved',
      icon: Bookmark,
      active: pathname === '/saved',
      badge: savedCount > 0 ? savedCount : undefined,
    },
  ];

  const exhibitionNav: NavItem[] = [
    {
      label: 'Overview',
      to: basePath,
      icon: Compass,
      active:
        pathname === basePath ||
        pathname === `${basePath}/` ||
        (!pathname.includes('/explore') &&
          !pathname.includes('/map') &&
          !pathname.includes('/schedule') &&
          !pathname.includes('/announcements')),
    },
    {
      label: 'Explore',
      to: `${basePath}/explore`,
      icon: Grid,
      active: pathname.startsWith(`${basePath}/explore`),
    },
    {
      label: 'Map',
      to: `${basePath}/map`,
      icon: MapIcon,
      active: pathname.startsWith(`${basePath}/map`),
    },
    {
      label: 'Schedule',
      to: `${basePath}/schedule`,
      icon: CalendarDays,
      active: pathname.startsWith(`${basePath}/schedule`),
    },
  ];

  const navItems = mode === 'exhibition' ? exhibitionNav : globalNav;
  const venueLine = venue
    ? `${venue.name}${venue.location ? ` · ${venue.location}` : ''}`
    : exhibition?.location || '';

  return (
    <div className={fullBleed ? 'h-[100dvh] flex flex-col overflow-hidden bg-[#F4F3EE] text-[#111111]' : 'exnav-preview-shell'}>
      {/* Single Sticky Top Header */}
      <header className="sticky top-0 z-[1100] shrink-0 bg-[#F4F3EE]/95 backdrop-blur-md border-b border-[#E2DFD7]">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          {mode === 'exhibition' && exhibition ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                to="/"
                aria-label="Back to all exhibitions"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#D6D3CB] bg-white text-[#111111] no-underline hover:bg-[#EAE8E1] transition-colors"
              >
                <ArrowLeft size={16} />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: exhibition.brand_color || '#E9411B' }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[14px] font-extrabold tracking-tight text-[#111111] sm:text-[15px]">
                    {exhibition.title}
                  </span>
                </div>
                {venueLine && (
                  <p className="m-0 truncate text-[11px] font-medium text-[#57534E]">
                    {venueLine}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <Link
              to="/"
              className="flex items-center gap-1.5 text-[#111111] no-underline"
            >
              <span className="text-[19px] font-extrabold tracking-[-0.03em]">
                ExFlow
              </span>
              <span
                className="h-2 w-2 rounded-[2px] bg-[#E9411B]"
                aria-hidden="true"
              />
            </Link>
          )}

          {/* Desktop Navigation (Single Row) */}
          <nav
            aria-label={mode === 'exhibition' ? 'Exhibition navigation' : 'Global preview navigation'}
            className="hidden lg:flex items-center gap-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/' || item.to === basePath}
                  aria-current={item.active ? 'page' : undefined}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-[13.5px] no-underline transition-colors',
                    item.active
                      ? 'bg-[#111111] font-semibold text-white'
                      : 'font-medium text-[#57534E] hover:bg-[#EAE8E1] hover:text-[#111111]',
                  ].join(' ')}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="ml-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E9411B] px-1 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Utility Action (Admin / Account stay outside mobile bottom nav) */}
          <div className="flex shrink-0 items-center gap-2">
            {mode === 'exhibition' && exhibition ? (
              <>
                {exhibitionBroadcast && (
                  <button
                    type="button"
                    data-broadcast-mute-btn="true"
                    onClick={isPlaying ? handleMute : handleListen}
                    aria-label={isPlaying ? 'Mute live broadcast' : 'Unmute live broadcast'}
                    title={isPlaying ? 'Mute live broadcast' : 'Unmute live broadcast'}
                    aria-pressed={!isPlaying}
                    className={
                      isPlaying
                        ? 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-[#E9411B] text-white hover:bg-[#D13612] transition-colors'
                        : 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#111111] hover:text-[#111111] transition-colors'
                    }
                  >
                    {isPlaying ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  </button>
                )}
                {savedCount > 0 && (
                  <Link
                    to="/saved"
                    aria-label={`View ${savedCount} saved booths`}
                    className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#D6D3CB] bg-white text-[#111111] no-underline hover:border-[#111111] transition-colors"
                  >
                    <Bookmark size={15} />
                    <span className="absolute -right-1 -top-1 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#E9411B] px-1 text-[9.5px] font-bold text-white">
                      {savedCount}
                    </span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  aria-label="Share exhibition QR code"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#D6D3CB] bg-white px-2.5 text-[12px] font-bold text-[#111111] cursor-pointer hover:border-[#111111] hover:bg-[#EAE8E1] transition-colors"
                >
                  <QrCode size={14} />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </>
            ) : hasAdminAccess ? (
              <a
                href="/admin/"
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#10233F] px-3 text-[12px] font-semibold text-white no-underline hover:bg-[#172B4D] transition-colors"
              >
                <Shield size={14} />
                <span>Admin</span>
              </a>
            ) : profile?.role === 'store_admin' ? (
              <Link
                to="/exhibitor"
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#EBF7F6] px-3 text-[12px] font-semibold text-[#0B7A71] no-underline hover:bg-[#0F9D92]/20 transition-colors"
              >
                <Store size={14} />
                <span className="hidden sm:inline">Exhibitor</span>
              </Link>
            ) : user ? (
              <Link
                to="/profile"
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#D6D3CB] bg-white px-3 text-[12px] font-semibold text-[#111111] no-underline hover:border-[#111111] transition-colors"
              >
                <User size={14} />
                <span className="hidden sm:inline">Profile</span>
              </Link>
            ) : (
              <a
                href="/admin/login"
                className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#D6D3CB] bg-white px-3 text-[12px] font-semibold text-[#57534E] no-underline hover:border-[#111111] hover:text-[#111111] transition-colors"
              >
                <User size={14} />
                <span>Sign In</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={fullBleed ? 'relative flex-1 min-h-0' : 'flex-1'}>
        {children}
      </main>

      {/* Mobile Contextual 4-Tab Bottom Navigation (< 1024px) */}
      <nav
        aria-label={mode === 'exhibition' ? 'Exhibition mobile navigation' : 'Mobile preview navigation'}
        className="lg:hidden fixed inset-x-0 bottom-0 z-[1200] bg-white/98 backdrop-blur-md border-t border-[#D6D3CB] exnav-safe-bottom"
      >
        <div className="grid h-[64px] grid-cols-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/' || item.to === basePath}
                aria-current={item.active ? 'page' : undefined}
                className={[
                  'relative flex min-h-[48px] flex-col items-center justify-center gap-1 no-underline transition-colors',
                  item.active
                    ? 'text-[#E9411B] font-bold'
                    : 'text-[#57534E] font-medium',
                ].join(' ')}
              >
                {item.active && (
                  <span
                    className="absolute top-0 h-[2.5px] w-8 rounded-b-full bg-[#E9411B]"
                    aria-hidden="true"
                  />
                )}
                <div className="relative">
                  <Icon size={20} strokeWidth={item.active ? 2.4 : 1.8} />
                  {item.badge ? (
                    <span className="absolute -right-2.5 -top-1.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#E9411B] px-1 text-[9.5px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] leading-none">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Share / QR Modal (Exhibition mode) */}
      {qrOpen && exhibition && (
        <div
          className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-[12px] border border-[#111111] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="m-0 text-[16px] font-extrabold text-[#111111]">
                Share Venue Pass
              </h2>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Close share dialog"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[#D6D3CB] bg-white text-[#111111]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="text-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`${exhibition.title} QR code`}
                  className="mx-auto mb-3 h-48 w-48 rounded-[8px] border border-[#E2DFD7]"
                />
              )}
              <p className="mb-3 break-all rounded-[6px] bg-[#F4F3EE] p-2.5 text-[11.5px] text-[#57534E]">
                {canonicalUrl}
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D6D3CB] bg-white px-4 text-[13px] font-semibold text-[#111111]"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`${exhibition.slug || 'exhibition'}-qr.png`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#111111] px-4 text-[13px] font-semibold text-white no-underline"
                  >
                    <Download size={14} />
                    <span>Save QR</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
