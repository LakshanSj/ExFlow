import { useEffect, useState, useMemo, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Store as StoreIcon,
  LayoutDashboard,
  Gift,
  BarChart3,
  QrCode,
  ExternalLink,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Clock,
  Star,
  Image as ImageIcon,
  Plus,
  Trash2,
  Edit2,
  Eye,
  Navigation,
  Save,
  CalendarDays,
  Phone,
  Mail,
  Globe,
} from 'lucide-react';
import {
  supabase,
  type Store,
  type Category,
  type StoreImage,
  type Promotion,
} from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { isStoreCurrentlyOpen, formatStoreHours } from '../../utils/storeHours';
import { useAllStallRatings } from '../../services/stallRatingService';
import { QrCodeModal } from '../../components/admin/QrCodeModal';
import { type QrCalibrateTarget } from '../../utils/qrCodeGenerator';

type ExhibitorTab = 'overview' | 'profile' | 'promotions' | 'analytics';

interface AnalyticsRow {
  id: string;
  event_type: string;
  created_at: string;
}

export function ExhibitorPortalPage() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { getRating } = useAllStallRatings();

  const [activeTab, setActiveTab] = useState<ExhibitorTab>('overview');
  const [loading, setLoading] = useState(true);
  const [ownedStores, setOwnedStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [categories, setCategories] = useState<Category[]>([]);

  // Sub-resources for selected store
  const [gallery, setGallery] = useState<StoreImage[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsRow[]>([]);
  const [analyticsUnavailable, setAnalyticsUnavailable] = useState(false);

  // Profile Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [openingTime, setOpeningTime] = useState('09:00');
  const [closingTime, setClosingTime] = useState('21:00');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Gallery input
  const [newImageUrl, setNewImageUrl] = useState('');
  const [addingImage, setAddingImage] = useState(false);

  // Promotion Form State
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoBanner, setPromoBanner] = useState('');
  const [promoStart, setPromoStart] = useState('');
  const [promoEnd, setPromoEnd] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  // QR Modal
  const [qrTarget, setQrTarget] = useState<QrCalibrateTarget | null>(null);

  const selectedStore = useMemo(
    () => ownedStores.find((s) => s.id === selectedStoreId) ?? ownedStores[0] ?? null,
    [ownedStores, selectedStoreId]
  );

  // Load exhibitor's assigned stores + categories
  useEffect(() => {
    if (!user) return;
    async function loadOwnedStores() {
      setLoading(true);
      try {
        const [storesRes, catsRes] = await Promise.all([
          supabase
            .from('stores')
            .select(`
              *,
              categories:category_id (id, name, color),
              exhibitions:exhibition_id (id, title)
            `)
            .eq('store_admin_id', user!.id)
            .order('name'),
          supabase.from('categories').select('*').order('name'),
        ]);
        const list = (storesRes.data || []) as Store[];
        setOwnedStores(list);
        if (list.length > 0 && !selectedStoreId) {
          setSelectedStoreId(list[0].id);
        }
        setCategories(catsRes.data || []);
      } catch (err) {
        console.error('Error loading exhibitor stores:', err);
      } finally {
        setLoading(false);
      }
    }
    loadOwnedStores();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Populate form & load sub-resources whenever selectedStore changes
  useEffect(() => {
    if (!selectedStore) return;
    setName(selectedStore.name || '');
    setDescription(selectedStore.description || '');
    setCategoryId(selectedStore.category_id || '');
    setLogoUrl(selectedStore.logo_url || '');
    setOpeningTime((selectedStore.opening_time || '09:00:00').slice(0, 5));
    setClosingTime((selectedStore.closing_time || '21:00:00').slice(0, 5));
    setPhone(selectedStore.phone || '');
    setEmail(selectedStore.email || '');
    setWebsite(selectedStore.website || '');

    async function loadStoreResources(storeId: string) {
      const [imgRes, promoRes, analyticsRes] = await Promise.all([
        supabase.from('store_images').select('*').eq('store_id', storeId).order('created_at', { ascending: false }),
        supabase.from('promotions').select('*').eq('store_id', storeId).order('created_at', { ascending: false }),
        supabase
          .from('analytics_events')
          .select('id, event_type, created_at')
          .eq('target_id', storeId)
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      setGallery(imgRes.data || []);
      setPromotions(promoRes.data || []);
      if (analyticsRes.error) {
        setAnalyticsUnavailable(true);
        setAnalytics([]);
      } else {
        setAnalyticsUnavailable(false);
        setAnalytics(analyticsRes.data || []);
      }
    }

    loadStoreResources(selectedStore.id);
  }, [selectedStore]);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  // ── Profile Save ────────────────────────────────────────────────────────────
  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    if (!name.trim()) {
      showFeedback('err', 'Display name is required.');
      return;
    }

    setSavingProfile(true);
    try {
      const updates = {
        name: name.trim(),
        description: description.trim() || null,
        category_id: categoryId || null,
        logo_url: logoUrl.trim() || null,
        opening_time: openingTime ? `${openingTime}:00` : null,
        closing_time: closingTime ? `${closingTime}:00` : null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        website: website.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from('stores')
        .update(updates)
        .eq('id', selectedStore.id)
        .eq('store_admin_id', user!.id);
      if (error) throw error;

      setOwnedStores((prev) =>
        prev.map((s) => (s.id === selectedStore.id ? { ...s, ...updates } : s))
      );
      showFeedback('ok', 'Booth profile saved and updated for visitors.');
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Failed to save booth profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // ── Gallery Handlers ────────────────────────────────────────────────────────
  const handleAddImage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStore || !newImageUrl.trim()) return;
    setAddingImage(true);
    try {
      const { data, error } = await supabase
        .from('store_images')
        .insert({ store_id: selectedStore.id, image_url: newImageUrl.trim() })
        .select()
        .single();
      if (error) throw error;
      if (data) setGallery((prev) => [data, ...prev]);
      setNewImageUrl('');
      showFeedback('ok', 'Photo added to booth gallery.');
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Could not add image.');
    } finally {
      setAddingImage(false);
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!window.confirm('Remove this image from your booth gallery?')) return;
    try {
      const { error } = await supabase.from('store_images').delete().eq('id', imageId);
      if (error) throw error;
      setGallery((prev) => prev.filter((img) => img.id !== imageId));
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Could not remove image.');
    }
  };

  // ── Promotion Handlers ──────────────────────────────────────────────────────
  const resetPromoForm = () => {
    setEditingPromoId(null);
    setPromoTitle('');
    setPromoDesc('');
    setPromoCode('');
    setPromoBanner('');
    setPromoStart('');
    setPromoEnd('');
  };

  const handleSavePromotion = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    if (!promoTitle.trim()) {
      showFeedback('err', 'Promotion title is required.');
      return;
    }
    if (promoStart && promoEnd && promoEnd < promoStart) {
      showFeedback('err', 'End date must be on or after start date.');
      return;
    }

    setSavingPromo(true);
    try {
      const payload = {
        store_id: selectedStore.id,
        title: promoTitle.trim(),
        description: promoDesc.trim() || null,
        discount_code: promoCode.trim() || null,
        banner_url: promoBanner.trim() || null,
        start_date: promoStart || null,
        end_date: promoEnd || null,
        is_active: true,
      };
      if (editingPromoId) {
        const { data, error } = await supabase
          .from('promotions')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editingPromoId)
          .select()
          .single();
        if (error) throw error;
        if (data) setPromotions((prev) => prev.map((p) => (p.id === editingPromoId ? data : p)));
        showFeedback('ok', 'Promotion updated.');
      } else {
        const { data, error } = await supabase.from('promotions').insert(payload).select().single();
        if (error) throw error;
        if (data) setPromotions((prev) => [data, ...prev]);
        showFeedback('ok', 'Promotion published.');
      }
      resetPromoForm();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Could not save promotion.');
    } finally {
      setSavingPromo(false);
    }
  };

  const handleTogglePromo = async (promo: Promotion) => {
    try {
      const next = !promo.is_active;
      const { error } = await supabase
        .from('promotions')
        .update({ is_active: next, updated_at: new Date().toISOString() })
        .eq('id', promo.id);
      if (error) throw error;
      setPromotions((prev) => prev.map((p) => (p.id === promo.id ? { ...p, is_active: next } : p)));
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Failed to update promotion status.');
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    if (!window.confirm('Delete this promotion?')) return;
    try {
      const { error } = await supabase.from('promotions').delete().eq('id', promoId);
      if (error) throw error;
      setPromotions((prev) => prev.filter((p) => p.id !== promoId));
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Failed to delete promotion.');
    }
  };

  // ── Metrics ─────────────────────────────────────────────────────────────────
  const ratingSummary = selectedStore ? getRating(selectedStore.id, selectedStore.name) : null;
  const boothViews = analytics.filter((a) => a.event_type === 'store_view').length;
  const routeCount = analytics.filter((a) => a.event_type === 'route_calculation').length;
  const activePromos = promotions.filter((p) => p.is_active);
  const isOpenNow = selectedStore ? isStoreCurrentlyOpen(selectedStore.opening_time, selectedStore.closing_time) : null;

  const navItems: Array<{ id: ExhibitorTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'profile', label: 'Booth Profile', icon: <StoreIcon size={17} /> },
    { id: 'promotions', label: 'Promotions', icon: <Gift size={17} /> },
    { id: 'analytics', label: 'Performance', icon: <BarChart3 size={17} /> },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--exnav-bg)', color: 'var(--exnav-ink)', display: 'flex', flexDirection: 'column', fontFamily: 'var(--exnav-font-sans)' }}>
      {/* Top Bar */}
      <header
        style={{
          height: 60,
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          padding: '0 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          position: 'sticky',
          top: 0,
          zIndex: 40,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{ width: 32, height: 32, borderRadius: '0.5rem', background: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
            <StoreIcon size={17} />
          </div>
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, lineHeight: 1.2 }}>Exhibitor Portal</div>
            <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{profile?.name || user?.email}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {ownedStores.length > 1 && (
            <select
              value={selectedStore?.id || ''}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              style={{
                padding: '0.4rem 0.65rem',
                borderRadius: '0.45rem',
                border: '1px solid #CBD5E1',
                background: '#fff',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}
            >
              {ownedStores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.7rem',
              borderRadius: '0.45rem',
              border: '1px solid #CBD5E1',
              color: '#334155',
              fontSize: '0.8rem',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={14} /> <span className="hidden sm:inline">Visitor App</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.7rem',
              borderRadius: '0.45rem',
              border: '1px solid #FECDD3',
              background: '#FFF1F2',
              color: '#BE123C',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <LogOut size={14} /> <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, maxWidth: 1280, width: '100%', margin: '0 auto', gap: '1.25rem', padding: '1.25rem', paddingBottom: '5rem' }}>
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex" style={{ width: 220, flexShrink: 0, flexDirection: 'column', gap: '0.3rem' }}>
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '0.55rem',
                  border: 'none',
                  background: active ? '#2563EB' : 'transparent',
                  color: active ? '#FFFFFF' : '#475569',
                  fontSize: '0.86rem',
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {feedback && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '0.55rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                background: feedback.type === 'ok' ? '#ECFDF5' : '#FFF1F2',
                border: `1px solid ${feedback.type === 'ok' ? '#A7F3D0' : '#FECDD3'}`,
                color: feedback.type === 'ok' ? '#047857' : '#BE123C',
              }}
            >
              {feedback.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {feedback.text}
            </div>
          )}

          {loading ? (
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
              Loading your exhibitor booth...
            </div>
          ) : !selectedStore ? (
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '2.5rem', textAlign: 'center' }}>
              <StoreIcon size={36} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.35rem' }}>No Booth Assigned Yet</h2>
              <p style={{ fontSize: '0.86rem', color: '#64748B', maxWidth: 420, margin: '0 auto' }}>
                Your account does not have an exhibitor stall assigned yet. Contact the event organizer to link your stall.
              </p>
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {activeTab === 'overview' && (
                <>
                  <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0 }}>
                      {selectedStore.logo_url ? (
                        <img src={selectedStore.logo_url} alt={selectedStore.name} style={{ width: 60, height: 60, borderRadius: '0.75rem', objectFit: 'cover', border: '1px solid #E2E8F0' }} />
                      ) : (
                        <div style={{ width: 60, height: 60, borderRadius: '0.75rem', background: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.35rem' }}>
                          {selectedStore.name[0]}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>{selectedStore.name}</h1>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.35rem', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: 600, padding: '0.18rem 0.55rem', borderRadius: '9999px', background: isOpenNow ? '#ECFDF5' : '#F1F5F9', color: isOpenNow ? '#047857' : '#475569' }}>
                            {isOpenNow ? 'Open Now' : 'Closed'} · {formatStoreHours(selectedStore.opening_time, selectedStore.closing_time)}
                          </span>
                          {selectedStore.exhibitions?.title && (
                            <span style={{ fontSize: '0.74rem', fontWeight: 600, padding: '0.18rem 0.55rem', borderRadius: '9999px', background: '#EFF6FF', color: '#1D4ED8', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <CalendarDays size={12} /> {selectedStore.exhibitions.title}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      {selectedStore.latitude && selectedStore.longitude && (
                        <button
                          type="button"
                          onClick={() =>
                            setQrTarget({
                              id: selectedStore.id,
                              name: selectedStore.name,
                              type: 'store',
                              latitude: selectedStore.latitude!,
                              longitude: selectedStore.longitude!,
                              floor: selectedStore.floor || '1',
                            })
                          }
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.85rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', background: '#fff', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          <QrCode size={15} /> Booth QR Code
                        </button>
                      )}
                      <Link
                        to={`/map?to=${selectedStore.id}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.85rem', borderRadius: '0.5rem', background: '#2563EB', color: '#fff', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none' }}
                      >
                        <Navigation size={15} /> Preview on Map
                      </Link>
                    </div>
                  </section>

                  {/* KPI Row */}
                  <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                    {[
                      { label: 'Booth Views', value: analyticsUnavailable ? 'Unavailable' : boothViews, icon: <Eye size={16} color="#2563EB" /> },
                      { label: 'Route Navigations', value: analyticsUnavailable ? 'Unavailable' : routeCount, icon: <Navigation size={16} color="#0D9488" /> },
                      { label: 'Visitor Rating', value: ratingSummary ? `${ratingSummary.average.toFixed(1)} ★ (${ratingSummary.total_votes})` : 'No ratings', icon: <Star size={16} color="#D97706" /> },
                      { label: 'Active Promotions', value: activePromos.length, icon: <Gift size={16} color="#7C3AED" /> },
                    ].map((kpi) => (
                      <div key={kpi.label} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: '#64748B', fontWeight: 600 }}>
                          {kpi.label}
                          {kpi.icon}
                        </div>
                        <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0F172A' }}>{kpi.value}</div>
                      </div>
                    ))}
                  </section>

                  {/* Active Promotion & Quick Info */}
                  <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
                    <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.15rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <h2 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>Current Promotion</h2>
                        <button type="button" onClick={() => setActiveTab('promotions')} style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                          Manage
                        </button>
                      </div>
                      {activePromos.length === 0 ? (
                        <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0 }}>
                          No active promotions. Create one to attract more visitors to your booth.
                        </p>
                      ) : (
                        <div style={{ padding: '0.85rem', borderRadius: '0.55rem', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{activePromos[0].title}</div>
                          {activePromos[0].discount_code && (
                            <span style={{ display: 'inline-block', marginTop: '0.35rem', fontSize: '0.74rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '0.35rem', background: '#EFF6FF', color: '#1D4ED8' }}>
                              Code: {activePromos[0].discount_code}
                            </span>
                          )}
                          {activePromos[0].description && (
                            <p style={{ fontSize: '0.8rem', color: '#475569', margin: '0.45rem 0 0' }}>{activePromos[0].description}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.15rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <h2 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>Booth Details</h2>
                        <button type="button" onClick={() => setActiveTab('profile')} style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                          Edit
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.83rem', color: '#475569' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Clock size={14} /> Floor {selectedStore.floor || '1'} · {formatStoreHours(selectedStore.opening_time, selectedStore.closing_time)}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Phone size={14} /> {selectedStore.phone || 'No phone set'}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Mail size={14} /> {selectedStore.email || 'No email set'}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Globe size={14} /> {selectedStore.website || 'No website set'}</div>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* PROFILE & GALLERY TAB */}
              {activeTab === 'profile' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <form onSubmit={handleSaveProfile} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>Edit Booth Profile</h2>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.85rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Display Name *</label>
                        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Category</label>
                        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} style={inputStyle}>
                          <option value="">Uncategorized</option>
                          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Opening Time</label>
                        <input type="time" value={openingTime} onChange={(e) => setOpeningTime(e.target.value)} style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Closing Time</label>
                        <input type="time" value={closingTime} onChange={(e) => setClosingTime(e.target.value)} style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Phone</label>
                        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+94 ..." style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Email</label>
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="booth@example.com" style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Website / Social URL</label>
                        <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Logo Image URL</label>
                        <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Description &amp; Products / Projects</label>
                      <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" disabled={savingProfile} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.1rem', borderRadius: '0.5rem', background: '#2563EB', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}>
                        <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Booth Profile'}
                      </button>
                    </div>
                  </form>

                  {/* Gallery */}
                  <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem' }}>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <ImageIcon size={17} color="#2563EB" /> Booth Photo Gallery ({gallery.length})
                    </h2>
                    <form onSubmit={handleAddImage} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                      <input value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} placeholder="Paste image URL (https://...)" style={{ ...inputStyle, flex: 1 }} />
                      <button type="submit" disabled={addingImage} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 0.9rem', borderRadius: '0.5rem', background: '#0F172A', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}>
                        <Plus size={15} /> Add
                      </button>
                    </form>
                    {gallery.length === 0 ? (
                      <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0 }}>No gallery photos added yet.</p>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.75rem' }}>
                        {gallery.map((img) => (
                          <div key={img.id} style={{ position: 'relative', borderRadius: '0.55rem', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
                            <img src={img.image_url} alt="Booth" style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }} />
                            <button
                              type="button"
                              onClick={() => handleDeleteImage(img.id)}
                              title="Remove image"
                              style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: '9999px', background: 'rgba(15,23,42,0.75)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* PROMOTIONS TAB */}
              {activeTab === 'promotions' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <form onSubmit={handleSavePromotion} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
                      {editingPromoId ? 'Edit Promotion' : 'Create Promotion'}
                    </h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Title *</label>
                        <input value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} required style={inputStyle} placeholder="e.g. Live Robotics Demo + 20% Off" />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Discount / Promo Code</label>
                        <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} style={inputStyle} placeholder="EXPO20" />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Start Date</label>
                        <input type="date" value={promoStart} onChange={(e) => setPromoStart(e.target.value)} style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>End Date</label>
                        <input type="date" value={promoEnd} onChange={(e) => setPromoEnd(e.target.value)} style={inputStyle} />
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Highlighted Content / Description</label>
                      <textarea rows={2} value={promoDesc} onChange={(e) => setPromoDesc(e.target.value)} style={inputStyle} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                      {editingPromoId && (
                        <button type="button" onClick={resetPromoForm} style={{ padding: '0.5rem 0.9rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', background: '#fff', fontWeight: 600, fontSize: '0.84rem', cursor: 'pointer' }}>
                          Cancel
                        </button>
                      )}
                      <button type="submit" disabled={savingPromo} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', borderRadius: '0.5rem', background: '#2563EB', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.84rem', cursor: 'pointer' }}>
                        <Plus size={15} /> {savingPromo ? 'Saving...' : editingPromoId ? 'Update Promotion' : 'Publish Promotion'}
                      </button>
                    </div>
                  </form>

                  <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.85rem' }}>Your Promotions ({promotions.length})</h3>
                    {promotions.length === 0 ? (
                      <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0 }}>No promotions created yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {promotions.map((p) => (
                          <div key={p.id} style={{ padding: '0.85rem', borderRadius: '0.55rem', border: '1px solid #E2E8F0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <strong style={{ fontSize: '0.9rem' }}>{p.title}</strong>
                                <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.5rem', borderRadius: '9999px', background: p.is_active ? '#ECFDF5' : '#F1F5F9', color: p.is_active ? '#047857' : '#475569' }}>
                                  {p.is_active ? 'Active' : 'Paused'}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.2rem' }}>
                                {p.start_date || 'Anytime'} → {p.end_date || 'Ongoing'} {p.discount_code ? `· Code: ${p.discount_code}` : ''}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button type="button" onClick={() => handleTogglePromo(p)} style={{ padding: '0.35rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #CBD5E1', background: '#fff', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                                {p.is_active ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPromoId(p.id);
                                  setPromoTitle(p.title);
                                  setPromoDesc(p.description || '');
                                  setPromoCode(p.discount_code || '');
                                  setPromoBanner(p.banner_url || '');
                                  setPromoStart(p.start_date || '');
                                  setPromoEnd(p.end_date || '');
                                }}
                                style={{ padding: '0.35rem 0.55rem', borderRadius: '0.4rem', border: '1px solid #CBD5E1', background: '#fff', cursor: 'pointer' }}
                                title="Edit"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePromo(p.id)}
                                style={{ padding: '0.35rem 0.55rem', borderRadius: '0.4rem', border: '1px solid #FECDD3', background: '#FFF1F2', color: '#BE123C', cursor: 'pointer' }}
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* ANALYTICS TAB */}
              {activeTab === 'analytics' && (
                <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>Booth Performance &amp; Engagement</h2>
                  {analyticsUnavailable ? (
                    <p style={{ fontSize: '0.85rem', color: '#64748B', margin: 0 }}>
                      Analytics access requires applying <code>database/exhibitor_portal_rls.sql</code> on Supabase.
                    </p>
                  ) : (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                        <div style={{ padding: '0.9rem', borderRadius: '0.55rem', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                          <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 600 }}>Total Profile Views</div>
                          <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.25rem' }}>{boothViews}</div>
                        </div>
                        <div style={{ padding: '0.9rem', borderRadius: '0.55rem', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                          <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 600 }}>Directions Started</div>
                          <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.25rem' }}>{routeCount}</div>
                        </div>
                        <div style={{ padding: '0.9rem', borderRadius: '0.55rem', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                          <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 600 }}>Average Rating</div>
                          <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.25rem' }}>
                            {ratingSummary ? `${ratingSummary.average.toFixed(1)} ★` : '—'}
                          </div>
                        </div>
                      </div>

                      {analytics.length === 0 ? (
                        <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0 }}>No visitor engagement events logged for this booth yet.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>Recent Activity</div>
                          {analytics.slice(0, 10).map((ev) => (
                            <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '0.5rem 0.75rem', borderRadius: '0.45rem', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                              <span>{ev.event_type === 'route_calculation' ? 'Visitor navigated to booth' : 'Visitor viewed booth profile'}</span>
                              <span style={{ color: '#64748B' }}>{new Date(ev.created_at).toLocaleString()}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          zIndex: 50,
        }}
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.2rem',
                padding: '0.55rem 0.25rem',
                border: 'none',
                background: 'transparent',
                color: active ? '#2563EB' : '#64748B',
                fontSize: '0.7rem',
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {qrTarget && (
        <QrCodeModal
          isOpen={Boolean(qrTarget)}
          onClose={() => setQrTarget(null)}
          target={qrTarget}
        />
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.5rem 0.75rem',
  borderRadius: '0.45rem',
  border: '1px solid #CBD5E1',
  background: '#FFFFFF',
  color: '#0F172A',
  fontSize: '0.86rem',
};
