import { useRef, useState, type ReactNode } from 'react';

export type BottomSheetSnap = 'peek' | 'half' | 'full';

export interface BottomSheetProps {
  snap: BottomSheetSnap;
  onSnapChange: (snap: BottomSheetSnap) => void;
  ariaLabel?: string;
  header?: ReactNode;
  children: ReactNode;
}

const SNAP_HEIGHT_MAP: Record<BottomSheetSnap, string> = {
  peek: '124px',
  half: '46vh',
  full: '82vh',
};

const SNAP_ORDER: BottomSheetSnap[] = ['peek', 'half', 'full'];

/**
 * Mobile-first draggable BottomSheet (3 snap points: peek / half / full).
 * On desktop (>= 1024px) renders as a crisp 360px floating left workspace panel.
 * Outer wrapper uses pointer-events-none so map gestures above the sheet remain unobstructed.
 */
export function BottomSheet({
  snap,
  onSnapChange,
  ariaLabel = 'Map details panel',
  header,
  children,
}: BottomSheetProps) {
  const dragStartYRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const cycleSnap = () => {
    const idx = SNAP_ORDER.indexOf(snap);
    onSnapChange(SNAP_ORDER[(idx + 1) % SNAP_ORDER.length]);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragStartYRef.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragStartYRef.current === null) return;
    const deltaY = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    setDragging(false);

    if (Math.abs(deltaY) < 16) {
      cycleSnap();
      return;
    }
    const idx = SNAP_ORDER.indexOf(snap);
    if (deltaY < -30 && idx < SNAP_ORDER.length - 1) {
      onSnapChange(SNAP_ORDER[idx + 1]);
    } else if (deltaY > 30 && idx > 0) {
      onSnapChange(SNAP_ORDER[idx - 1]);
    }
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[1050] flex justify-center lg:inset-y-0 lg:left-4 lg:right-auto lg:items-start lg:pt-[76px] lg:pb-6"
      style={{
        bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <section
        role="region"
        aria-label={ariaLabel}
        style={{
          ['--sheet-h' as string]: SNAP_HEIGHT_MAP[snap],
        }}
        className={[
          'pointer-events-auto flex w-full flex-col overflow-hidden bg-white border-t border-[#111111]/15 shadow-[0_-8px_28px_rgba(17,17,17,0.14)] rounded-t-[16px]',
          'h-[var(--sheet-h)] max-h-[82vh]',
          'lg:h-auto lg:max-h-[calc(100vh-100px)] lg:w-[360px] lg:rounded-[12px] lg:border lg:border-[#D6D3CB] lg:shadow-[0_10px_28px_rgba(17,17,17,0.12)]',
          dragging ? '' : 'transition-[height] duration-200 ease-out',
        ].join(' ')}
      >
        {/* Mobile Drag Handle */}
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && snap !== 'full') {
              onSnapChange(SNAP_ORDER[SNAP_ORDER.indexOf(snap) + 1]);
            } else if (e.key === 'ArrowDown' && snap !== 'peek') {
              onSnapChange(SNAP_ORDER[SNAP_ORDER.indexOf(snap) - 1]);
            }
          }}
          aria-label={`Resize panel (currently ${snap}). Drag or press Up/Down arrows.`}
          className="lg:hidden flex w-full shrink-0 touch-none flex-col items-center justify-center py-2.5 cursor-grab active:cursor-grabbing bg-transparent border-0"
        >
          <span className="h-1 w-10 rounded-full bg-[#D6D3CB]" aria-hidden="true" />
        </button>

        {header && (
          <div className="shrink-0 border-b border-[#E2DFD7] px-4 pb-3 lg:pt-3.5">
            {header}
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {children}
        </div>
      </section>
    </div>
  );
}
