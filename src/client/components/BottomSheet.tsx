import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

type BottomSheetProps = {
  /** Accessible name of the sheet. */
  title: string;
  /** Heading row, also the place to grab the sheet and swipe it down. */
  header: ReactNode;
  children: ReactNode;
  /** A row pinned under the scrolling body (the Send row). */
  footer?: ReactNode;
  /** A layer over the body only (the CV layer): the header and footer stay in view. */
  overlay?: ReactNode;
  /** Take the whole height of the screen (phones, while picking). */
  full?: boolean;
  /** Tallest the sheet may get, as a share of the screen. */
  maxShare?: number;
  onClose: () => void;
};

const CLOSE_DRAG = 70;

/**
 * A sheet that slides up over the lower part of the play screen.
 * The top of the board stays visible above it. Closes on a tap outside, a swipe down on
 * its header, the close button or Escape. Only one is ever open: PlayScreen
 * holds a single `sheet` value.
 */
export const BottomSheet = ({
  title,
  header,
  children,
  footer,
  overlay,
  full = false,
  maxShare = 0.62,
  onClose,
}: BottomSheetProps) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; y: number } | null>(null);
  const [dy, setDy] = useState(0);

  // Focus moves into the sheet, and back to whatever opened it on close.
  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button')) return;
    drag.current = { id: e.pointerId, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    setDy(Math.max(0, e.clientY - drag.current.y));
  };
  const up = (e: ReactPointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    const moved = e.clientY - drag.current.y;
    drag.current = null;
    if (moved > CLOSE_DRAG) onClose();
    else setDy(0);
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end">
      <div
        className="sheet-scrim min-h-0 flex-1"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet anim-sheet flex flex-col"
        data-full={full}
        style={{
          maxHeight: full ? '100%' : `${Math.round(maxShare * 100)}%`,
          height: full ? '100%' : undefined,
          translate: dy > 0 ? `0 ${dy}px` : undefined,
          transition: dy > 0 ? 'none' : undefined,
        }}
      >
        <div
          className="sheet-grab shrink-0 touch-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <span className="sheet-handle" aria-hidden="true" />
          <div className="flex items-start gap-1 pr-1 pl-3">
            <div className="min-w-0 flex-1 pt-[2px]">{header}</div>
            <button
              ref={closeRef}
              type="button"
              className="sheet-close"
              aria-label="Close"
              onClick={onClose}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {children}
          </div>
          {overlay}
        </div>
        {footer !== undefined && (
          <div className="sheet-foot shrink-0">{footer}</div>
        )}
      </section>
    </div>
  );
};
