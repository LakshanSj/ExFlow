import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Copy,
  Check,
  Download,
  ExternalLink,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import { supabase, type Exhibition } from '../../lib/supabase';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { getCanonicalExhibitionUrl, getExhibitionPublicPath } from '../../utils/exhibitionSlug';

export function AdminQrCenterPage() {
  const { exhibitions: contextExhibitions, selectedExhibitionId, selectExhibition } = useExhibition();
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [selectedId, setSelectedId] = useState<string>(selectedExhibitionId || '');
  const [loading, setLoading] = useState(true);
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (selectedExhibitionId) {
      setSelectedId(selectedExhibitionId);
    }
  }, [selectedExhibitionId]);

  useEffect(() => {
    if (contextExhibitions.length > 0) {
      setExhibitions(contextExhibitions);
      setSelectedId((prev) => prev || selectedExhibitionId || contextExhibitions[0].id);
      setLoading(false);
      return;
    }
    async function load() {
      try {
        setLoading(true);
        const { data } = await supabase
          .from('exhibitions')
          .select('*')
          .order('start_date', { ascending: true });
        const list = (data || []) as Exhibition[];
        setExhibitions(list);
        if (list.length > 0) {
          setSelectedId((prev) => prev || list[0].id);
        }
      } catch (err) {
        console.error('Error loading exhibitions for QR center:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [contextExhibitions, selectedExhibitionId]);

  const selectedExhibition = exhibitions.find((e) => e.id === selectedId) || null;
  const canonicalUrl = selectedExhibition ? getCanonicalExhibitionUrl(selectedExhibition) : '';
  const publicPath = selectedExhibition ? getExhibitionPublicPath(selectedExhibition) : '';

  useEffect(() => {
    if (!canonicalUrl) {
      setQrPngUrl('');
      setQrSvg('');
      return;
    }
    let cancelled = false;
    Promise.all([
      QRCode.toDataURL(canonicalUrl, { width: 512, margin: 2, color: { dark: '#111111', light: '#FFFFFF' } }),
      QRCode.toString(canonicalUrl, { type: 'svg', margin: 2, color: { dark: '#111111', light: '#FFFFFF' } }),
    ])
      .then(([png, svg]) => {
        if (!cancelled) {
          setQrPngUrl(png);
          setQrSvg(svg);
        }
      })
      .catch((err) => console.error('QR generation error:', err));

    return () => {
      cancelled = true;
    };
  }, [canonicalUrl]);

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

  const handleDownloadPng = () => {
    if (!qrPngUrl || !selectedExhibition) return;
    const link = document.createElement('a');
    link.href = qrPngUrl;
    link.download = `${selectedExhibition.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!qrSvg || !selectedExhibition) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedExhibition.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="admin-page">
      <AdminPageHeader
        title="Exhibition Share & QR Center"
        subtitle="Distribute canonical exhibition URLs and print-ready QR codes for signage and flyers"
      />

      {loading ? (
        <div className="stat-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--admin-text-muted)' }}>
          Loading exhibitions...
        </div>
      ) : exhibitions.length === 0 ? (
        <div className="stat-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <QrCode size={32} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 0.35rem' }}>No Exhibitions Yet</h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--admin-text-muted)', margin: 0 }}>
            Create and publish an exhibition first to generate its canonical public URL and QR code.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
          {/* Controls & Canonical URL */}
          <section className="stat-card" style={{ display: 'grid', gap: '1rem', padding: '1.25rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="qr-exhibition-select">Select Exhibition</label>
              <select
                id="qr-exhibition-select"
                className="form-input"
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  selectExhibition(e.target.value || null);
                }}
              >
                {exhibitions.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.is_active ? 'Published' : 'Draft / Archived'})
                  </option>
                ))}
              </select>
            </div>

            {selectedExhibition && !selectedExhibition.is_active && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem',
                  borderRadius: '8px',
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  color: '#92400E',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                <AlertTriangle size={16} />
                <span>This exhibition is currently unpublished. Visitors scanning this QR will see an unavailable notice until published.</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Canonical Public URL</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  readOnly
                  className="form-input"
                  value={canonicalUrl}
                  style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <a
                href={publicPath}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm"
                style={{ border: '1px solid var(--admin-border)' }}
              >
                <ExternalLink size={14} />
                Open Public Page
              </a>
              <button type="button" className="btn btn-ghost btn-sm" style={{ border: '1px solid var(--admin-border)' }} onClick={handleDownloadPng} disabled={!qrPngUrl}>
                <Download size={14} />
                Download PNG
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ border: '1px solid var(--admin-border)' }} onClick={handleDownloadSvg} disabled={!qrSvg}>
                <Download size={14} />
                Download SVG
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ border: '1px solid var(--admin-border)' }} onClick={() => window.print()}>
                <Printer size={14} />
                Print Card
              </button>
            </div>
          </section>

          {/* Print-ready QR Preview Card */}
          {selectedExhibition && (
            <section
              className="stat-card"
              style={{
                padding: '1.75rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: '0.75rem',
                border: '1px solid #111111',
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--admin-text-muted)' }}>
                Scan to Navigate Exhibition
              </span>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>{selectedExhibition.title}</h2>
              {selectedExhibition.location && (
                <p style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted)', margin: 0 }}>
                  {selectedExhibition.location}
                </p>
              )}
              {qrPngUrl && (
                <div style={{ padding: '0.75rem', background: '#FFFFFF', border: '1px solid #E4E7EC', borderRadius: '8px' }}>
                  <img src={qrPngUrl} alt={`QR code for ${selectedExhibition.title}`} style={{ width: 200, height: 200, display: 'block' }} />
                </div>
              )}
              <code style={{ fontSize: '0.75rem', color: '#475467', wordBreak: 'break-all' }}>{publicPath}</code>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
