import { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

/**
 * Compact, collapsible Map Legend styled in ExFlow's white/black/orange-red palette.
 */
export function MapLegendControl() {
  const [open, setOpen] = useState(false);

  return (
    <div
      style={{
        position: 'absolute',
        left: 12,
        bottom: 92,
        zIndex: 1000,
      }}
    >
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Map Legend"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: '#ffffff',
            color: '#111111',
            border: '1px solid rgba(17,17,17,0.16)',
            borderRadius: 10,
            padding: '0.4rem 0.65rem',
            fontSize: '0.72rem',
            fontWeight: 700,
            boxShadow: '0 2px 10px rgba(0,0,0,0.16)',
            cursor: 'pointer',
          }}
        >
          <HelpCircle size={14} color="#E83E18" />
          <span>Legend</span>
        </button>
      ) : (
        <div
          style={{
            width: 190,
            background: '#ffffff',
            border: '1px solid rgba(17,17,17,0.18)',
            borderRadius: 12,
            padding: '0.65rem 0.75rem',
            boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
            fontSize: '0.72rem',
            color: '#111111',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, fontWeight: 700 }}>
            <span>Map Legend</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#666666', padding: 0 }}
              aria-label="Close legend"
            >
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {[
              { color: '#E83E18', label: 'Selected / Booth' },
              { color: '#111111', label: 'Walls & Rooms' },
              { color: '#D97706', label: 'Corridor / Stairs' },
              { color: '#0284C7', label: 'Elevator / Escalator' },
              { color: '#0D9488', label: 'Entrance / Accessible' },
              { color: '#2563EB', label: 'Facility / Active Route' },
            ].map((item) => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: item.color,
                    flexShrink: 0,
                  }}
                />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
