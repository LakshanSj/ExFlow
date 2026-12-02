import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Calendar,
  Compass,
  Copy,
  Check,
  Download,
  Grid,
  Map as MapIcon,
  MapPin,
  Megaphone,
  QrCode,
  Store,
  Coffee,
  X,
} from 'lucide-react';
import { VisitorShell } from './VisitorShell';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { Button, EmptyState, Skeleton } from '../ui';
import { getCanonicalExhibitionUrl } from '../../utils/exhibitionSlug';
import { getEffectiveExhibitionStatus } from '../../utils/exhibitionPermissions';

export function ExhibitionVisitorLayout() {
  const navigate = useNavigate();
  const { exhibition, venue, basePath, loading, error } = useVisitorExhibition();
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const canonicalUrl = exhibition ? getCanonicalExhibitionUrl(exhibition) : '';

  useEffect(() => {
    if (!isQrOpen || !canonicalUrl) return;
    QRCode.toDataURL(canonicalUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [isQrOpen, canonicalUrl]);

  const handleCopy = async () => {
    if (!canonicalUrl) return;
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <VisitorShell venueName="ExFlow">
        <div className="visitor-container py-8 space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </VisitorShell>
    );
  }

  if (error || !exhibition) {
    return (
      <VisitorShell venueName="ExFlow">
        <div className="visitor-container py-12">
          <EmptyState
            icon={<Compass size={30} />}
            title="Exhibition Not Found or Unavailable"
            description={
              error ||
              'This exhibition may be unpublished, archived, or the link is invalid.'
            }
            actionLabel="Browse Published Exhibitions"
            onAction={() => navigate('/')}
          />
        </div>
      </VisitorShell>
    );
  }

  const navItems = [
    { label: 'Overview', to: basePath, icon: Compass, end: true },
    { label: 'Events', to: `${basePath}/events`, icon: Calendar, end: false },
    { label: 'Exhibitors', to: `${basePath}/exhibitors`, icon: Store, end: false },
    { label: 'Booths', to: `${basePath}/booths`, icon: Grid, end: false },
    { label: 'Map', to: `${basePath}/map`, icon: MapIcon, end: false },
    { label: 'Facilities', to: `${basePath}/facilities`, icon: Coffee, end: false },
    { label: 'Announcements', to: `${basePath}/announcements`, icon: Megaphone, end: false },
  ];

  const status = getEffectiveExhibitionStatus(exhibition);
  const venueLabel = venue?.name || exhibition.location || 'Venue TBA';

  return (
    <VisitorShell venueName={exhibition.title}>
      {/* Persistent Exhibition Context Header & Sub-Navigation */}
      <div className="bg-white border-b border-[#D6D3CB]">
        <div className="visitor-container py-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#D6D3CB] bg-[#F4F3EE] text-[12px] font-semibold text-[#111111] no-underline hover:border-[#111111] shrink-0"
              >
                <ArrowLeft size={13} />
                <span>All Exhibitions</span>
              </Link>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: exhibition.brand_color || '#E9411B' }}
                    aria-hidden="true"
                  />
                  <span className="text-[15px] sm:text-[16px] font-extrabold text-[#111111] truncate">
                    {exhibition.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#111111] text-white text-[10px] font-bold uppercase tracking-wider">
                    {status === 'active' ? 'Live Now' : 'Published'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11.5px] text-[#57534E] mt-0.5">
                  <MapPin size={11} className="text-[#E9411B] shrink-0" />
                  <span className="truncate">{venueLabel}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsQrOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#111111] bg-white text-[12px] font-bold text-[#111111] cursor-pointer hover:bg-[#111111] hover:text-white transition-colors"
            >
              <QrCode size={14} />
              <span>Share / QR</span>
            </button>
          </div>

          {/* Exhibition Sub-Nav */}
          <nav
            aria-label={`${exhibition.title} sections`}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          >
            {navItems.map(({ label, to, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  [
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12.5px] font-semibold whitespace-nowrap no-underline transition-colors shrink-0',
                    isActive
                      ? 'bg-[#E9411B] text-white'
                      : 'bg-[#F4F3EE] text-[#111111] hover:bg-[#EAE7E0]',
                  ].join(' ')
                }
              >
                <Icon size={13} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </div>

      {/* Scoped Exhibition Page Content */}
      <Outlet />

      {/* Share / QR Modal */}
      {isQrOpen && (
        <div
          className="fixed inset-0 z-[1500] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setIsQrOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#111111] rounded-[12px] p-6 shadow-[6px_6px_0_0_#111111]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[16px] font-extrabold m-0">Share Exhibition</h2>
              <button
                type="button"
                onClick={() => setIsQrOpen(false)}
                className="p-1 rounded border border-[#D6D3CB] bg-white cursor-pointer"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="text-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`${exhibition.title} QR Code`}
                  className="w-48 h-48 mx-auto mb-3 border border-[#D6D3CB] rounded-[8px]"
                />
              )}
              <p className="text-[12px] text-[#57534E] break-all bg-[#F4F3EE] p-2 rounded-[6px] mb-3">
                {canonicalUrl}
              </p>
              <div className="flex justify-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </Button>
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`${exhibition.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`}
                    className="no-underline"
                  >
                    <Button variant="primary" size="sm">
                      <Download size={14} />
                      <span>Download QR</span>
                    </Button>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </VisitorShell>
  );
}
