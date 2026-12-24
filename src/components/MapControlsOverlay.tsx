import { Map as MapIcon, Satellite, Plus, Minus, Maximize2, Minimize2 } from 'lucide-react';

interface MapControlsOverlayProps {
  tileMode: 'satellite' | 'street';
  onToggleTileMode: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  bottom?: number | string;
  right?: number | string;
  zIndex?: number;
}

const BUTTON_STYLE: React.CSSProperties = {
  width: '34px',
  height: '34px',
  borderRadius: '8px',
  background: '#FFFFFF',
  color: '#111827',
  border: '1px solid #D6D3CB',
  boxShadow: '0 2px 6px rgba(0,0,0,0.18)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  padding: 0,
};

export function MapControlsOverlay({
  tileMode,
  onToggleTileMode,
  onZoomIn,
  onZoomOut,
  isFullScreen = false,
  onToggleFullScreen,
  bottom = 12,
  right = 12,
  zIndex = 1000,
}: MapControlsOverlayProps) {
  return (
    <div
      className="exnav-map-controls-overlay"
      style={{
        position: 'absolute',
        bottom,
        right,
        zIndex,
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <button
        type="button"
        onClick={onToggleTileMode}
        title={tileMode === 'satellite' ? 'Switch to Street View' : 'Switch to Satellite View'}
        aria-label={tileMode === 'satellite' ? 'Switch to Street View' : 'Switch to Satellite View'}
        style={BUTTON_STYLE}
      >
        {tileMode === 'satellite' ? <MapIcon size={16} /> : <Satellite size={16} />}
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        title="Zoom In"
        aria-label="Zoom In"
        style={BUTTON_STYLE}
      >
        <Plus size={16} />
      </button>
      <button
        type="button"
        onClick={onZoomOut}
        title="Zoom Out"
        aria-label="Zoom Out"
        style={BUTTON_STYLE}
      >
        <Minus size={16} />
      </button>
      {onToggleFullScreen && (
        <button
          type="button"
          className="exnav-map-fullscreen-btn"
          onClick={onToggleFullScreen}
          title={isFullScreen ? 'Exit Full Screen' : 'Open Full Screen Map'}
          aria-label={isFullScreen ? 'Exit Full Screen' : 'Open Full Screen Map'}
          style={BUTTON_STYLE}
        >
          {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      )}
    </div>
  );
}
