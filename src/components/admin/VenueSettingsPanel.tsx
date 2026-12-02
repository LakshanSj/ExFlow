import { useState } from 'react';
import {
  DoorOpen,
  Globe,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
  Plus,
  Trash2,
  Save,
} from 'lucide-react';

export interface SlotRow {
  id: string;
  label: string;
  start_time: string;
  end_time: string;
  count: string;
  interval: string;
}

interface VenueSettingsPanelProps {
  entranceLat: string;
  setEntranceLat: (v: string) => void;
  entranceLng: string;
  setEntranceLng: (v: string) => void;
  entranceThreshold: string;
  setEntranceThreshold: (v: string) => void;
  exitGateNodeId: string;
  onSelectExitNode: (id: string) => void;
  exitLat: string;
  setExitLat: (v: string) => void;
  exitLng: string;
  setExitLng: (v: string) => void;
  exitGateLabel: string;
  setExitGateLabel: (v: string) => void;
  availableNodes: Array<{ id: string; label: string; floor?: string; type?: string; latitude: number; longitude: number }>;
  premisesLat: string;
  setPremisesLat: (v: string) => void;
  premisesLng: string;
  setPremisesLng: (v: string) => void;
  premisesRadius: string;
  setPremisesRadius: (v: string) => void;
  schoolBoundaryEnabled: boolean;
  onQuickToggleBoundary: (enabled: boolean) => void;
  allowBoundaryBypass: boolean;
  setAllowBoundaryBypass: (v: boolean) => void;
  googleMapsUrl: string;
  setGoogleMapsUrl: (v: string) => void;
  settingsSaving: boolean;
  onSaveSettings: (e: React.FormEvent) => void;
  liveSlots: SlotRow[];
  onUpdateSlot: (id: string, field: string, value: string) => void;
  onAddSlot: () => void;
  onRemoveSlot: (id: string) => void;
  liveOutsideCount: string;
  setLiveOutsideCount: (v: string) => void;
  liveCounterSaving: boolean;
  onSaveLiveCounter: (e: React.FormEvent) => void;
  dayUserCountInput: string;
  setDayUserCountInput: (v: string) => void;
  allTimeUserCountInput: string;
  setAllTimeUserCountInput: (v: string) => void;
  visitorStatsLoading: boolean;
  visitorStatsSaving: boolean;
  onSaveVisitorStats: (e: React.FormEvent) => void;
}

type SettingsTab = 'gates' | 'boundary' | 'counter' | 'totals';

export function VenueSettingsPanel(props: VenueSettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('gates');

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'gates', label: 'Gates & Routing', icon: <DoorOpen size={15} /> },
    { id: 'boundary', label: 'Premises & Map', icon: <Globe size={15} /> },
    { id: 'counter', label: 'Live Counter Slots', icon: <Radio size={15} /> },
    { id: 'totals', label: 'Visitor Totals', icon: <Users size={15} /> },
  ];

  return (
    <section id="venue-settings" className="admin-card" style={{ overflow: 'hidden' }}>
      <div
        style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--admin-border)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--admin-text)' }}>
            Venue & Operational Settings
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--admin-text-muted)', marginTop: '0.15rem' }}>
            Configure gates, geofencing perimeter, simulated visitor counter, and total counters.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={active ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ padding: '1.25rem' }}>
        {activeTab === 'gates' && (
          <form onSubmit={props.onSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
              <div style={{ padding: '1rem', borderRadius: '0.65rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--admin-text)' }}>
                  Main Entrance Gate
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="form-label">Latitude</label>
                    <input className="form-input" value={props.entranceLat} onChange={(e) => props.setEntranceLat(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Longitude</label>
                    <input className="form-input" value={props.entranceLng} onChange={(e) => props.setEntranceLng(e.target.value)} />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Approach Snapping Threshold (m)</label>
                    <input className="form-input" type="number" value={props.entranceThreshold} onChange={(e) => props.setEntranceThreshold(e.target.value)} />
                  </div>
                </div>
              </div>

              <div style={{ padding: '1rem', borderRadius: '0.65rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--admin-text)' }}>
                  Designated Tour Exit Gate
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Link to Navigation Node</label>
                    <select className="form-input" value={props.exitGateNodeId} onChange={(e) => props.onSelectExitNode(e.target.value)}>
                      <option value="">Custom Coordinates</option>
                      {props.availableNodes.map((n) => (
                        <option key={n.id} value={n.id}>{n.label} ({n.type || 'node'})</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Exit Latitude</label>
                    <input className="form-input" value={props.exitLat} onChange={(e) => props.setExitLat(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Exit Longitude</label>
                    <input className="form-input" value={props.exitLng} onChange={(e) => props.setExitLng(e.target.value)} />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Exit Gate Label</label>
                    <input className="form-input" value={props.exitGateLabel} onChange={(e) => props.setExitGateLabel(e.target.value)} />
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={props.settingsSaving}>
                <Save size={15} />
                {props.settingsSaving ? 'Saving...' : 'Save Gate Settings'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'boundary' && (
          <form onSubmit={props.onSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.9rem 1rem',
                borderRadius: '0.65rem',
                border: '1px solid var(--admin-border)',
                background: props.schoolBoundaryEnabled ? 'rgba(16, 185, 129, 0.06)' : 'rgba(245, 158, 11, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {props.schoolBoundaryEnabled ? (
                  <ShieldCheck size={20} color="#047857" />
                ) : (
                  <ShieldAlert size={20} color="#B45309" />
                )}
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--admin-text)' }}>
                    Venue Premises Boundary Enforcement
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
                    {props.schoolBoundaryEnabled
                      ? 'Boundary ring is visible and premises check is active.'
                      : 'Boundary is hidden from visitor maps.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={props.schoolBoundaryEnabled ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'}
                disabled={props.settingsSaving}
                onClick={() => props.onQuickToggleBoundary(!props.schoolBoundaryEnabled)}
              >
                {props.schoolBoundaryEnabled ? 'Disable Boundary' : 'Enable Boundary'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">Center Latitude</label>
                <input className="form-input" value={props.premisesLat} onChange={(e) => props.setPremisesLat(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Center Longitude</label>
                <input className="form-input" value={props.premisesLng} onChange={(e) => props.setPremisesLng(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Radius (meters)</label>
                <input className="form-input" type="number" value={props.premisesRadius} onChange={(e) => props.setPremisesRadius(e.target.value)} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">External Google Maps Approach URL</label>
                <input
                  className="form-input"
                  placeholder="https://maps.google.com/..."
                  value={props.googleMapsUrl}
                  onChange={(e) => props.setGoogleMapsUrl(e.target.value)}
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', color: 'var(--admin-text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={props.allowBoundaryBypass}
                onChange={(e) => props.setAllowBoundaryBypass(e.target.checked)}
              />
              Allow remote visitors to bypass premises check for previewing the map
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={props.settingsSaving}>
                <Save size={15} />
                {props.settingsSaving ? 'Saving...' : 'Save Boundary Settings'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'counter' && (
          <form onSubmit={props.onSaveLiveCounter} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--admin-text-secondary)' }}>
                Configure scheduled visitor counter ranges displayed on the visitor portal.
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={props.onAddSlot}>
                <Plus size={14} /> Add Time Slot
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {props.liveSlots.map((slot) => (
                <div
                  key={slot.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr auto',
                    gap: '0.5rem',
                    alignItems: 'end',
                    padding: '0.75rem',
                    borderRadius: '0.5rem',
                    background: 'var(--admin-surface-subtle)',
                    border: '1px solid var(--admin-border)',
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">Label</label>
                    <input className="form-input" value={slot.label} onChange={(e) => props.onUpdateSlot(slot.id, 'label', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Start</label>
                    <input className="form-input" type="time" value={slot.start_time} onChange={(e) => props.onUpdateSlot(slot.id, 'start_time', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End</label>
                    <input className="form-input" type="time" value={slot.end_time} onChange={(e) => props.onUpdateSlot(slot.id, 'end_time', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Base Count</label>
                    <input className="form-input" type="number" value={slot.count} onChange={(e) => props.onUpdateSlot(slot.id, 'count', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Interval (s)</label>
                    <input className="form-input" type="number" value={slot.interval} onChange={(e) => props.onUpdateSlot(slot.id, 'interval', e.target.value)} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-icon"
                    onClick={() => props.onRemoveSlot(slot.id)}
                    title="Remove slot"
                    style={{ color: 'var(--admin-danger)' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '1rem' }}>
              <div className="form-group" style={{ maxWidth: 220 }}>
                <label className="form-label">Outside Hours Count</label>
                <input className="form-input" type="number" value={props.liveOutsideCount} onChange={(e) => props.setLiveOutsideCount(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={props.liveCounterSaving}>
                <Save size={15} />
                {props.liveCounterSaving ? 'Saving...' : 'Save Counter Slots'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'totals' && (
          <form onSubmit={props.onSaveVisitorStats} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Today&apos;s Visitor Count</label>
                <input
                  className="form-input"
                  type="number"
                  min={0}
                  disabled={props.visitorStatsLoading}
                  value={props.dayUserCountInput}
                  onChange={(e) => props.setDayUserCountInput(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">All-Time Total Visitors</label>
                <input
                  className="form-input"
                  type="number"
                  min={0}
                  disabled={props.visitorStatsLoading}
                  value={props.allTimeUserCountInput}
                  onChange={(e) => props.setAllTimeUserCountInput(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={props.visitorStatsSaving || props.visitorStatsLoading}>
                <Save size={15} />
                {props.visitorStatsSaving ? 'Saving...' : 'Save Visitor Totals'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
