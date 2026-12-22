import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Save,
  Calendar,
  Clock,
  Plus,
  Trash2,
  Edit2,
  Upload,
  X,
  CheckCircle2,
  Building2,
  QrCode,
  ExternalLink,
  MapPin,
  Copy,
  Check,
} from 'lucide-react';
import {
  supabase,
  type ExhibitionEvent,
  type ExhibitionStatus,
} from '../../lib/supabase';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ExhibitionWorkspaceGuard } from '../../components/admin/ExhibitionWorkspaceGuard';
import { VenuePickerMap } from '../../components/admin/VenuePickerMap';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import {
  EXHIBITION_STATUS_META,
  getEffectiveExhibitionStatus,
  isExhibitionPubliclyVisible,
} from '../../utils/exhibitionPermissions';
import { getCanonicalExhibitionUrl, getExhibitionPublicPath } from '../../utils/exhibitionSlug';
import { formatEventDescription, parseEventDescription } from '../../utils/events';

const DETAILS_STEPS = [
  { id: 1, title: 'Basic Information' },
  { id: 2, title: 'Venue & Map' },
  { id: 3, title: 'Review & Publish' },
] as const;

interface ExhibitionWorkspacePageProps {
  section: 'details' | 'schedule' | 'settings';
}

export function ExhibitionWorkspacePage({ section }: ExhibitionWorkspacePageProps) {
  const navigate = useNavigate();
  const {
    selectedExhibition,
    venues,
    canManageSelected,
    isAdministrator,
    refreshExhibitions,
  } = useExhibition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [openingTime, setOpeningTime] = useState('');
  const [closingTime, setClosingTime] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [brandColor, setBrandColor] = useState('#E9411B');
  const [status, setStatus] = useState<ExhibitionStatus>('published');
  const [venueId, setVenueId] = useState('');
  const [selectedFloors, setSelectedFloors] = useState<string[]>([]);

  const [events, setEvents] = useState<ExhibitionEvent[]>([]);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [newEventSpeaker, setNewEventSpeaker] = useState('');
  const [newEventStart, setNewEventStart] = useState('');
  const [newEventEnd, setNewEventEnd] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [newEventImageUrl, setNewEventImageUrl] = useState('');
  const [uploadingNewEventImage, setUploadingNewEventImage] = useState(false);

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editEventTitle, setEditEventTitle] = useState('');
  const [editEventLocation, setEditEventLocation] = useState('');
  const [editEventSpeaker, setEditEventSpeaker] = useState('');
  const [editEventStart, setEditEventStart] = useState('');
  const [editEventEnd, setEditEventEnd] = useState('');
  const [editEventDescription, setEditEventDescription] = useState('');
  const [editEventImageUrl, setEditEventImageUrl] = useState('');
  const [editEventPrice, setEditEventPrice] = useState('');
  const [editEventOffers, setEditEventOffers] = useState('');
  const [uploadingEditEventImage, setUploadingEditEventImage] = useState(false);
  const [savingEditEvent, setSavingEditEvent] = useState(false);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [detailsStep, setDetailsStep] = useState<number>(1);
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!selectedExhibition) return;
    setTitle(selectedExhibition.title || '');
    setDescription(selectedExhibition.description || '');
    setStartDate(selectedExhibition.start_date || '');
    setEndDate(selectedExhibition.end_date || '');
    setOpeningTime(selectedExhibition.opening_time || '');
    setClosingTime(selectedExhibition.closing_time || '');
    setContactEmail(selectedExhibition.contact_email || '');
    setContactPhone(selectedExhibition.contact_phone || '');
    setImageUrl(selectedExhibition.image_url || '');
    setBrandColor(selectedExhibition.brand_color || '#E9411B');
    setStatus(getEffectiveExhibitionStatus(selectedExhibition));
    setVenueId(selectedExhibition.venue_id || '');
    setSelectedFloors(selectedExhibition.selected_floors || []);

    supabase
      .from('exhibition_events')
      .select('*')
      .eq('exhibition_id', selectedExhibition.id)
      .order('start_time', { ascending: true })
      .then(({ data }) => setEvents((data || []) as ExhibitionEvent[]));
  }, [selectedExhibition]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveDetailsOrSettings = async () => {
    if (!selectedExhibition || !canManageSelected) return;
    setSaving(true);
    try {
      const linkedVenue = venues.find((v) => v.id === venueId) || null;
      const isActive = status === 'published' || status === 'active';
      const { error } = await supabase
        .from('exhibitions')
        .update({
          title: title.trim() || selectedExhibition.title,
          description: description.trim() || null,
          start_date: startDate || null,
          end_date: endDate || null,
          opening_time: openingTime || null,
          closing_time: closingTime || null,
          contact_email: contactEmail.trim() || null,
          contact_phone: contactPhone.trim() || null,
          image_url: imageUrl.trim() || null,
          brand_color: brandColor,
          status,
          is_active: isActive,
          venue_id: venueId || null,
          location: linkedVenue ? (linkedVenue.location || linkedVenue.name) : selectedExhibition.location,
          latitude: linkedVenue ? linkedVenue.latitude : selectedExhibition.latitude,
          longitude: linkedVenue ? linkedVenue.longitude : selectedExhibition.longitude,
          selected_floors: selectedFloors,
        })
        .eq('id', selectedExhibition.id);

      if (error) throw error;
      await refreshExhibitions();
      showToast('Exhibition changes saved.');
    } catch (err) {
      console.error('Failed to update exhibition:', err);
    } finally {
      setSaving(false);
    }
  };

  const toLocalDateTimeInput = (iso: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const fileToCompressedDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) {
          reject(new Error('Empty image data.'));
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(result);
        img.onload = () => {
          const maxDim = 960;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    });

  const uploadEventImage = async (file: File, target: 'new' | 'edit') => {
    if (target === 'new') setUploadingNewEventImage(true);
    else setUploadingEditEventImage(true);

    try {
      let resolvedUrl = '';
      try {
        const ext = file.name.split('.').pop() || 'png';
        const path = `events/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from('store-assets').upload(path, file);
        if (upErr) throw upErr;
        const { data } = supabase.storage.from('store-assets').getPublicUrl(path);
        resolvedUrl = data.publicUrl;
      } catch {
        // Fallback when Supabase storage RLS restricts non-global-admin uploads
        resolvedUrl = await fileToCompressedDataUrl(file);
      }

      if (target === 'new') setNewEventImageUrl(resolvedUrl);
      else setEditEventImageUrl(resolvedUrl);
      showToast('Event image ready.');
    } catch (err) {
      console.error('Event image upload failed:', err);
      showToast(err instanceof Error ? err.message : 'Event image upload failed.');
    } finally {
      if (target === 'new') setUploadingNewEventImage(false);
      else setUploadingEditEventImage(false);
    }
  };

  const handleAddEvent = async () => {
    if (!selectedExhibition || !newEventTitle.trim()) return;
    const start = newEventStart
      ? new Date(newEventStart).toISOString()
      : new Date().toISOString();
    const end = newEventEnd
      ? new Date(newEventEnd).toISOString()
      : new Date(Date.now() + 3600000).toISOString();

    const encodedDescription = formatEventDescription(
      newEventDescription,
      '',
      '',
      newEventImageUrl
    );

    const { data, error } = await supabase
      .from('exhibition_events')
      .insert({
        exhibition_id: selectedExhibition.id,
        title: newEventTitle.trim(),
        description: encodedDescription || null,
        location: newEventLocation.trim() || null,
        speaker: newEventSpeaker.trim() || null,
        start_time: start,
        end_time: end,
      })
      .select()
      .single();

    if (!error && data) {
      setEvents((prev) => [...prev, data as ExhibitionEvent]);
      setNewEventTitle('');
      setNewEventLocation('');
      setNewEventSpeaker('');
      setNewEventStart('');
      setNewEventEnd('');
      setNewEventDescription('');
      setNewEventImageUrl('');
      showToast('Event added.');
    }
  };

  const handleStartEditEvent = (ev: ExhibitionEvent) => {
    const parsed = parseEventDescription(ev.description);
    setEditingEventId(ev.id);
    setEditEventTitle(ev.title || '');
    setEditEventLocation(ev.location || '');
    setEditEventSpeaker(ev.speaker || '');
    setEditEventStart(toLocalDateTimeInput(ev.start_time));
    setEditEventEnd(toLocalDateTimeInput(ev.end_time));
    setEditEventDescription(parsed.description);
    setEditEventImageUrl(parsed.imageUrl);
    setEditEventPrice(parsed.price);
    setEditEventOffers(parsed.offers);
  };

  const handleCancelEditEvent = () => {
    setEditingEventId(null);
  };

  const handleSaveEditEvent = async () => {
    if (!editingEventId || !editEventTitle.trim()) return;
    setSavingEditEvent(true);
    try {
      const start = editEventStart
        ? new Date(editEventStart).toISOString()
        : new Date().toISOString();
      const end = editEventEnd
        ? new Date(editEventEnd).toISOString()
        : new Date(Date.now() + 3600000).toISOString();
      const encodedDescription = formatEventDescription(
        editEventDescription,
        editEventPrice,
        editEventOffers,
        editEventImageUrl
      );

      const { data, error } = await supabase
        .from('exhibition_events')
        .update({
          title: editEventTitle.trim(),
          description: encodedDescription || null,
          location: editEventLocation.trim() || null,
          speaker: editEventSpeaker.trim() || null,
          start_time: start,
          end_time: end,
        })
        .eq('id', editingEventId)
        .select()
        .single();

      if (error) throw error;
      if (data) {
        setEvents((prev) =>
          prev.map((item) => (item.id === editingEventId ? (data as ExhibitionEvent) : item))
        );
      }
      setEditingEventId(null);
      showToast('Event updated.');
    } catch (err) {
      console.error('Failed to update event:', err);
      showToast(err instanceof Error ? err.message : 'Failed to update event.');
    } finally {
      setSavingEditEvent(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    await supabase.from('exhibition_events').delete().eq('id', id);
    if (editingEventId === id) {
      setEditingEventId(null);
    }
    setEvents((prev) => prev.filter((e) => e.id !== id));
    showToast('Event removed.');
  };

  const selectedVenueObj = venues.find((v) => v.id === venueId) || null;
  const venueFloorOptions: string[] = (() => {
    if (!selectedVenueObj?.buildings?.length) return ['Ground Floor', 'Level 1', 'Level 2'];
    const list: string[] = [];
    for (const b of selectedVenueObj.buildings) {
      const count = Math.max(1, b.floors || 1);
      for (let f = 1; f <= count; f++) {
        list.push(count === 1 ? b.name : `${b.name} — Floor ${f}`);
      }
    }
    return list;
  })();

  const canonicalUrl = selectedExhibition ? getCanonicalExhibitionUrl(selectedExhibition) : '';

  useEffect(() => {
    if (!canonicalUrl) {
      setQrPngUrl('');
      return;
    }
    QRCode.toDataURL(canonicalUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then(setQrPngUrl)
      .catch(() => setQrPngUrl(''));
  }, [canonicalUrl]);

  const handleCopyUrl = async () => {
    if (!canonicalUrl) return;
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDeleteExhibition = async () => {
    if (!selectedExhibition || !isAdministrator) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('exhibitions')
        .delete()
        .eq('id', selectedExhibition.id);
      if (error) throw error;
      setDeleteOpen(false);
      await refreshExhibitions();
      navigate('/dashboard');
    } catch (err) {
      console.error('Failed to delete exhibition:', err);
      alert('Failed to delete exhibition.');
    } finally {
      setDeleting(false);
    }
  };

  const pageTitle =
    section === 'schedule'
      ? 'Manage Events'
      : section === 'settings'
        ? 'Exhibition Settings & Lifecycle'
        : 'Exhibition Details';

  return (
    <ExhibitionWorkspaceGuard permission={section === 'schedule' ? 'schedule' : section === 'settings' ? 'settings' : 'overview'}>
      <main className="admin-page">
        <AdminPageHeader
          title={pageTitle}
          subtitle={selectedExhibition ? `Workspace: ${selectedExhibition.title}` : ''}
          actions={
            selectedExhibition && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Link to="/qr" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                  <QrCode size={14} />
                  QR Code
                </Link>
                {isExhibitionPubliclyVisible(selectedExhibition) && (
                  <a
                    href={getExhibitionPublicPath(selectedExhibition)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    Public View
                  </a>
                )}
              </div>
            )
          }
        />

        {toast && (
          <div
            className="admin-card"
            style={{
              padding: '0.75rem 1rem',
              marginBottom: '1rem',
              borderColor: '#0F9D92',
              background: '#F0FDF9',
              color: '#065F46',
              fontSize: '0.84rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <CheckCircle2 size={15} />
            <span>{toast}</span>
          </div>
        )}

        {section === 'details' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Freely Navigable 3-Step Bar */}
            <div
              className="admin-card"
              style={{
                padding: '0.85rem 1.15rem',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.65rem',
              }}
            >
              {DETAILS_STEPS.map((s) => {
                const isCurrent = detailsStep === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setDetailsStep(s.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      border: isCurrent ? '1.5px solid #111111' : '1px solid #D6D3CB',
                      background: isCurrent ? '#111111' : '#FFFFFF',
                      color: isCurrent ? '#FFFFFF' : '#111111',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '999px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        background: isCurrent ? '#E9411B' : '#F4F3EE',
                        color: isCurrent ? '#FFFFFF' : '#111111',
                        flexShrink: 0,
                      }}
                    >
                      {s.id}
                    </span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{s.title}</span>
                  </button>
                );
              })}
            </div>

            <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              {detailsStep === 1 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="admin-label">Exhibition Name</label>
                    <input className="admin-input" value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="admin-label">Description</label>
                    <textarea className="admin-input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">Start Date</label>
                    <input type="date" className="admin-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">End Date</label>
                    <input type="date" className="admin-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">Opening Time</label>
                    <input type="time" className="admin-input" value={openingTime} onChange={(e) => setOpeningTime(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">Closing Time</label>
                    <input type="time" className="admin-input" value={closingTime} onChange={(e) => setClosingTime(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">Contact Email</label>
                    <input type="email" className="admin-input" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div>
                    <label className="admin-label">Contact Phone</label>
                    <input type="tel" className="admin-input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} disabled={!canManageSelected} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="admin-label">Cover Image URL</label>
                    <input type="url" className="admin-input" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} disabled={!canManageSelected} />
                  </div>
                </div>
              )}

              {detailsStep === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label className="admin-label" htmlFor="details-venue-select">Assigned Venue</label>
                    <select
                      id="details-venue-select"
                      className="admin-input"
                      value={venueId}
                      onChange={(e) => setVenueId(e.target.value)}
                      disabled={!canManageSelected}
                    >
                      <option value="">-- Unlinked / Custom Venue --</option>
                      {venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} {v.location ? `(${v.location})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {venues.length > 0 && (
                    <VenuePickerMap
                      venues={venues}
                      selectedVenueId={venueId}
                      onSelectVenue={(nextId) => {
                        if (canManageSelected) setVenueId(nextId);
                      }}
                    />
                  )}

                  {selectedVenueObj && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)' }}>
                      <MapPin size={13} style={{ display: 'inline', marginRight: 4 }} />
                      {selectedVenueObj.name} · {selectedVenueObj.location || 'Location unspecified'} · GPS ({selectedVenueObj.latitude.toFixed(5)}, {selectedVenueObj.longitude.toFixed(5)})
                    </div>
                  )}

                  <div>
                    <div className="admin-label" style={{ marginBottom: '0.4rem' }}>Active Buildings &amp; Floors</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      {venueFloorOptions.map((floor) => {
                        const checked = selectedFloors.includes(floor);
                        return (
                          <button
                            key={floor}
                            type="button"
                            disabled={!canManageSelected}
                            onClick={() =>
                              setSelectedFloors((prev) =>
                                prev.includes(floor) ? prev.filter((f) => f !== floor) : [...prev, floor]
                              )
                            }
                            style={{
                              padding: '0.35rem 0.7rem',
                              borderRadius: '6px',
                              border: checked ? '1px solid #111111' : '1px solid #D6D3CB',
                              background: checked ? '#111111' : '#FFFFFF',
                              color: checked ? '#FFFFFF' : '#111111',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: canManageSelected ? 'pointer' : 'default',
                            }}
                          >
                            {floor}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {detailsStep === 3 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(240px, 1fr)', gap: '1.25rem', alignItems: 'start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ padding: '1rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #111111' }}>
                      <strong style={{ fontSize: '1.05rem', display: 'block', marginBottom: '0.35rem' }}>
                        {title || 'Untitled Exhibition'}
                      </strong>
                      <p style={{ margin: '0 0 0.65rem', fontSize: '0.84rem', color: '#57534E' }}>
                        {description || 'No description provided.'}
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem', fontSize: '0.8rem' }}>
                        <div><Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> {startDate || 'TBA'} – {endDate || 'TBA'}</div>
                        <div><Clock size={13} style={{ display: 'inline', marginRight: 4 }} /> {openingTime || '--:--'} – {closingTime || '--:--'}</div>
                        <div><MapPin size={13} style={{ display: 'inline', marginRight: 4 }} /> {selectedVenueObj?.name || selectedExhibition?.location || 'No venue linked'}</div>
                      </div>
                    </div>

                    <div>
                      <div className="admin-label" style={{ marginBottom: '0.4rem' }}>Publication Status</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {(Object.keys(EXHIBITION_STATUS_META) as ExhibitionStatus[]).map((st) => {
                          const meta = EXHIBITION_STATUS_META[st];
                          const active = status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={!canManageSelected}
                              onClick={() => setStatus(st)}
                              style={{
                                padding: '0.4rem 0.75rem',
                                borderRadius: '6px',
                                border: active ? '1.5px solid #111111' : `1px solid ${meta.border}`,
                                background: active ? meta.bg : '#FFFFFF',
                                color: meta.color,
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: canManageSelected ? 'pointer' : 'default',
                              }}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: '1rem', borderRadius: '8px', background: '#FFFFFF', border: '1px solid #D6D3CB', textAlign: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontWeight: 800, fontSize: '0.88rem', marginBottom: '0.65rem' }}>
                      <QrCode size={15} color="#E9411B" />
                      <span>Public Visitor Link &amp; QR</span>
                    </div>
                    {qrPngUrl && (
                      <img
                        src={qrPngUrl}
                        alt="Exhibition QR Code"
                        style={{ width: 150, height: 150, margin: '0 auto 0.65rem', border: '1px solid #D6D3CB', borderRadius: '6px' }}
                      />
                    )}
                    {canonicalUrl && (
                      <div style={{ padding: '0.4rem 0.55rem', background: '#F4F3EE', borderRadius: '6px', fontSize: '0.72rem', wordBreak: 'break-all', marginBottom: '0.65rem' }}>
                        {canonicalUrl}
                      </div>
                    )}
                    <button type="button" className="btn btn-ghost btn-xs" onClick={handleCopyUrl}>
                      {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                      {copiedUrl ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid #EAE7E0' }}>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={detailsStep === 1}
                    onClick={() => setDetailsStep((s) => Math.max(1, s - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={detailsStep === 3}
                    onClick={() => setDetailsStep((s) => Math.min(3, s + 1))}
                  >
                    Next
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {isAdministrator && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteOpen(true)}>
                      <Trash2 size={14} />
                      Delete Exhibition
                    </button>
                  )}
                  {canManageSelected && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveDetailsOrSettings} disabled={saving}>
                      <Save size={14} />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {section === 'schedule' && (
          <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem' }}>
                <input className="admin-input" style={{ minWidth: 0 }} placeholder="Session title *" value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} />
                <input className="admin-input" style={{ minWidth: 0 }} placeholder="Hall / Stage" value={newEventLocation} onChange={(e) => setNewEventLocation(e.target.value)} />
                <input className="admin-input" style={{ minWidth: 0 }} placeholder="Speaker" value={newEventSpeaker} onChange={(e) => setNewEventSpeaker(e.target.value)} />
                <input type="datetime-local" className="admin-input" style={{ minWidth: 0 }} value={newEventStart} onChange={(e) => setNewEventStart(e.target.value)} />
                <input type="datetime-local" className="admin-input" style={{ minWidth: 0 }} value={newEventEnd} onChange={(e) => setNewEventEnd(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.6rem', alignItems: 'center' }}>
                <input
                  className="admin-input"
                  style={{ minWidth: 0 }}
                  placeholder="Event description (optional)"
                  value={newEventDescription}
                  onChange={(e) => setNewEventDescription(e.target.value)}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Upload size={14} />
                    {uploadingNewEventImage ? 'Uploading...' : newEventImageUrl ? 'Change Image' : 'Upload Event Image'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      disabled={uploadingNewEventImage}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadEventImage(file, 'new');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {newEventImageUrl && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <img
                        src={newEventImageUrl}
                        alt="New event preview"
                        style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover', border: '1px solid #D6D3CB' }}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        title="Remove image"
                        onClick={() => setNewEventImageUrl('')}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAddEvent} disabled={uploadingNewEventImage || !newEventTitle.trim()}>
                  <Plus size={14} />
                  Add Event
                </button>
              </div>
            </div>

            {events.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--admin-text-muted)', fontSize: '0.88rem' }}>
                <Calendar size={24} style={{ margin: '0 auto 0.5rem', opacity: 0.6 }} />
                No events scheduled for this exhibition yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {events.map((ev) => {
                  const parsed = parseEventDescription(ev.description);
                  const isEditing = editingEventId === ev.id;

                  return (
                    <div
                      key={ev.id}
                      style={{
                        padding: '0.85rem 1rem',
                        borderRadius: '8px',
                        border: isEditing ? '1px solid #111111' : '1px solid #D6D3CB',
                        background: '#FAF9F6',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                      }}
                    >
                      {!isEditing ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0, flex: 1 }}>
                            {parsed.imageUrl && (
                              <img
                                src={parsed.imageUrl}
                                alt={ev.title}
                                style={{ width: 56, height: 42, borderRadius: 6, objectFit: 'cover', border: '1px solid #D6D3CB', flexShrink: 0 }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{ev.title}</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', display: 'flex', gap: '0.85rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                                <span><Clock size={12} style={{ display: 'inline', marginRight: 3 }} /> {new Date(ev.start_time).toLocaleString()}</span>
                                {ev.location && <span>{ev.location}</span>}
                                {ev.speaker && <span>Speaker: {ev.speaker}</span>}
                              </div>
                              {parsed.description && (
                                <div style={{ fontSize: '0.78rem', color: '#57534E', marginTop: '0.2rem' }}>{parsed.description}</div>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Edit event"
                              onClick={() => handleStartEditEvent(ev)}
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Delete event"
                              style={{ color: '#DC2626' }}
                              onClick={() => handleDeleteEvent(ev.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem' }}>
                            <input className="admin-input" style={{ minWidth: 0 }} placeholder="Session title *" value={editEventTitle} onChange={(e) => setEditEventTitle(e.target.value)} />
                            <input className="admin-input" style={{ minWidth: 0 }} placeholder="Hall / Stage" value={editEventLocation} onChange={(e) => setEditEventLocation(e.target.value)} />
                            <input className="admin-input" style={{ minWidth: 0 }} placeholder="Speaker" value={editEventSpeaker} onChange={(e) => setEditEventSpeaker(e.target.value)} />
                            <input type="datetime-local" className="admin-input" style={{ minWidth: 0 }} value={editEventStart} onChange={(e) => setEditEventStart(e.target.value)} />
                            <input type="datetime-local" className="admin-input" style={{ minWidth: 0 }} value={editEventEnd} onChange={(e) => setEditEventEnd(e.target.value)} />
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.6rem', alignItems: 'center' }}>
                            <input
                              className="admin-input"
                              style={{ minWidth: 0 }}
                              placeholder="Event description (optional)"
                              value={editEventDescription}
                              onChange={(e) => setEditEventDescription(e.target.value)}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Upload size={14} />
                                {uploadingEditEventImage ? 'Uploading...' : editEventImageUrl ? 'Change Image' : 'Upload Event Image'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  style={{ display: 'none' }}
                                  disabled={uploadingEditEventImage}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) uploadEventImage(file, 'edit');
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {editEventImageUrl && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                  <img
                                    src={editEventImageUrl}
                                    alt="Edit event preview"
                                    style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', border: '1px solid #D6D3CB' }}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    title="Remove image"
                                    onClick={() => setEditEventImageUrl('')}
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCancelEditEvent} disabled={savingEditEvent}>
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={handleSaveEditEvent}
                              disabled={savingEditEvent || uploadingEditEventImage || !editEventTitle.trim()}
                            >
                              <Save size={14} />
                              {savingEditEvent ? 'Saving...' : 'Save Changes'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {section === 'settings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Lifecycle Status */}
            <section className="admin-card" style={{ padding: '1.5rem' }}>
              <h2 style={{ margin: '0 0 0.35rem', fontSize: '1rem', fontWeight: 800 }}>Exhibition Lifecycle Status</h2>
              <p style={{ margin: '0 0 1rem', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                Completed and archived exhibitions retain all historical visitor records and analytics.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.65rem' }}>
                {(['draft', 'published', 'active', 'completed', 'archived'] as ExhibitionStatus[]).map((st) => {
                  const meta = EXHIBITION_STATUS_META[st];
                  const selected = status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={!canManageSelected}
                      onClick={() => setStatus(st)}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '8px',
                        border: selected ? '2px solid #111111' : '1px solid #D6D3CB',
                        background: selected ? meta.bg : '#FFFFFF',
                        textAlign: 'left',
                        cursor: canManageSelected ? 'pointer' : 'not-allowed',
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '0.84rem', color: meta.color }}>{meta.label}</div>
                      <div style={{ fontSize: '0.73rem', color: '#57534E', marginTop: '0.2rem' }}>{meta.description}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* General, Identity & Public Link */}
            <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <h2 style={{ margin: '0 0 0.25rem', fontSize: '1rem', fontWeight: 800 }}>General &amp; Public Identity</h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                  Core exhibition title, visitor description, brand accent color, and public access link.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
                <div>
                  <label className="admin-label">Exhibition Name *</label>
                  <input
                    className="admin-input"
                    value={title}
                    disabled={!canManageSelected}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Exhibition title"
                  />
                </div>
                <div>
                  <label className="admin-label">Brand Accent Color</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                      type="color"
                      value={brandColor}
                      disabled={!canManageSelected}
                      onChange={(e) => setBrandColor(e.target.value)}
                      style={{ width: 42, height: 38, padding: 2, borderRadius: 6, border: '1px solid #D6D3CB', background: '#fff', cursor: canManageSelected ? 'pointer' : 'not-allowed' }}
                    />
                    <input
                      className="admin-input"
                      value={brandColor}
                      disabled={!canManageSelected}
                      onChange={(e) => setBrandColor(e.target.value)}
                      placeholder="#E9411B"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="admin-label">Description</label>
                <textarea
                  className="admin-input"
                  rows={3}
                  value={description}
                  disabled={!canManageSelected}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe this exhibition for visitors..."
                />
              </div>

              {selectedExhibition && (
                <div>
                  <label className="admin-label">Public Visitor URL</label>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="admin-input"
                      readOnly
                      value={getCanonicalExhibitionUrl(selectedExhibition)}
                      style={{ flex: 1, minWidth: '220px', fontFamily: 'monospace', fontSize: '0.8rem', background: '#FAF9F6' }}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(getCanonicalExhibitionUrl(selectedExhibition));
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }}
                    >
                      {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                      {copiedUrl ? 'Copied' : 'Copy'}
                    </button>
                    <Link
                      to={getExhibitionPublicPath(selectedExhibition)}
                      target="_blank"
                      className="btn btn-ghost btn-sm"
                    >
                      <ExternalLink size={14} />
                      Open
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* Schedule Window & Contact Info */}
            <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <h2 style={{ margin: '0 0 0.25rem', fontSize: '1rem', fontWeight: 800 }}>Schedule Window &amp; Contact Info</h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                  Exhibition dates, daily opening hours, and organizer contact details displayed to visitors.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Start Date</label>
                  <input type="date" className="admin-input" value={startDate} disabled={!canManageSelected} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label className="admin-label">End Date</label>
                  <input type="date" className="admin-input" value={endDate} disabled={!canManageSelected} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div>
                  <label className="admin-label">Opening Time</label>
                  <input type="time" className="admin-input" value={openingTime} disabled={!canManageSelected} onChange={(e) => setOpeningTime(e.target.value)} />
                </div>
                <div>
                  <label className="admin-label">Closing Time</label>
                  <input type="time" className="admin-input" value={closingTime} disabled={!canManageSelected} onChange={(e) => setClosingTime(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Contact Email</label>
                  <input type="email" className="admin-input" value={contactEmail} disabled={!canManageSelected} onChange={(e) => setContactEmail(e.target.value)} placeholder="organizer@example.com" />
                </div>
                <div>
                  <label className="admin-label">Contact Phone</label>
                  <input type="tel" className="admin-input" value={contactPhone} disabled={!canManageSelected} onChange={(e) => setContactPhone(e.target.value)} placeholder="+94 11 265 0301" />
                </div>
              </div>
            </section>

            {/* Venue & Floor Association */}
            <section className="admin-card" style={{ padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <Building2 size={17} color="#E9411B" />
                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Reusable Venue &amp; Active Floors</h2>
              </div>
              <p style={{ margin: '0 0 1rem', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                Link a shared physical venue and choose which floors belong to this exhibition without altering other exhibitions.
              </p>

              <div style={{ marginBottom: '1rem' }}>
                <label className="admin-label">Linked Venue</label>
                <select
                  className="admin-input"
                  value={venueId}
                  disabled={!canManageSelected}
                  onChange={(e) => setVenueId(e.target.value)}
                >
                  <option value="">-- No shared venue linked --</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.location ? `(${v.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-label" style={{ marginBottom: '0.4rem' }}>Active Floors for This Exhibition</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1.25rem' }}>
                {venueFloorOptions.map((fl) => {
                  const checked = selectedFloors.includes(fl);
                  return (
                    <button
                      key={fl}
                      type="button"
                      disabled={!canManageSelected}
                      onClick={() =>
                        setSelectedFloors((prev) =>
                          prev.includes(fl) ? prev.filter((x) => x !== fl) : [...prev, fl]
                        )
                      }
                      className={checked ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                    >
                      {fl}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
                {isAdministrator && (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteOpen(true)}>
                    <Trash2 size={14} />
                    Delete Exhibition
                  </button>
                )}
                {canManageSelected && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveDetailsOrSettings} disabled={saving}>
                    <Save size={14} />
                    {saving ? 'Saving...' : 'Save Settings'}
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        <ConfirmDialog
          open={deleteOpen}
          title="Delete Exhibition?"
          message={`Are you sure you want to permanently delete "${selectedExhibition?.title || 'this exhibition'}"? This action cannot be undone.`}
          confirmLabel="Delete Exhibition"
          loading={deleting}
          onConfirm={handleDeleteExhibition}
          onCancel={() => setDeleteOpen(false)}
        />
      </main>
    </ExhibitionWorkspaceGuard>
  );
}
