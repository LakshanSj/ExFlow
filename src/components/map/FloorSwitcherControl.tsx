import { Layers } from 'lucide-react';
import type { VenueFloor } from '../../lib/supabase';

interface FloorSwitcherControlProps {
  floors: VenueFloor[];
  activeFloorId: string | null;
  onSelectFloor: (floor: VenueFloor) => void;
}

/**
 * Compact floor selector pill for multi-floor exhibitions, styled to match
 * ExFlow's white/black/orange-red map controls.
 */
export function FloorSwitcherControl({
  floors,
  activeFloorId,
  onSelectFloor,
}: FloorSwitcherControlProps) {
  if (floors.length === 0) return null;

  const sorted = [...floors].sort((a, b) => b.level_index - a.level_index);

  return (
    <div
      aria-label="Floor switcher"
      style={{
        position: 'absolute',
        left: 12,
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        background: '#ffffff',
        border: '1px solid rgba(17,17,17,0.16)',
        borderRadius: 12,
        padding: 5,
        boxShadow: '0 4px 16px rgba(0,0,0,0.16)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2px 0 4px',
          borderBottom: '1px solid #D8D6D1',
          color: '#666666',
        }}
        title="Select Floor"
      >
        <Layers size={14} />
      </div>
      {sorted.map((floor) => {
        const isActive = floor.id === activeFloorId;
        const shortLabel =
          floor.level_index === 0 ? 'G' : floor.level_index > 0 ? `L${floor.level_index}` : `B${Math.abs(floor.level_index)}`;
        return (
          <button
            key={floor.id}
            type="button"
            title={floor.label}
            onClick={() => onSelectFloor(floor)}
            style={{
              minWidth: 34,
              height: 32,
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '0 6px',
              background: isActive ? '#E83E18' : 'transparent',
              color: isActive ? '#ffffff' : '#111111',
              transition: 'background 0.15s, color 0.15s',
            }}
          >
            {shortLabel}
          </button>
        );
      })}
    </div>
  );
}
