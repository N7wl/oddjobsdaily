import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ROLL_MS, type Point, restX, rollPath } from '../lib/roll';

type RollStripProps = { fit: number; roll: number };

/**
 * The roll after the fact, for the result screen: the fit % in figures, a
 * thin strip with the same green share and the ball where it came to rest,
 * and whether that was a hit.
 */
export const RollStrip = ({ fit, roll }: RollStripProps) => {
  const hit = roll < fit;
  return (
    <p className="roll-strip-row m-0" data-hit={hit}>
      <span className="roll-strip-fit">
        {fit}% <span className="label">fit</span>
      </span>
      <span className="roll-strip" aria-hidden="true">
        <span className="roll-strip-green" style={{ width: `${fit}%` }} />
        <span
          className="roll-strip-ball"
          style={{ left: `${restX(roll) * 100}%` }}
        />
      </span>
      <span className="label roll-strip-word">
        Rolled {roll}: {hit ? 'hit' : 'missed'}
      </span>
    </p>
  );
};

type RollArenaProps = {
  /** The hiring chance in percent: the green share of the field. */
  fit: number;
  /** The number the engine rolled, 0-99. Hired when roll < fit. */
  roll: number;
  /** Post and applicants: varies the ball's path, never the result. */
  rollKey: string;
  /** True once the ball is at rest (at once with reduced motion). */
  settled: boolean;
  /** Called when the ball comes to rest by itself. */
  onSettled: () => void;
};

/**
 * The roll, made visible. The field's left `fit` % is green, so green is
 * exactly `fit` % of its area. A ball bounces around, slows and comes to rest
 * on the spot the engine's roll picked: in green means hired. The frame
 * around the field is as thick as the ball's radius, so the ball's centre can
 * reach every part of the field.
 */
export const RollArena = ({
  fit,
  roll,
  rollKey,
  settled,
  onSettled,
}: RollArenaProps) => {
  const ball = useRef<HTMLSpanElement>(null);
  const done = useRef(onSettled);
  const path = useMemo(
    () => rollPath(fit, roll, rollKey),
    [fit, roll, rollKey]
  );
  const hired = roll < fit;

  useLayoutEffect(() => {
    done.current = onSettled;
  }, [onSettled]);

  const place = (p: Point) => {
    if (!ball.current) return;
    ball.current.style.left = `${p.x * 100}%`;
    ball.current.style.top = `${p.y * 100}%`;
  };

  useLayoutEffect(() => {
    place(settled ? path.rest : path.at(0));
  }, [settled, path]);

  useEffect(() => {
    if (settled) return;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / ROLL_MS);
      place(path.at(progress));
      if (progress < 1) id = requestAnimationFrame(step);
      else done.current();
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [settled, path]);

  const result = settled ? (hired ? 'hired' : 'rejected') : 'rolling';
  return (
    <div
      className="roll-arena"
      data-result={result}
      data-near={settled && path.near ? 'true' : undefined}
      role="img"
      aria-label={
        settled
          ? `The roll: ${roll}. ${hired ? 'In' : 'Outside'} the green ${fit}%.`
          : `Rolling against a ${fit}% chance.`
      }
    >
      <div className="roll-field">
        <span className="roll-green" style={{ width: `${fit}%` }} />
        {fit >= 26 && (
          <span
            className="roll-zone label"
            style={{ left: 0, width: `${fit}%` }}
            aria-hidden="true"
          >
            Hired
          </span>
        )}
        {fit <= 68 && (
          <span
            className="roll-zone label"
            data-zone="out"
            style={{ left: `${fit}%`, right: 0 }}
            aria-hidden="true"
          >
            Rejected
          </span>
        )}
        <span ref={ball} className="roll-ball" aria-hidden="true" />
      </div>
    </div>
  );
};
