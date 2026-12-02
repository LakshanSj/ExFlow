import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Save,
  Sparkles,
  Building2,
  Plus,
  Trash2,
  QrCode,
  Copy,
  Check,
  Download,
  ExternalLink,
  Calendar,
  MapPin,
  Store,
  Tag,
  Clock,
  Upload,
} from 'lucide-react';
import {
  supabase,
  type Category,
  type Exhibition,
  type ExhibitionEvent,
  type ExhibitionStatus,
  type Store as StoreType,
  type Venue,
  type VenueBuilding,
} from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import {
  getCanonicalExhibitionUrl,
  getExhibitionPublicPath,
  slugifyExhibitionTitle,
} from '../../utils/exhibitionSlug';

const WIZARD_STEPS = [
  { id: 1, title: 'Basic Information' },
  { id: 2, title: 'Venue Selection' },
  { id: 3, title: 'Configuration' },
  { id: 4, title: 'Review & Publish' },
] as const;

const BRAND_SWATCHES = ['#E9411B', '#111111', '#0F9D92', '#B45309', '#BE123C'];

export function CreateExhibitionPage() {
  const { id: routeId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    activeOrg,
    venues,
    exhibitions,
    schemaReady,
    selectExhibition,
    refreshExhibitions,
  } = useExhibition();

  const [step, setStep] = useState<number>(1);
  const [exhibitionId, setExhibitionId] = useState<string | null>(routeId || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Step 1: Basic Information
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [openingTime, setOpeningTime] = useState('09:00');
  const [closingTime, setClosingTime] = useState('18:00');
  const [imageUrl, setImageUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);

  // Step 2: Venue Selection
  const [venueMode, setVenueMode] = useState<'existing' | 'new'>('existing');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [selectedFloors, setSelectedFloors] = useState<string[]>(['Ground Floor']);
  const [reuseVenueMap, setReuseVenueMap] = useState(true);
  const [venueNodeCount, setVenueNodeCount] = useState<number>(0);

  // Inline New Venue fields
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueLocation, setNewVenueLocation] = useState('');
  const [newVenueLat, setNewVenueLat] = useState('6.535472');
  const [newVenueLng, setNewVenueLng] = useState('80.401000');
  const [newVenueBuildings, setNewVenueBuildings] = useState<VenueBuilding[]>([
    { id: 'bldg-main', name: 'Main Hall', floors: 1, zone: 'Central' },
  ]);
  const [bldgDraftName, setBldgDraftName] = useState('');
  const [bldgDraftFloors, setBldgDraftFloors] = useState(1);

  // Step 3: Exhibition Configuration
  const [brandColor, setBrandColor] = useState('#E9411B');
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [stalls, setStalls] = useState<StoreType[]>([]);
  const [newStallName, setNewStallName] = useState('');
  const [newStallFloor, setNewStallFloor] = useState('Ground Floor');
  const [newStallCatId, setNewStallCatId] = useState('');
  const [scheduleEvents, setScheduleEvents] = useState<ExhibitionEvent[]>([]);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [newEventStart, setNewEventStart] = useState('');
  const [newEventEnd, setNewEventEnd] = useState('');

  // Step 4: Review & Publish
  const [publishStatus, setPublishStatus] = useState<ExhibitionStatus>('published');
  const [savedExhibition, setSavedExhibition] = useState<Exhibition | null>(null);
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Load existing draft if editing `/create/:id`
  useEffect(() => {
    if (!routeId) return;
    const existing = exhibitions.find((e) => e.id === routeId);
    if (!existing) return;

    setExhibitionId(existing.id);
    setSavedExhibition(existing);
    setTitle(existing.title || '');
    setDescription(existing.description || '');
    setStartDate(existing.start_date || '');
    setEndDate(existing.end_date || '');
    setOpeningTime(existing.opening_time || '09:00');
    setClosingTime(existing.closing_time || '18:00');
    setImageUrl(existing.image_url || '');
    setContactEmail(existing.contact_email || '');
    setContactPhone(existing.contact_phone || '');
    setBrandColor(existing.brand_color || '#E9411B');
    if (existing.venue_id) {
      setVenueMode('existing');
      setSelectedVenueId(existing.venue_id);
    }
    if (Array.isArray(existing.selected_floors) && existing.selected_floors.length > 0) {
      setSelectedFloors(existing.selected_floors);
    }
    if (existing.status) {
      setPublishStatus(existing.status);
    }
  }, [routeId, exhibitions]);

  // Default to first venue if available
  useEffect(() => {
    if (!selectedVenueId && venues.length > 0 && venueMode === 'existing') {
      setSelectedVenueId(venues[0].id);
    }
  }, [venues, selectedVenueId, venueMode]);

  // Load venue node count when venue changes
  useEffect(() => {
    if (!selectedVenueId) {
      setVenueNodeCount(0);
      return;
    }
    supabase
      .from('navigation_nodes')
      .select('id', { count: 'exact', head: true })
      .eq('venue_id', selectedVenueId)
      .then(({ count }) => setVenueNodeCount(count || 0));
  }, [selectedVenueId]);

  // Load exhibition sub-resources when exhibitionId is available
  useEffect(() => {
    if (!exhibitionId) return;
    const catQ = schemaReady
      ? supabase.from('categories').select('*').eq('exhibition_id', exhibitionId).order('created_at')
      : supabase.from('categories').select('*').order('created_at');
    Promise.all([
      catQ,
      supabase.from('stores').select('*').eq('exhibition_id', exhibitionId).order('created_at'),
      supabase.from('exhibition_events').select('*').eq('exhibition_id', exhibitionId).order('start_time'),
    ]).then(([catRes, storeRes, evRes]) => {
      if (!catRes.error) setCategories((catRes.data || []) as Category[]);
      if (!storeRes.error) setStalls((storeRes.data || []) as StoreType[]);
      if (!evRes.error) setScheduleEvents((evRes.data || []) as ExhibitionEvent[]);
    });
  }, [exhibitionId, schemaReady]);

  // Generate QR preview when savedExhibition exists or title changes
  const previewExhibition: Pick<Exhibition, 'id' | 'title'> | null = savedExhibition
    ? savedExhibition
    : exhibitionId && title.trim()
      ? { id: exhibitionId, title: title.trim() }
      : null;

  const canonicalUrl = previewExhibition ? getCanonicalExhibitionUrl(previewExhibition) : '';
  const publicPath = previewExhibition ? getExhibitionPublicPath(previewExhibition) : '';

  useEffect(() => {
    if (!canonicalUrl) {
      setQrPngUrl('');
      return;
    }
    QRCode.toDataURL(canonicalUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then(setQrPngUrl)
      .catch(() => setQrPngUrl(''));
  }, [canonicalUrl]);

  const selectedVenueObj: Venue | null =
    venues.find((v) => v.id === selectedVenueId) || null;

  const availableFloorLabels: string[] = (() => {
    if (!selectedVenueObj || !Array.isArray(selectedVenueObj.buildings) || selectedVenueObj.buildings.length === 0) {
      return ['Ground Floor', 'Level 1', 'Level 2'];
    }
    const labels: string[] = [];
    for (const b of selectedVenueObj.buildings) {
      const count = Math.max(1, b.floors || 1);
      for (let f = 1; f <= count; f++) {
        labels.push(count === 1 ? b.name : `${b.name} — Floor ${f}`);
      }
    }
    return labels;
  })();

  const handleCoverUpload = async (file: File) => {
    setUploadingCover(true);
    setError(null);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `exhibitions/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from('store-assets').upload(path, file);
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('store-assets').getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover image upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  // Upsert exhibition draft + optional new venue
  const persistExhibition = async (targetStatus: ExhibitionStatus): Promise<Exhibition | null> => {
    if (!title.trim()) {
      setError('Please enter an exhibition name in Step 1.');
      setStep(1);
      return null;
    }

    setSaving(true);
    setError(null);

    try {
      let resolvedVenueId: string | null = selectedVenueId || null;
      let resolvedLocation = selectedVenueObj?.location || selectedVenueObj?.name || '';
      let resolvedLat = selectedVenueObj?.latitude ?? 6.535472;
      let resolvedLng = selectedVenueObj?.longitude ?? 80.401000;

      if (schemaReady && venueMode === 'new' && newVenueName.trim()) {
        const latNum = parseFloat(newVenueLat) || 6.535472;
        const lngNum = parseFloat(newVenueLng) || 80.401000;
        const { data: createdVenue, error: vErr } = await supabase
          .from('venues')
          .insert({
            organization_id: activeOrg?.id || null,
            name: newVenueName.trim(),
            location: newVenueLocation.trim() || null,
            latitude: latNum,
            longitude: lngNum,
            buildings: newVenueBuildings,
            created_by: user?.id || null,
          })
          .select()
          .single();

        if (vErr) throw vErr;
        resolvedVenueId = (createdVenue as Venue).id;
        resolvedLocation = newVenueLocation.trim() || newVenueName.trim();
        resolvedLat = latNum;
        resolvedLng = lngNum;
        setSelectedVenueId(resolvedVenueId);
        setVenueMode('existing');
      } else if (!schemaReady && venueMode === 'new' && newVenueName.trim()) {
        resolvedLocation = newVenueLocation.trim() || newVenueName.trim();
        resolvedLat = parseFloat(newVenueLat) || 6.535472;
        resolvedLng = parseFloat(newVenueLng) || 80.401000;
      }

      const isActiveFlag = targetStatus === 'published' || targetStatus === 'active';
      const slugBase = slugifyExhibitionTitle(title);

      const basePayload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        image_url: imageUrl.trim() || null,
        location: resolvedLocation || null,
        start_date: startDate || null,
        end_date: endDate || null,
        latitude: resolvedLat,
        longitude: resolvedLng,
        is_active: isActiveFlag,
      };

      const extendedPayload: Record<string, unknown> = schemaReady
        ? {
            ...basePayload,
            organization_id: activeOrg?.id || null,
            venue_id: resolvedVenueId,
            status: targetStatus,
            opening_time: openingTime || null,
            closing_time: closingTime || null,
            contact_email: contactEmail.trim() || null,
            contact_phone: contactPhone.trim() || null,
            brand_color: brandColor,
            selected_floors: selectedFloors,
          }
        : basePayload;

      let saved: Exhibition;
      if (exhibitionId) {
        const { data, error: upErr } = await supabase
          .from('exhibitions')
          .update(extendedPayload)
          .eq('id', exhibitionId)
          .select()
          .single();
        if (upErr) throw upErr;
        saved = data as Exhibition;
      } else {
        const uniqueSlug = `${slugBase}-${Math.random().toString(36).slice(2, 6)}`;
        const insertPayload = schemaReady
          ? { ...extendedPayload, slug: uniqueSlug, created_by: user?.id || null }
          : { ...extendedPayload, created_by: user?.id || null };
        const { data, error: inErr } = await supabase
          .from('exhibitions')
          .insert(insertPayload)
          .select()
          .single();
        if (inErr) throw inErr;
        saved = data as Exhibition;
        setExhibitionId(saved.id);
      }

      // If reusing venue map nodes and exhibition has no exhibition-specific nodes yet,
      // store selected_node_ids reference without overwriting shared venue nodes.
      if (schemaReady && reuseVenueMap && resolvedVenueId) {
        const { data: vNodes } = await supabase
          .from('navigation_nodes')
          .select('id')
          .eq('venue_id', resolvedVenueId);
        if (vNodes && vNodes.length > 0) {
          await supabase
            .from('exhibitions')
            .update({ selected_node_ids: vNodes.map((n) => n.id) })
            .eq('id', saved.id);
        }
      }

      setSavedExhibition(saved);
      await refreshExhibitions();
      selectExhibition(saved.id);
      return saved;
    } catch (err: unknown) {
      console.error('Error saving exhibition:', err);
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Failed to save exhibition.';
      setError(msg);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNextStep = async () => {
    if (step === 1 && !title.trim()) {
      setError('Exhibition name is required.');
      return;
    }
    setError(null);
    if (step === 2) {
      // Ensure draft exists before configuring categories/stalls/schedule in Step 3
      const saved = await persistExhibition(savedExhibition?.status || 'draft');
      if (!saved) return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleSaveDraft = async () => {
    const saved = await persistExhibition('draft');
    if (saved) {
      setStatusMessage(`Draft "${saved.title}" saved. You can resume it anytime from the Organizer Hub.`);
    }
  };

  const handlePublish = async (status: 'published' | 'active') => {
    const saved = await persistExhibition(status);
    if (saved) {
      setPublishStatus(status);
      setStatusMessage(
        status === 'active'
          ? `"${saved.title}" is now Active with live visitor operations enabled.`
          : `"${saved.title}" is Published and accessible via its public URL & QR code.`
      );
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim() || !exhibitionId) return;
    const catPayload: Record<string, unknown> = { name: newCatName.trim(), color: brandColor };
    if (schemaReady) {
      catPayload.exhibition_id = exhibitionId;
    }
    const { data, error: err } = await supabase
      .from('categories')
      .insert(catPayload)
      .select()
      .single();
    if (!err && data) {
      setCategories((prev) => [...prev, data as Category]);
      setNewCatName('');
    }
  };

  const handleRemoveCategory = async (catId: string) => {
    await supabase.from('categories').delete().eq('id', catId);
    setCategories((prev) => prev.filter((c) => c.id !== catId));
  };

  const handleAddStall = async () => {
    if (!newStallName.trim() || !exhibitionId) return;
    const { data, error: err } = await supabase
      .from('stores')
      .insert({
        name: newStallName.trim(),
        exhibition_id: exhibitionId,
        category_id: newStallCatId || null,
        floor: newStallFloor || 'Ground Floor',
        is_active: true,
        created_by: user?.id || null,
      })
      .select()
      .single();
    if (!err && data) {
      setStalls((prev) => [...prev, data as StoreType]);
      setNewStallName('');
    }
  };

  const handleRemoveStall = async (stallId: string) => {
    await supabase.from('stores').delete().eq('id', stallId);
    setStalls((prev) => prev.filter((s) => s.id !== stallId));
  };

  const handleAddScheduleEvent = async () => {
    if (!newEventTitle.trim() || !exhibitionId) return;
    const fallbackStart = startDate ? `${startDate}T10:00:00` : new Date().toISOString();
    const fallbackEnd = startDate ? `${startDate}T11:00:00` : new Date(Date.now() + 3600000).toISOString();
    const { data, error: err } = await supabase
      .from('exhibition_events')
      .insert({
        exhibition_id: exhibitionId,
        title: newEventTitle.trim(),
        location: newEventLocation.trim() || 'Main Stage',
        start_time: newEventStart ? new Date(newEventStart).toISOString() : fallbackStart,
        end_time: newEventEnd ? new Date(newEventEnd).toISOString() : fallbackEnd,
      })
      .select()
      .single();
    if (!err && data) {
      setScheduleEvents((prev) => [...prev, data as ExhibitionEvent]);
      setNewEventTitle('');
      setNewEventLocation('');
    }
  };

  const handleRemoveScheduleEvent = async (evId: string) => {
    await supabase.from('exhibition_events').delete().eq('id', evId);
    setScheduleEvents((prev) => prev.filter((e) => e.id !== evId));
  };

  const handleCopyPublicUrl = async () => {
    if (!canonicalUrl) return;
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadQr = () => {
    if (!qrPngUrl || !previewExhibition) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${slugifyExhibitionTitle(previewExhibition.title)}-qr.png`;
    a.click();
  };

  return (
    <main className="admin-page">
      <AdminPageHeader
        title={exhibitionId ? `Configure: ${title || 'Draft Exhibition'}` : 'Create New Exhibition'}
        subtitle="Multi-step setup: basic details, reusable venue & floor selection, exhibitors, and QR publishing."
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link to="/dashboard" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
              <ChevronLeft size={14} />
              Back to Hub
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSaveDraft}
              disabled={saving}
            >
              <Save size={14} />
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>
        }
      />

      {/* Stepper */}
      <section
        aria-label="Create Exhibition Steps"
        className="admin-card"
        style={{
          padding: '1rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '0.65rem',
        }}
      >
        {WIZARD_STEPS.map((s) => {
          const isCurrent = step === s.id;
          const isDone = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id <= step || exhibitionId) setStep(s.id);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '8px',
                border: isCurrent ? '1.5px solid #111111' : '1px solid #D6D3CB',
                background: isCurrent ? '#111111' : isDone ? '#FAF9F6' : '#FFFFFF',
                color: isCurrent ? '#FFFFFF' : '#111111',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  background: isCurrent ? '#E9411B' : isDone ? '#0F9D92' : '#F4F3EE',
                  color: isCurrent || isDone ? '#FFFFFF' : '#111111',
                  flexShrink: 0,
                }}
              >
                {isDone ? <Check size={13} /> : s.id}
              </span>
              <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>{s.title}</span>
            </button>
          );
        })}
      </section>

      {error && (
        <div
          className="admin-card"
          style={{
            padding: '0.85rem 1.1rem',
            marginBottom: '1rem',
            borderColor: '#E9411B',
            background: '#FFF5F2',
            color: '#B91C1C',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          className="admin-card"
          style={{
            padding: '0.85rem 1.1rem',
            marginBottom: '1rem',
            borderColor: '#0F9D92',
            background: '#F0FDF9',
            color: '#065F46',
            fontSize: '0.85rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={16} />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Step Panels */}
      <section className="admin-card" style={{ padding: '1.5rem' }}>
        {/* ── STEP 1: BASIC INFORMATION ──────────────────────────────── */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Step 1 · Basic Information</h2>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                Define the core identity, schedule window, cover artwork, and organizer contact info.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-label" htmlFor="ex-title">Exhibition Name *</label>
                <input
                  id="ex-title"
                  type="text"
                  className="admin-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Future Design & Tech Expo 2026"
                  required
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-label" htmlFor="ex-desc">Description</label>
                <textarea
                  id="ex-desc"
                  className="admin-input"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Highlight key themes, halls, and visitor attractions..."
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-start">Start Date</label>
                <input
                  id="ex-start"
                  type="date"
                  className="admin-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-end">End Date</label>
                <input
                  id="ex-end"
                  type="date"
                  className="admin-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-open">Opening Time</label>
                <input
                  id="ex-open"
                  type="time"
                  className="admin-input"
                  value={openingTime}
                  onChange={(e) => setOpeningTime(e.target.value)}
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-close">Closing Time</label>
                <input
                  id="ex-close"
                  type="time"
                  className="admin-input"
                  value={closingTime}
                  onChange={(e) => setClosingTime(e.target.value)}
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-email">Organizer Contact Email</label>
                <input
                  id="ex-email"
                  type="email"
                  className="admin-input"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="hello@exhibition.org"
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="ex-phone">Organizer Contact Phone</label>
                <input
                  id="ex-phone"
                  type="tel"
                  className="admin-input"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+94 77 000 0000"
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label className="admin-label" htmlFor="ex-cover">Cover Image URL or Upload</label>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    id="ex-cover"
                    type="url"
                    className="admin-input"
                    style={{ flex: '1 1 280px' }}
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                  />
                  <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} />
                    <span>{uploadingCover ? 'Uploading...' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleCoverUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 2: VENUE SELECTION ────────────────────────────────── */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Step 2 · Venue Selection & Map Reuse</h2>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                Associate this exhibition with a reusable physical venue and pick which buildings/floors are active.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setVenueMode('existing')}
                className={venueMode === 'existing' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              >
                <Building2 size={14} />
                Select Existing Venue ({venues.length})
              </button>
              <button
                type="button"
                onClick={() => setVenueMode('new')}
                className={venueMode === 'new' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              >
                <Plus size={14} />
                Create New Venue
              </button>
            </div>

            {venueMode === 'existing' ? (
              venues.length === 0 ? (
                <div
                  style={{
                    padding: '1.25rem',
                    borderRadius: '8px',
                    background: '#F4F3EE',
                    border: '1px solid #D6D3CB',
                  }}
                >
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.86rem' }}>
                    No reusable venues exist yet. Switch to <strong>Create New Venue</strong> to register your first physical venue.
                  </p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setVenueMode('new')}>
                    <Plus size={14} />
                    Create First Venue
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label className="admin-label" htmlFor="venue-select">Choose Venue</label>
                    <select
                      id="venue-select"
                      className="admin-input"
                      value={selectedVenueId}
                      onChange={(e) => setSelectedVenueId(e.target.value)}
                    >
                      {venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} {v.location ? `(${v.location})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedVenueObj && (
                    <div
                      style={{
                        padding: '1rem',
                        borderRadius: '8px',
                        background: '#FAF9F6',
                        border: '1px solid #D6D3CB',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{selectedVenueObj.name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)' }}>
                            {selectedVenueObj.location || 'Location unspecified'} · GPS ({selectedVenueObj.latitude.toFixed(5)}, {selectedVenueObj.longitude.toFixed(5)})
                          </div>
                        </div>
                        <span
                          style={{
                            padding: '0.25rem 0.6rem',
                            borderRadius: '6px',
                            background: '#FFFFFF',
                            border: '1px solid #D6D3CB',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          {venueNodeCount} reusable map nodes
                        </span>
                      </div>

                      <div>
                        <div className="admin-label" style={{ marginBottom: '0.4rem' }}>
                          Active Buildings &amp; Floors for This Exhibition
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                          {availableFloorLabels.map((floor) => {
                            const checked = selectedFloors.includes(floor);
                            return (
                              <label
                                key={floor}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.4rem',
                                  padding: '0.35rem 0.65rem',
                                  borderRadius: '6px',
                                  border: checked ? '1px solid #111111' : '1px solid #D6D3CB',
                                  background: checked ? '#111111' : '#FFFFFF',
                                  color: checked ? '#FFFFFF' : '#111111',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedFloors((prev) =>
                                      prev.includes(floor)
                                        ? prev.filter((f) => f !== floor)
                                        : [...prev, floor]
                                    )
                                  }
                                  style={{ display: 'none' }}
                                />
                                {floor}
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={reuseVenueMap}
                          onChange={(e) => setReuseVenueMap(e.target.checked)}
                        />
                        Reuse existing venue floor plans &amp; navigation paths (without duplicating shared venue data)
                      </label>
                    </div>
                  )}
                </div>
              )
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="admin-label" htmlFor="new-venue-name">Venue Name *</label>
                  <input
                    id="new-venue-name"
                    type="text"
                    className="admin-input"
                    value={newVenueName}
                    onChange={(e) => setNewVenueName(e.target.value)}
                    placeholder="e.g. BMICH Convention Center"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="new-venue-loc">City / Address</label>
                  <input
                    id="new-venue-loc"
                    type="text"
                    className="admin-input"
                    value={newVenueLocation}
                    onChange={(e) => setNewVenueLocation(e.target.value)}
                    placeholder="e.g. Colombo 07"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="new-venue-lat">Center Latitude</label>
                  <input
                    id="new-venue-lat"
                    type="text"
                    className="admin-input"
                    value={newVenueLat}
                    onChange={(e) => setNewVenueLat(e.target.value)}
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="new-venue-lng">Center Longitude</label>
                  <input
                    id="new-venue-lng"
                    type="text"
                    className="admin-input"
                    value={newVenueLng}
                    onChange={(e) => setNewVenueLng(e.target.value)}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1', padding: '0.85rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #D6D3CB' }}>
                  <div className="admin-label" style={{ marginBottom: '0.5rem' }}>Buildings &amp; Floors</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                    {newVenueBuildings.map((b) => (
                      <span
                        key={b.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.3rem 0.6rem',
                          borderRadius: '6px',
                          background: '#FFFFFF',
                          border: '1px solid #D6D3CB',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                        }}
                      >
                        {b.name} ({b.floors} {b.floors === 1 ? 'floor' : 'floors'})
                        <button
                          type="button"
                          onClick={() => setNewVenueBuildings((prev) => prev.filter((x) => x.id !== b.id))}
                          style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, color: '#E9411B' }}
                          aria-label={`Remove ${b.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ flex: '1 1 180px' }}
                      placeholder="Building / Hall name"
                      value={bldgDraftName}
                      onChange={(e) => setBldgDraftName(e.target.value)}
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="admin-input"
                      style={{ width: '95px' }}
                      value={bldgDraftFloors}
                      onChange={(e) => setBldgDraftFloors(Math.max(1, Number(e.target.value) || 1))}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        if (!bldgDraftName.trim()) return;
                        setNewVenueBuildings((prev) => [
                          ...prev,
                          { id: `bldg-${Date.now()}`, name: bldgDraftName.trim(), floors: bldgDraftFloors },
                        ]);
                        setBldgDraftName('');
                      }}
                    >
                      <Plus size={14} />
                      Add Building
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── STEP 3: EXHIBITION CONFIGURATION ───────────────────────── */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Step 3 · Exhibition Configuration</h2>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                Customize branding, categories, initial exhibitors/stalls, and schedule items for this exhibition.
              </p>
            </div>

            {/* Brand Accent */}
            <div>
              <div className="admin-label">Exhibition Accent Color</div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {BRAND_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setBrandColor(swatch)}
                    aria-label={`Select accent color ${swatch}`}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '6px',
                      background: swatch,
                      border: brandColor === swatch ? '2.5px solid #111111' : '1px solid #D6D3CB',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '1rem' }}>
              {/* Categories */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #D6D3CB' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.65rem' }}>
                  <Tag size={15} color="#E9411B" />
                  <span>Categories ({categories.length})</span>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.65rem' }}>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="e.g. Robotics, AI, Food..."
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleAddCategory}>
                    Add
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {categories.map((c) => (
                    <span
                      key={c.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.25rem 0.55rem',
                        borderRadius: '5px',
                        background: '#FFFFFF',
                        border: '1px solid #D6D3CB',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                      }}
                    >
                      {c.name}
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(c.id)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, color: '#E9411B' }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Exhibitors & Stalls */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #D6D3CB' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.65rem' }}>
                  <Store size={15} color="#E9411B" />
                  <span>Exhibitors &amp; Stalls ({stalls.length})</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.65rem' }}>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="Exhibitor / Booth name"
                    value={newStallName}
                    onChange={(e) => setNewStallName(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <select
                      className="admin-input"
                      value={newStallCatId}
                      onChange={(e) => setNewStallCatId(e.target.value)}
                    >
                      <option value="">Category (optional)</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="admin-input"
                      value={newStallFloor}
                      onChange={(e) => setNewStallFloor(e.target.value)}
                      placeholder="Floor"
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAddStall}>
                      Add
                    </button>
                  </div>
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {stalls.map((s) => (
                    <li
                      key={s.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.35rem 0.55rem',
                        borderRadius: '5px',
                        background: '#FFFFFF',
                        border: '1px solid #D6D3CB',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span><strong>{s.name}</strong> · {s.floor || 'Floor 1'}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStall(s.id)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#E9411B' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Schedule */}
            <div style={{ padding: '1rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #D6D3CB' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.65rem' }}>
                <Clock size={15} color="#E9411B" />
                <span>Exhibition Schedule ({scheduleEvents.length})</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.5rem', marginBottom: '0.65rem' }}>
                <input
                  type="text"
                  className="admin-input"
                  placeholder="Session title (e.g. Opening Keynote)"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                />
                <input
                  type="text"
                  className="admin-input"
                  placeholder="Stage / Location"
                  value={newEventLocation}
                  onChange={(e) => setNewEventLocation(e.target.value)}
                />
                <input
                  type="datetime-local"
                  className="admin-input"
                  value={newEventStart}
                  onChange={(e) => setNewEventStart(e.target.value)}
                />
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="datetime-local"
                    className="admin-input"
                    value={newEventEnd}
                    onChange={(e) => setNewEventEnd(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleAddScheduleEvent}>
                    Add
                  </button>
                </div>
              </div>
              {scheduleEvents.length > 0 && (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {scheduleEvents.map((ev) => (
                    <li
                      key={ev.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.4rem 0.6rem',
                        borderRadius: '5px',
                        background: '#FFFFFF',
                        border: '1px solid #D6D3CB',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span>
                        <strong>{ev.title}</strong> ({ev.location || 'Main Stage'})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveScheduleEvent(ev.id)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#E9411B' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ── STEP 4: REVIEW & PUBLISH ───────────────────────────────── */}
        {step === 4 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(260px, 1fr)', gap: '1.5rem', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Step 4 · Review &amp; Publish</h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
                  Preview your exhibition configuration, save as a draft, or publish to generate the public visitor link and QR code.
                </p>
              </div>

              <div style={{ padding: '1.1rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #111111' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                  <span style={{ width: 10, height: 10, borderRadius: '999px', background: brandColor }} />
                  <strong style={{ fontSize: '1.1rem' }}>{title || 'Untitled Exhibition'}</strong>
                </div>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: '#57534E' }}>
                  {description || 'No description provided.'}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.55rem', fontSize: '0.8rem' }}>
                  <div><Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> {startDate || 'TBA'} – {endDate || 'TBA'}</div>
                  <div><MapPin size={13} style={{ display: 'inline', marginRight: 4 }} /> {selectedVenueObj?.name || 'No venue linked'}</div>
                  <div><Tag size={13} style={{ display: 'inline', marginRight: 4 }} /> {categories.length} categories</div>
                  <div><Store size={13} style={{ display: 'inline', marginRight: 4 }} /> {stalls.length} exhibitors</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSaveDraft}
                  disabled={saving}
                >
                  <Save size={14} />
                  Save as Draft
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handlePublish('published')}
                  disabled={saving}
                >
                  <Sparkles size={14} />
                  Publish Exhibition
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ background: '#0F9D92', color: '#FFFFFF', border: 'none' }}
                  onClick={() => handlePublish('active')}
                  disabled={saving}
                >
                  <CheckCircle2 size={14} />
                  Set Active (Live Now)
                </button>
              </div>

              {savedExhibition && (
                <div style={{ paddingTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      selectExhibition(savedExhibition.id);
                      navigate('/exhibition/dashboard');
                    }}
                  >
                    Open Exhibition Workspace
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Public URL & QR Preview */}
            <div style={{ padding: '1.15rem', borderRadius: '8px', background: '#FFFFFF', border: '1px solid #D6D3CB', textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.75rem' }}>
                <QrCode size={16} color="#E9411B" />
                <span>Public Visitor Link &amp; QR</span>
              </div>

              {qrPngUrl ? (
                <>
                  <img
                    src={qrPngUrl}
                    alt="Exhibition QR Code"
                    style={{ width: 180, height: 180, margin: '0 auto 0.75rem', border: '1px solid #D6D3CB', borderRadius: '6px' }}
                  />
                  <div
                    style={{
                      padding: '0.45rem 0.6rem',
                      background: '#F4F3EE',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      wordBreak: 'break-all',
                      marginBottom: '0.75rem',
                    }}
                  >
                    {canonicalUrl}
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={handleCopyPublicUrl}>
                      {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                      {copiedUrl ? 'Copied' : 'Copy Link'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={handleDownloadQr}>
                      <Download size={12} />
                      Download QR
                    </button>
                    {(publishStatus === 'published' || publishStatus === 'active') && publicPath && (
                      <a
                        href={publicPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-xs"
                        style={{ textDecoration: 'none' }}
                      >
                        <ExternalLink size={12} />
                        Open
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <p style={{ margin: '1rem 0', fontSize: '0.8rem', color: 'var(--admin-text-muted)' }}>
                  Save Draft or Publish to generate this exhibition&apos;s unique URL and QR code.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Footer Stepper Controls */}
        <div
          style={{
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid #EAE7E0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ChevronLeft size={14} />
            Previous
          </button>

          {step < 4 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleNextStep}
              disabled={saving}
            >
              <span>{saving ? 'Saving...' : 'Save & Continue'}</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
