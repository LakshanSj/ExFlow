import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Compass,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  Navigation2,
  Store,
  Coffee,
} from 'lucide-react';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import {
  DEFAULT_VENUE_CONFIG,
  loadActiveVenueConfig,
  saveActiveVenueConfig,
  resetActiveVenueConfig,
  validateVenueConfig,
  type VenueConfig,
  type VenueType,
  type MapProvider,
} from '../../config/venueConfig';

const STEPS = [
  { id: 1, title: 'Organization & Venue' },
  { id: 2, title: 'Geography & Map' },
  { id: 3, title: 'Buildings & Zones' },
  { id: 4, title: 'Graph & Exhibitors' },
  { id: 5, title: 'Validate & Publish' },
] as const;

export function AdminOnboardingPage() {
  const [step, setStep] = useState<number>(1);
  const [config, setConfig] = useState<VenueConfig>(() => loadActiveVenueConfig());
  const [newBuildingName, setNewBuildingName] = useState('');
  const [newBuildingFloors, setNewBuildingFloors] = useState(1);
  const [newBuildingZone, setNewBuildingZone] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAddBuilding = () => {
    const trimmed = newBuildingName.trim();
    if (!trimmed) return;
    setConfig((prev) => ({
      ...prev,
      buildings: [
        ...prev.buildings,
        {
          id: `bldg-${Date.now()}`,
          name: trimmed,
          floors: Math.max(1, newBuildingFloors),
          zone: newBuildingZone.trim() || 'Main Zone',
        },
      ],
    }));
    setNewBuildingName('');
    setNewBuildingFloors(1);
    setNewBuildingZone('');
  };

  const handleRemoveBuilding = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      buildings: prev.buildings.filter((b) => b.id !== id),
    }));
  };

  const handleSaveDraft = () => {
    saveActiveVenueConfig(config);
    setStatusMessage('Draft saved locally.');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handlePublish = () => {
    const validationErrors = validateVenueConfig(config);
    setErrors(validationErrors);
    if (validationErrors.length > 0) {
      setStatusMessage(null);
      return;
    }
    saveActiveVenueConfig(config);
    setStatusMessage(`Venue "${config.venueName}" validated and published as active configuration.`);
  };

  const handleResetToDefault = () => {
    const def = resetActiveVenueConfig();
    setConfig(def);
    setErrors([]);
    setStatusMessage(`Reset to default venue (${DEFAULT_VENUE_CONFIG.venueName}).`);
  };

  return (
    <main className="admin-page">
      <AdminPageHeader
        title="Venue Onboarding Wizard"
        subtitle="Configure organization, geographic bounds, buildings, and platform features for any venue"
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetToDefault}>
              <RotateCcw size={14} />
              Reset Default
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveDraft}>
              <Save size={14} />
              Save Draft
            </button>
          </div>
        }
      />

      {/* Stepper */}
      <section
        aria-label="Onboarding steps"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '0.5rem',
          marginBottom: '1.25rem',
        }}
      >
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.7rem 0.85rem',
                borderRadius: '0.75rem',
                border: active ? '1px solid var(--admin-primary)' : '1px solid var(--admin-border)',
                background: active ? 'var(--admin-primary-soft)' : 'var(--admin-surface)',
                color: active ? 'var(--admin-primary)' : 'var(--admin-text)',
                fontWeight: active ? 700 : 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '9999px',
                  background: done
                    ? 'var(--admin-success)'
                    : active
                      ? 'var(--admin-primary)'
                      : 'var(--admin-surface-subtle)',
                  color: done || active ? '#fff' : 'var(--admin-text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {done ? '✓' : s.id}
              </span>
              <span>{s.title}</span>
            </button>
          );
        })}
      </section>

      {statusMessage && (
        <div
          role="status"
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            borderRadius: '0.75rem',
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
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

      {errors.length > 0 && (
        <div
          role="alert"
          style={{
            marginBottom: '1rem',
            padding: '0.85rem 1rem',
            borderRadius: '0.75rem',
            background: '#FFF1F2',
            border: '1px solid #FECDD3',
            color: '#9F1239',
            fontSize: '0.84rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.35rem' }}>
            <AlertCircle size={16} />
            <span>Please resolve the following before publishing:</span>
          </div>
          <ul style={{ marginLeft: '1.25rem' }}>
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Step Content Card */}
      <section
        style={{
          background: 'var(--admin-surface)',
          border: '1px solid var(--admin-border)',
          borderRadius: '1rem',
          padding: '1.5rem',
        }}
      >
        {step === 1 && (
          <div style={{ display: 'grid', gap: '1rem', maxWidth: 640 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              1. Organization & Venue Identity
            </h2>
            <div className="form-group">
              <label className="form-label" htmlFor="onb-org">Organization Name</label>
              <input
                id="onb-org"
                className="form-input"
                value={config.organizationName}
                onChange={(e) => setConfig({ ...config, organizationName: e.target.value })}
                placeholder="e.g. Colombo Convention Authority"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="onb-venue-name">Venue / Event Name</label>
              <input
                id="onb-venue-name"
                className="form-input"
                value={config.venueName}
                onChange={(e) => setConfig({ ...config, venueName: e.target.value })}
                placeholder="e.g. Tech Expo 2026"
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-venue-id">Venue Slug ID</label>
                <input
                  id="onb-venue-id"
                  className="form-input"
                  value={config.venueId}
                  onChange={(e) => setConfig({ ...config, venueId: e.target.value.toLowerCase() })}
                  placeholder="e.g. tech-expo-2026"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-venue-type">Venue Type</label>
                <select
                  id="onb-venue-type"
                  className="form-input"
                  value={config.venueType}
                  onChange={(e) => setConfig({ ...config, venueType: e.target.value as VenueType })}
                >
                  <option value="exhibition">Exhibition</option>
                  <option value="school">School Campus</option>
                  <option value="university">University</option>
                  <option value="museum">Museum</option>
                  <option value="convention">Convention Center</option>
                  <option value="other">Other Event Space</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="onb-location-label">Location Subtitle</label>
              <input
                id="onb-location-label"
                className="form-input"
                value={config.locationLabel}
                onChange={(e) => setConfig({ ...config, locationLabel: e.target.value })}
                placeholder="City / District / Campus"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'grid', gap: '1rem', maxWidth: 640 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              2. Geographic Center, Map Provider & Features
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-lat">Center Latitude</label>
                <input
                  id="onb-lat"
                  type="number"
                  step="0.000001"
                  className="form-input"
                  value={config.centerLat}
                  onChange={(e) => setConfig({ ...config, centerLat: parseFloat(e.target.value) || 0 })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-lng">Center Longitude</label>
                <input
                  id="onb-lng"
                  type="number"
                  step="0.000001"
                  className="form-input"
                  value={config.centerLng}
                  onChange={(e) => setConfig({ ...config, centerLng: parseFloat(e.target.value) || 0 })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-zoom">Default Zoom</label>
                <input
                  id="onb-zoom"
                  type="number"
                  min={10}
                  max={22}
                  className="form-input"
                  value={config.defaultZoom}
                  onChange={(e) => setConfig({ ...config, defaultZoom: parseInt(e.target.value, 10) || 18 })}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="onb-provider">Map Tile Provider</label>
              <select
                id="onb-provider"
                className="form-input"
                value={config.mapProvider}
                onChange={(e) => setConfig({ ...config, mapProvider: e.target.value as MapProvider })}
              >
                <option value="osm">OpenStreetMap (Standard)</option>
                <option value="satellite">Satellite Imagery</option>
                <option value="custom">Custom Floorplan Overlay</option>
              </select>
            </div>
            <div style={{ display: 'grid', gap: '0.5rem', paddingTop: '0.25rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.features.enable3DLayer}
                  onChange={(e) =>
                    setConfig({ ...config, features: { ...config.features, enable3DLayer: e.target.checked } })
                  }
                />
                <span>Enable Optional 3D Venue Layer</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.features.enableQrLocalization}
                  onChange={(e) =>
                    setConfig({ ...config, features: { ...config.features, enableQrLocalization: e.target.checked } })
                  }
                />
                <span>Enable QR Anchor Re-localization</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.features.enableLiveBroadcast}
                  onChange={(e) =>
                    setConfig({ ...config, features: { ...config.features, enableLiveBroadcast: e.target.checked } })
                  }
                />
                <span>Enable Live Voice Broadcast & Announcements</span>
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'grid', gap: '1rem', maxWidth: 680 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              3. Buildings, Floors & Zones
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 90px 1.5fr auto', gap: '0.5rem', alignItems: 'end' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-bldg-name">Building / Zone Name</label>
                <input
                  id="onb-bldg-name"
                  className="form-input"
                  value={newBuildingName}
                  onChange={(e) => setNewBuildingName(e.target.value)}
                  placeholder="e.g. Science Block"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-bldg-floors">Floors</label>
                <input
                  id="onb-bldg-floors"
                  type="number"
                  min={1}
                  className="form-input"
                  value={newBuildingFloors}
                  onChange={(e) => setNewBuildingFloors(parseInt(e.target.value, 10) || 1)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="onb-bldg-zone">Zone</label>
                <input
                  id="onb-bldg-zone"
                  className="form-input"
                  value={newBuildingZone}
                  onChange={(e) => setNewBuildingZone(e.target.value)}
                  placeholder="e.g. North Wing"
                />
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleAddBuilding} style={{ height: 42 }}>
                <Plus size={15} />
                Add
              </button>
            </div>

            <div style={{ display: 'grid', gap: '0.5rem' }}>
              {config.buildings.map((b) => (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.7rem 0.9rem',
                    borderRadius: '0.75rem',
                    border: '1px solid var(--admin-border)',
                    background: 'var(--admin-surface-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <Building2 size={16} color="var(--admin-primary)" />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{b.name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--admin-text-muted)' }}>
                        {b.floors} floor{b.floors === 1 ? '' : 's'} · {b.zone}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm btn-icon"
                    onClick={() => handleRemoveBuilding(b.id)}
                    aria-label={`Remove ${b.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div style={{ display: 'grid', gap: '1rem', maxWidth: 680 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              4. Navigation Graph, Exhibitors & QR Anchors
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--admin-text-muted)', margin: 0 }}>
              Use the dedicated workspace tools below to configure your venue map graph, exhibitor booths, and facility POIs before publishing.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              <Link to="/nodes" className="btn btn-ghost" style={{ justifyContent: 'flex-start', border: '1px solid var(--admin-border)', padding: '0.9rem' }}>
                <Navigation2 size={18} color="var(--admin-primary)" />
                <span>Open Map Editor &amp; Nodes</span>
              </Link>
              <Link to="/stores" className="btn btn-ghost" style={{ justifyContent: 'flex-start', border: '1px solid var(--admin-border)', padding: '0.9rem' }}>
                <Store size={18} color="var(--admin-primary)" />
                <span>Manage Exhibitors &amp; Stalls</span>
              </Link>
              <Link to="/facilities" className="btn btn-ghost" style={{ justifyContent: 'flex-start', border: '1px solid var(--admin-border)', padding: '0.9rem' }}>
                <Coffee size={18} color="var(--admin-secondary)" />
                <span>Configure Facilities</span>
              </Link>
              <Link to="/blocks" className="btn btn-ghost" style={{ justifyContent: 'flex-start', border: '1px solid var(--admin-border)', padding: '0.9rem' }}>
                <Building2 size={18} color="var(--admin-secondary)" />
                <span>Manage Buildings &amp; Floors</span>
              </Link>
            </div>
          </div>
        )}

        {step === 5 && (
          <div style={{ display: 'grid', gap: '1rem', maxWidth: 640 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              5. Preview, Validation &amp; Publish
            </h2>
            <div
              style={{
                display: 'grid',
                gap: '0.6rem',
                padding: '1rem',
                borderRadius: '0.75rem',
                border: '1px solid var(--admin-border)',
                background: 'var(--admin-surface-subtle)',
                fontSize: '0.86rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Compass size={15} color="var(--admin-primary)" />
                <strong>Venue:</strong> {config.venueName} ({config.venueId})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={15} color="var(--admin-primary)" />
                <strong>Organization:</strong> {config.organizationName} · {config.venueType}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MapPin size={15} color="var(--admin-secondary)" />
                <strong>Coordinates:</strong> {config.centerLat.toFixed(6)}, {config.centerLng.toFixed(6)} (Zoom {config.defaultZoom})
              </div>
              <div>
                <strong>Buildings/Zones:</strong> {config.buildings.length} configured
              </div>
            </div>

            <div>
              <button type="button" className="btn btn-primary" onClick={handlePublish}>
                <CheckCircle2 size={16} />
                Validate &amp; Publish Venue
              </button>
            </div>
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--admin-border)',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ChevronLeft size={15} />
            Previous
          </button>
          {step < STEPS.length && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
            >
              Next Step
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
