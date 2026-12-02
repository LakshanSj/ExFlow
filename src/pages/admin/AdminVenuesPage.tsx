import { useState } from 'react';
import {
  Building2,
  MapPin,
  Plus,
  Trash2,
  Edit2,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { supabase, type Venue, type VenueBuilding } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminModal } from '../../components/admin/AdminModal';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';

export function AdminVenuesPage() {
  const { user } = useAuth();
  const { venues, exhibitions, activeOrg, refreshExhibitions } = useExhibition();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Venue | null>(null);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('6.535472');
  const [longitude, setLongitude] = useState('80.401000');
  const [radiusMeters, setRadiusMeters] = useState('150');
  const [buildings, setBuildings] = useState<VenueBuilding[]>([]);
  const [newBldgName, setNewBldgName] = useState('');
  const [newBldgFloors, setNewBldgFloors] = useState(1);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingVenue(null);
    setName('');
    setLocation('');
    setDescription('');
    setLatitude('6.535472');
    setLongitude('80.401000');
    setRadiusMeters('150');
    setBuildings([{ id: `bldg-${Date.now()}`, name: 'Main Hall', floors: 1 }]);
    setIsModalOpen(true);
  };

  const openEditModal = (v: Venue) => {
    setEditingVenue(v);
    setName(v.name);
    setLocation(v.location || '');
    setDescription(v.description || '');
    setLatitude(String(v.latitude));
    setLongitude(String(v.longitude));
    setRadiusMeters(String(v.radius_meters || 150));
    setBuildings(Array.isArray(v.buildings) ? v.buildings : []);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        organization_id: activeOrg?.id || null,
        name: name.trim(),
        location: location.trim() || null,
        description: description.trim() || null,
        latitude: parseFloat(latitude) || 6.535472,
        longitude: parseFloat(longitude) || 80.401000,
        radius_meters: parseInt(radiusMeters, 10) || 150,
        buildings,
      };

      if (editingVenue) {
        const { error } = await supabase.from('venues').update(payload).eq('id', editingVenue.id);
        if (error) throw error;
        setMessage(`Updated venue "${name.trim()}".`);
      } else {
        const { error } = await supabase
          .from('venues')
          .insert({ ...payload, created_by: user?.id || null });
        if (error) throw error;
        setMessage(`Created reusable venue "${name.trim()}".`);
      }

      setIsModalOpen(false);
      await refreshExhibitions();
    } catch (err) {
      console.error('Error saving venue:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await supabase.from('venues').delete().eq('id', deleteTarget.id);
    setDeleteTarget(null);
    setMessage(`Deleted venue "${deleteTarget.name}".`);
    await refreshExhibitions();
  };

  return (
    <main className="admin-page">
      <AdminPageHeader
        title="Venues & Physical Infrastructure"
        subtitle="Manage reusable venues, buildings, and floor layouts shared across multiple exhibitions."
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
            <Plus size={15} />
            Add Venue
          </button>
        }
      />

      {message && (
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
          <span>{message}</span>
        </div>
      )}

      {venues.length === 0 ? (
        <div className="admin-card" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
          <Building2 size={28} color="#E9411B" style={{ margin: '0 auto 0.75rem' }} />
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem', fontWeight: 800 }}>No Venues Registered</h2>
          <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: 'var(--admin-text-muted)' }}>
            Create a physical venue once and reuse its buildings, floors, and navigation maps across multiple exhibitions.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
            <Plus size={14} />
            Create Venue
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '1.15rem' }}>
          {venues.map((v) => {
            const linkedCount = exhibitions.filter((e) => e.venue_id === v.id).length;
            const totalFloors = (v.buildings || []).reduce((acc, b) => acc + (b.floors || 1), 0);

            return (
              <article key={v.id} className="admin-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{v.name}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginTop: '0.25rem' }}>
                      <MapPin size={13} color="#E9411B" />
                      <span>{v.location || 'Location unspecified'}</span>
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '0.2rem 0.55rem',
                      borderRadius: '5px',
                      background: '#F4F3EE',
                      border: '1px solid #D6D3CB',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                    }}
                  >
                    {linkedCount} {linkedCount === 1 ? 'exhibition' : 'exhibitions'}
                  </span>
                </div>

                {v.description && (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--admin-text-muted)' }}>
                    {v.description}
                  </p>
                )}

                <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.78rem', fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Building2 size={13} /> {(v.buildings || []).length} buildings
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Layers size={13} /> {totalFloors} floors
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.65rem', borderTop: '1px solid #EAE7E0' }}>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => openEditModal(v)}>
                    <Edit2 size={12} />
                    Edit Venue
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: '#DC2626', marginLeft: 'auto' }}
                    onClick={() => setDeleteTarget(v)}
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <AdminModal
          onClose={() => setIsModalOpen(false)}
          title={editingVenue ? `Edit Venue: ${editingVenue.name}` : 'Add Reusable Venue'}
          footer={
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save Venue'}
              </button>
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div>
              <label className="admin-label">Venue Name *</label>
              <input className="admin-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. City Convention Hall" />
            </div>
            <div>
              <label className="admin-label">Location / Address</label>
              <input className="admin-input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Colombo, Sri Lanka" />
            </div>
            <div>
              <label className="admin-label">Description</label>
              <textarea className="admin-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.65rem' }}>
              <div>
                <label className="admin-label">Latitude</label>
                <input className="admin-input" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
              </div>
              <div>
                <label className="admin-label">Longitude</label>
                <input className="admin-input" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
              </div>
              <div>
                <label className="admin-label">Radius (m)</label>
                <input className="admin-input" value={radiusMeters} onChange={(e) => setRadiusMeters(e.target.value)} />
              </div>
            </div>

            <div style={{ padding: '0.75rem', background: '#FAF9F6', borderRadius: '6px', border: '1px solid #D6D3CB' }}>
              <div className="admin-label" style={{ marginBottom: '0.45rem' }}>Buildings &amp; Floors</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
                {buildings.map((b) => (
                  <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.25rem 0.55rem', background: '#FFF', border: '1px solid #D6D3CB', borderRadius: '5px', fontSize: '0.76rem' }}>
                    {b.name} ({b.floors}F)
                    <button
                      type="button"
                      onClick={() => setBuildings((prev) => prev.filter((x) => x.id !== b.id))}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#E9411B' }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <input
                  className="admin-input"
                  placeholder="Building name"
                  value={newBldgName}
                  onChange={(e) => setNewBldgName(e.target.value)}
                />
                <input
                  type="number"
                  min={1}
                  className="admin-input"
                  style={{ width: '80px' }}
                  value={newBldgFloors}
                  onChange={(e) => setNewBldgFloors(Math.max(1, Number(e.target.value) || 1))}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    if (!newBldgName.trim()) return;
                    setBuildings((prev) => [...prev, { id: `bldg-${Date.now()}`, name: newBldgName.trim(), floors: newBldgFloors }]);
                    setNewBldgName('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </AdminModal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Venue"
        message={`Delete "${deleteTarget?.name}"? Exhibitions referencing this venue will keep their own exhibitors, schedule, and analytics.`}
        confirmLabel="Delete Venue"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}
