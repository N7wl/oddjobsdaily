import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { STATUS_NOTE, STATUS_RIBBON, backLabel } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { CvCard } from './ApplicantCard';

type CvLayerProps = {
  /** Everyone in the lobby's seats, in hand order. */
  lobby: ShiftWorker[];
  states: Map<string, ApplicantState>;
  workerId: string;
  draftWorkerIds: string[];
  /** One opening: the primary button sends this person at once. */
  sendsAtOnce: boolean;
  onPick: (workerId: string) => void;
  onSendOne: (workerId: string) => void;
  onShow: (workerId: string) => void;
  onClose: () => void;
};

const SWIPE = 50;

/**
 * One applicant's full CV card, as its own layer over the desk (phones):
 * the large card with room around it, the status, a primary button (Send
 * on a one-opening post, Pick and Unpick otherwise), a way back, and
 * arrows or a sideways swipe to the previous and next applicant.
 */
export const CvLayer = ({
  lobby,
  states,
  workerId,
  draftWorkerIds,
  sendsAtOnce,
  onPick,
  onSendOne,
  onShow,
  onClose,
}: CvLayerProps) => {
  const at = Math.max(
    0,
    lobby.findIndex((w) => w.id === workerId)
  );
  const worker = lobby[at];
  const state = worker !== undefined ? states.get(worker.id) : undefined;
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const step = useCallback(
    (by: number) => {
      const next = lobby[(at + by + lobby.length) % lobby.length];
      if (next !== undefined) onShow(next.id);
    },
    [at, lobby, onShow]
  );

  useEffect(() => {
    backRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (worker === undefined || state === undefined) return null;

  const down = (e: ReactPointerEvent) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const up = (e: ReactPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (s === null || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - s.y))
      step(dx < 0 ? 1 : -1);
  };

  const away = state.where !== 'lobby';
  const picked = draftWorkerIds.includes(worker.id);
  const note = STATUS_NOTE[worker.status];
  const ribbon = STATUS_RIBBON[worker.status];
  const primary = away
    ? `At interview, ${backLabel(state.freeAt ?? CLOSING_HOUR + 1, CLOSING_HOUR)}`
    : sendsAtOnce
      ? `Send ${worker.name}`
      : picked
        ? `Unpick ${worker.name}`
        : `Pick ${worker.name}`;

  return (
    <div
      className="cv-layer anim-fade"
      role="dialog"
      aria-modal="false"
      aria-label={`${worker.name}'s CV`}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => {
        swipe.current = null;
      }}
    >
      <div className="cv-layer-top">
        <button
          ref={backRef}
          type="button"
          className="cv-layer-back"
          onClick={onClose}
        >
          <span aria-hidden="true">←</span> Back to the lobby
        </button>
        <span className="label text-steel" aria-live="polite">
          {at + 1} of {lobby.length}
        </span>
      </div>
      <div className="cv-layer-scroll">
        <div className="cv-layer-row">
          <button
            type="button"
            className="cv-arrow"
            aria-label="Previous applicant"
            onClick={() => step(-1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <div className="cv-layer-card" key={worker.id}>
            <CvCard worker={worker} state={state} size="large" traitSlot />
          </div>
          <button
            type="button"
            className="cv-arrow"
            aria-label="Next applicant"
            onClick={() => step(1)}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
        {note !== null && (
          <p className="cv-layer-note memo m-0">
            <strong className="uppercase">{ribbon}</strong>. {note}
          </p>
        )}
      </div>
      <div className="cv-layer-actions">
        <button
          type="button"
          className={
            picked && !sendsAtOnce
              ? 'btn-quiet cv-primary'
              : 'btn-primary cv-primary'
          }
          disabled={away}
          onClick={() =>
            sendsAtOnce ? onSendOne(worker.id) : onPick(worker.id)
          }
        >
          {primary}
        </button>
      </div>
    </div>
  );
};
