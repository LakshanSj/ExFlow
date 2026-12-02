import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Save,
  Calendar,
  Clock,
  Plus,
  Trash2,
  CheckCircle2,
  Building2,
  QrCode,
  ExternalLink,
} from 'lucide-react';
import {
  supabase,
  type ExhibitionEvent,
  type ExhibitionStatus,
} from '../../lib/supabase';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ExhibitionWorkspaceGuard } from '../../components/admin/ExhibitionWorkspaceGuard';
import {
  EXHIBITION_STATUS_META,
  getEffectiveExhibitionStatus,
  isExhibitionPubliclyVisible,
} from '../../utils/exhibitionPermissions';
import { getExhibitionPublicPath } from '../../utils/exhibitionSlug';

interface ExhibitionWorkspacePageProps {
  section: 'details' | 'schedule' | 'settings';
}

export function ExhibitionWorkspacePage({ section }: ExhibitionWorkspacePageProps) {
  const {
    selectedExhibition,
    venues,
    canManageSelected,
    refreshExhibitions,
  } = useExhibition();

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

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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

  const handleAddEvent = async () => {
    if (!selectedExhibition || !newEventTitle.trim()) return;
    const start = newEventStart
      ? new Date(newEventStart).toISOString()
      : new Date().toISOString();
    const end = newEventEnd
      ? new Date(newEventEnd).toISOString()
      : new Date(Date.now() + 3600000).toISOString();

    const { data, error } = await supabase
      .from('exhibition_events')
      .insert({
        exhibition_id: selectedExhibition.id,
        title: newEventTitle.trim(),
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
      showToast('Schedule session added.');
    }
  };

  const handleDeleteEvent = async (id: string) => {
    await supabase.from('exhibition_events').delete().eq('id', id);
    setEvents((prev) => prev.filter((e) => e.id !== id));
    showToast('Schedule session removed.');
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

  const pageTitle =
    section === 'schedule'
      ? 'Exhibition Schedule'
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
          <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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

            {canManageSelected && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveDetailsOrSettings} disabled={saving}>
                  <Save size={14} />
                  {saving ? 'Saving...' : 'Save Details'}
                </button>
              </div>
            )}
          </section>
        )}

        {section === 'schedule' && (
          <section className="admin-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}>
              <input className="admin-input" placeholder="Session title *" value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} />
              <input className="admin-input" placeholder="Hall / Stage" value={newEventLocation} onChange={(e) => setNewEventLocation(e.target.value)} />
              <input className="admin-input" placeholder="Speaker" value={newEventSpeaker} onChange={(e) => setNewEventSpeaker(e.target.value)} />
              <input type="datetime-local" className="admin-input" value={newEventStart} onChange={(e) => setNewEventStart(e.target.value)} />
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <input type="datetime-local" className="admin-input" value={newEventEnd} onChange={(e) => setNewEventEnd(e.target.value)} />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAddEvent}>
                  <Plus size={14} />
                  Add
                </button>
              </div>
            </div>

            {events.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--admin-text-muted)', fontSize: '0.88rem' }}>
                <Calendar size={24} style={{ margin: '0 auto 0.5rem', opacity: 0.6 }} />
                No sessions scheduled for this exhibition yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.85rem 1rem',
                      borderRadius: '8px',
                      border: '1px solid #D6D3CB',
                      background: '#FAF9F6',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{ev.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', display: 'flex', gap: '0.85rem', marginTop: '0.2rem' }}>
                        <span><Clock size={12} style={{ display: 'inline', marginRight: 3 }} /> {new Date(ev.start_time).toLocaleString()}</span>
                        {ev.location && <span>{ev.location}</span>}
                        {ev.speaker && <span>Speaker: {ev.speaker}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      style={{ color: '#DC2626' }}
                      onClick={() => handleDeleteEvent(ev.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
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

              {canManageSelected && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveDetailsOrSettings} disabled={saving}>
                    <Save size={14} />
                    {saving ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </ExhibitionWorkspaceGuard>
  );
}
