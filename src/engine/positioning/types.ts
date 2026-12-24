/**
 * Extensible Indoor & Outdoor Positioning Interface.
 * Supports browser GPS, QR checkpoints, and manual selection today,
 * and allows BLE, Wi-Fi RTT, UWB, and Pedestrian Dead Reckoning (PDR)
 * providers to be plugged in cleanly.
 */

export type PositioningSource =
  | 'gps'
  | 'qr_checkpoint'
  | 'manual'
  | 'ble'
  | 'wifi_rtt'
  | 'uwb'
  | 'pdr';

export type PositionConfidence = 'high' | 'medium' | 'low';

export interface PositionEstimate {
  lat: number;
  lng: number;
  xMeters?: number;
  yMeters?: number;
  floorId?: string | null;
  floorLabel?: string | null;
  accuracyMeters: number | null;
  headingDeg?: number | null;
  source: PositioningSource;
  confidence: PositionConfidence;
  timestamp: number;
}

export interface PositioningProvider {
  readonly source: PositioningSource;
  isAvailable(): Promise<boolean>;
  start(onUpdate: (estimate: PositionEstimate) => void): void;
  stop(): void;
}

export interface PositionUncertaintyInfo {
  confidence: PositionConfidence;
  showWarning: boolean;
  message: string;
}

/**
 * Classifies positioning uncertainty so the UI never pretends browser GPS
 * provides reliable indoor precision.
 */
export function classifyPositionUncertainty(
  accuracyMeters: number | null,
  source: PositioningSource
): PositionUncertaintyInfo {
  if (source === 'qr_checkpoint') {
    return {
      confidence: 'high',
      showWarning: false,
      message: 'Locked to verified QR checkpoint.',
    };
  }
  if (source === 'manual') {
    return {
      confidence: 'medium',
      showWarning: false,
      message: 'Using manually selected checkpoint.',
    };
  }
  if (accuracyMeters == null || accuracyMeters > 20) {
    const label = accuracyMeters != null ? `±${Math.round(accuracyMeters)}m` : 'unknown';
    return {
      confidence: 'low',
      showWarning: true,
      message: `Weak indoor GPS (${label}). Scan a QR checkpoint or pick your nearest entrance for accurate turn-by-turn guidance.`,
    };
  }
  if (accuracyMeters > 8) {
    return {
      confidence: 'medium',
      showWarning: false,
      message: `GPS accuracy ±${Math.round(accuracyMeters)}m.`,
    };
  }
  return {
    confidence: 'high',
    showWarning: false,
    message: `High-accuracy signal (±${Math.round(accuracyMeters)}m).`,
  };
}
