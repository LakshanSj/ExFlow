import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowRight,
  Compass,
  Map as MapIcon,
  LocateFixed,
  Calendar,
  QrCode,
} from 'lucide-react';
import './SplashScreen.css';

interface SplashScreenProps {
  /**
   * Auto-dismiss delay in seconds (default: 4.5s).
   * Set to 0 to disable auto-dismiss.
   */
  durationSeconds?: number;
  /**
   * Callback fired when the splash screen has completely dissolved.
   */
  onDismiss?: () => void;
}

const FEATURE_HIGHLIGHTS = [
  { icon: MapIcon, label: '2D Map Navigation' },
  { icon: LocateFixed, label: 'Live Tracking' },
  { icon: Calendar, label: 'Event Highlights' },
  { icon: QrCode, label: 'Easy Access' },
] as const;

export const SplashScreen: React.FC<SplashScreenProps> = ({
  durationSeconds = 4.5,
  onDismiss,
}) => {
  const [isVisible, setIsVisible] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const p = window.location.pathname;
        if (
          p.startsWith('/exhibitions/') ||
          p.startsWith('/e/') ||
          p.startsWith('/map') ||
          p.startsWith('/preview')
        ) {
          return false;
        }
      }
      return sessionStorage.getItem('invex_splash_shown') !== 'true';
    } catch {
      return true;
    }
  });
  const [isExiting, setIsExiting] = useState(false);
  const hasDismissedRef = useRef(false);

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const effectiveDuration = isMobile ? Math.min(durationSeconds, 2.2) : durationSeconds;

  const handleDismiss = useCallback(() => {
    if (hasDismissedRef.current || isExiting) return;
    hasDismissedRef.current = true;
    setIsExiting(true);

    window.dispatchEvent(new CustomEvent('invex:splash-exit'));

    try {
      sessionStorage.setItem('invex_splash_shown', 'true');
    } catch {
      // ignore storage quota / sandbox restrictions
    }

    setTimeout(() => {
      setIsVisible(false);
      window.dispatchEvent(new CustomEvent('invex:splash-dismissed'));
      onDismiss?.();
    }, 500);
  }, [isExiting, onDismiss]);

  // Support replaying intro on demand
  useEffect(() => {
    const handleReplay = () => {
      hasDismissedRef.current = false;
      setIsExiting(false);
      setIsVisible(true);
    };
    window.addEventListener('invex:replay-splash', handleReplay);
    return () => window.removeEventListener('invex:replay-splash', handleReplay);
  }, []);

  // Keyboard navigation (Esc, Space, Enter)
  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDismiss, isVisible]);

  // Auto-dismiss timer
  useEffect(() => {
    if (!isVisible || effectiveDuration <= 0) return;

    const timer = setTimeout(() => {
      handleDismiss();
    }, effectiveDuration * 1000);

    return () => clearTimeout(timer);
  }, [effectiveDuration, handleDismiss, isVisible]);

  if (!isVisible) return null;

  return (
    <div
      className={`splash-overlay ${isExiting ? 'splash-exiting' : ''}`}
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-label="ExFlow Exhibition Navigator Welcome Screen"
    >
      {/* Subtle architectural square grid */}
      <div className="splash-paper-grid" aria-hidden="true" />

      {/* Top auto-advance progress bar */}
      {effectiveDuration > 0 && (
        <div className="splash-progress-track" aria-hidden="true">
          <div
            className="splash-progress-fill"
            style={{ animationDuration: `${effectiveDuration}s` }}
          />
        </div>
      )}

      {/* Foreground Editorial Container */}
      <div className="splash-shell">
        {/* Header: Brand left, ENTER button right */}
        <header className="splash-header" onClick={(e) => e.stopPropagation()}>
          <div className="splash-brand-mark">
            <span className="splash-brand-icon" aria-hidden="true">
              <Compass size={18} strokeWidth={2.2} />
            </span>
            <span className="splash-brand-name">
              ExFlow<span className="splash-brand-dot">.</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="splash-skip-btn"
            aria-label="Enter Exhibition Navigator"
          >
            <span>Enter</span>
            <ArrowRight size={15} strokeWidth={2.4} className="splash-skip-arrow" />
          </button>
        </header>

        {/* Main Centered Two-Column Hero Panel */}
        <main className="splash-center">
          <section className="splash-hero-card" aria-label="Exhibition Navigator Overview">
            {/* Left Column: Editorial Copy & Feature Highlights */}
            <div className="splash-hero-left">
              <div className="splash-meta-row">
                <span className="splash-live-badge">
                  <span className="splash-live-dot" aria-hidden="true" />
                  Live Wayfinding
                </span>
                <span className="splash-meta-label">Interactive Floor Guide</span>
              </div>

              <h1 className="splash-main-title">Exhibition Navigator</h1>

              <div className="splash-accent-rule" aria-hidden="true" />

              <p className="splash-tagline">
                Navigate booths, explore exhibitors &amp; discover real-time attractions effortlessly.
              </p>

              <ul className="splash-features-grid" aria-label="Key capabilities">
                {FEATURE_HIGHLIGHTS.map(({ icon: Icon, label }) => (
                  <li key={label} className="splash-feature-item">
                    <span className="splash-feature-icon" aria-hidden="true">
                      <Icon size={15} strokeWidth={2.1} />
                    </span>
                    <span className="splash-feature-label">{label}</span>
                  </li>
                ))}
              </ul>

              <p className="splash-hint-text">
                Press <kbd className="splash-kbd">Enter</kbd> or tap anywhere to continue
              </p>
            </div>

            {/* Right Column: Architectural 2D Exhibition Floor Map */}
            <div className="splash-hero-right" aria-hidden="true">
              <div className="splash-map-frame">
                <div className="splash-map-topbar">
                  <span className="splash-map-title">HALL 01 — FLOOR PLAN</span>
                  <span className="splash-map-scale">SCALE 1:250</span>
                </div>

                <svg
                  viewBox="0 0 360 300"
                  className="splash-floor-svg"
                  role="img"
                  aria-label="2D exhibition floor map showing booths and route to booth B2"
                >
                  {/* Background architectural grid */}
                  <defs>
                    <pattern
                      id="splashMapGrid"
                      width="20"
                      height="20"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 20 0 L 0 0 0 20"
                        fill="none"
                        stroke="#D8D6D1"
                        strokeWidth="0.6"
                      />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="360" height="300" fill="#F5F4F0" />
                  <rect x="0" y="0" width="360" height="300" fill="url(#splashMapGrid)" />

                  {/* Outer venue boundary */}
                  <rect
                    x="14"
                    y="14"
                    width="332"
                    height="272"
                    fill="none"
                    stroke="#111111"
                    strokeWidth="1.5"
                  />

                  {/* Main Stage / Keynote Zone (Top Left) */}
                  <rect
                    x="26"
                    y="26"
                    width="132"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <rect x="26" y="26" width="6" height="56" fill="#111111" />
                  <text x="42" y="51" className="svg-booth-code">
                    MAIN STAGE
                  </text>
                  <text x="42" y="67" className="svg-booth-sub">
                    KEYNOTE &amp; TALKS
                  </text>

                  {/* Booth Row A (Top Right) */}
                  <rect
                    x="196"
                    y="26"
                    width="64"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="228" y="52" textAnchor="middle" className="svg-booth-code">
                    A1
                  </text>
                  <text x="228" y="67" textAnchor="middle" className="svg-booth-sub">
                    DESIGN
                  </text>

                  <rect
                    x="270"
                    y="26"
                    width="64"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="302" y="52" textAnchor="middle" className="svg-booth-code">
                    A2
                  </text>
                  <text x="302" y="67" textAnchor="middle" className="svg-booth-sub">
                    ROBOTICS
                  </text>

                  {/* Booth Row B (Middle) */}
                  <rect
                    x="26"
                    y="112"
                    width="62"
                    height="64"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="57" y="141" textAnchor="middle" className="svg-booth-code">
                    B1
                  </text>
                  <text x="57" y="156" textAnchor="middle" className="svg-booth-sub">
                    HARDWARE
                  </text>

                  {/* Highlighted Destination Booth B2 */}
                  <rect
                    x="98"
                    y="112"
                    width="64"
                    height="64"
                    fill="#111111"
                    stroke="#111111"
                    strokeWidth="1.5"
                  />
                  <rect x="98" y="112" width="64" height="5" fill="#E83E18" />
                  <text x="130" y="142" textAnchor="middle" className="svg-booth-code-inv">
                    B2
                  </text>
                  <text x="130" y="157" textAnchor="middle" className="svg-booth-sub-inv">
                    TARGET
                  </text>

                  {/* Booth B3 & B4 (Middle Right) */}
                  <rect
                    x="196"
                    y="112"
                    width="64"
                    height="64"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="228" y="141" textAnchor="middle" className="svg-booth-code">
                    B3
                  </text>
                  <text x="228" y="156" textAnchor="middle" className="svg-booth-sub">
                    AI LABS
                  </text>

                  <rect
                    x="270"
                    y="112"
                    width="64"
                    height="64"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="302" y="141" textAnchor="middle" className="svg-booth-code">
                    B4
                  </text>
                  <text x="302" y="156" textAnchor="middle" className="svg-booth-sub">
                    CLOUD
                  </text>

                  {/* Booth Row C (Bottom) */}
                  <rect
                    x="26"
                    y="206"
                    width="62"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="57" y="232" textAnchor="middle" className="svg-booth-code">
                    C1
                  </text>
                  <text x="57" y="247" textAnchor="middle" className="svg-booth-sub">
                    LOUNGE
                  </text>

                  <rect
                    x="98"
                    y="206"
                    width="64"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="130" y="232" textAnchor="middle" className="svg-booth-code">
                    C2
                  </text>
                  <text x="130" y="247" textAnchor="middle" className="svg-booth-sub">
                    STUDIO
                  </text>

                  <rect
                    x="270"
                    y="206"
                    width="64"
                    height="56"
                    fill="#FFFFFF"
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <text x="302" y="232" textAnchor="middle" className="svg-booth-code">
                    INFO
                  </text>
                  <text x="302" y="247" textAnchor="middle" className="svg-booth-sub">
                    DESK
                  </text>

                  {/* Aisle Labels */}
                  <text x="179" y="99" textAnchor="middle" className="svg-aisle-label">
                    CENTRAL CONCOURSE
                  </text>
                  <text x="218" y="278" textAnchor="middle" className="svg-aisle-label">
                    SOUTH ENTRANCE
                  </text>

                  {/* Entrance Gate Gap */}
                  <line
                    x1="196"
                    y1="286"
                    x2="240"
                    y2="286"
                    stroke="#F5F4F0"
                    strokeWidth="3"
                  />

                  {/* Navigation Route from Visitor Pin to Booth B2 */}
                  <path
                    d="M 218 248 L 218 191 L 130 191 L 130 176"
                    fill="none"
                    stroke="#E83E18"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="6 5"
                    className="svg-route-path"
                  />

                  {/* Destination Marker Dot on Booth B2 */}
                  <circle cx="130" cy="176" r="4" fill="#E83E18" />

                  {/* Visitor Current Location Pin */}
                  <g transform="translate(218, 248)">
                    <circle r="15" fill="#E83E18" opacity="0.16" className="svg-pin-pulse" />
                    <circle
                      r="7.5"
                      fill="#E83E18"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                  </g>

                  {/* "YOU" Tag */}
                  <rect x="198" y="216" width="40" height="16" rx="2" fill="#111111" />
                  <text x="218" y="227" textAnchor="middle" className="svg-you-tag">
                    YOU
                  </text>
                </svg>

                <div className="splash-map-footer">
                  <span className="splash-map-legend">
                    <span className="splash-legend-dot" />
                    Route to Booth B2 (35m)
                  </span>
                  <span className="splash-map-eta">~1 min walk</span>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default SplashScreen;
