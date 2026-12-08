import { useEffect, useRef, useState } from 'react';
import { visibleSkills } from '../../shared/engine';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { SKILLS, STATUS_RIBBON, hourLabel, skillInitial } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { RegularMark } from './ApplicantBadge';
import { WorkerPortrait } from './WorkerPortrait';

type HandRowProps = {
  lobby: ShiftWorker[];
  states: Map<string, ApplicantState>;
  draftWorkerIds: string[];
  /** A tap opens that applicant's full CV card. */
  onOpen: (workerId: string) => void;
};

/**
 * The phone's hand: one row of cards that scrolls sideways, no overlap and
 * no tilt. Each card shows the face, first name, type and the three stats.
 * A tap opens the applicant's CV layer, where they are picked or sent.
 * Picked cards carry a cobalt frame and a tick; people at an interview are
 * greyed with the hour they are back.
 */
export const HandRow = ({
  lobby,
  states,
  draftWorkerIds,
  onOpen,
}: HandRowProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  // "Swipe for more" while part of the row is out of view to the right.
  useEffect(() => {
    const row = ref.current;
    if (row === null) return;
    const check = () =>
      setMore(row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    check();
    row.addEventListener('scroll', check, { passive: true });
    const watch = new ResizeObserver(check);
    watch.observe(row);
    return () => {
      row.removeEventListener('scroll', check);
      watch.disconnect();
    };
  }, [lobby.length]);

  return (
    <div className="hand-wrap">
      <p className="hand-title label m-0">
        <span>Tap an applicant to read their CV</span>
        {more && <span className="hand-more">Swipe for more →</span>}
      </p>
      <div
        ref={ref}
        className="hand-row"
        role="group"
        aria-label="Lobby"
        data-more={more}
      >
        {lobby.map((w) => {
          const s = states.get(w.id);
          if (s === undefined) return null;
          const away = s.where !== 'lobby';
          const picked = draftWorkerIds.includes(w.id);
          const skills = visibleSkills(w);
          const ribbon = STATUS_RIBBON[w.status];
          const back = s.freeAt ?? CLOSING_HOUR + 1;
          const band = away
            ? back > CLOSING_HOUR
              ? 'after 5pm'
              : `back ${hourLabel(back)}`
            : ribbon;
          return (
            <button
              key={w.id}
              type="button"
              className="hcard"
              data-away={away}
              data-picked={picked}
              data-status={w.status}
              aria-label={`${w.name}${w.type !== undefined ? `, ${w.type}` : ''}${picked ? ', picked' : ''}${
                away ? ', at an interview' : ''
              }. Open their CV.`}
              onClick={() => onOpen(w.id)}
            >
              <span className="hcard-photo" aria-hidden="true">
                <WorkerPortrait
                  name={w.name}
                  age={w.age}
                  look={w.look}
                  size={60}
                />
                {band !== null && (
                  <span
                    className="hcard-band"
                    data-kind={away ? 'away' : w.status}
                  >
                    {band}
                  </span>
                )}
              </span>
              <span className="hcard-name" aria-hidden="true">
                {w.regular && <RegularMark />}
                {w.name}
              </span>
              {w.type !== undefined && (
                <span className="hcard-type" aria-hidden="true">
                  {w.type}
                </span>
              )}
              <span className="hcard-stats" aria-hidden="true">
                {SKILLS.map((k) => (
                  <span key={k}>
                    {skillInitial(k)}
                    <b>{skills[k]}</b>
                  </span>
                ))}
              </span>
              {picked && (
                <span className="hcard-tick" aria-hidden="true">
                  Picked
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
