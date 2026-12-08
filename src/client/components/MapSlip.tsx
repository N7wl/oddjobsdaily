import { teamLabel } from '../../shared/engine';
import type { ShiftWorker } from '../../shared/types';
import { BIG_TECH_TAG, isBigTech } from '../lib/bigTech';
import { SLIP_H, SLIP_W, type MapItem } from '../lib/cityLayout';
import {
  backLabel,
  leftLabel,
  money,
  payLabel,
  slotsLabel,
} from '../lib/format';
import { CLOSING_HOUR, backAt, hoursLeft } from '../lib/shiftState';
import { WorkerPortrait } from './WorkerPortrait';

/** A small clock face: full with 2 hours to go, half in the last hour. */
const TimeRing = ({ left }: { left: number }) => {
  const r = 4;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / 2));
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="6"
        cy="6"
        r={r}
        fill="none"
        stroke="var(--color-hairline)"
        strokeWidth="2.4"
      />
      <circle
        cx="6"
        cy="6"
        r={r}
        fill="none"
        stroke="var(--color-cobalt)"
        strokeWidth="2.4"
        strokeDasharray={`${c * frac} ${c}`}
        transform="rotate(-90 6 6)"
      />
    </svg>
  );
};

/** Height of the tall tower: both spots of a district and the gap between them. */
const TOWER_H = 2 * SLIP_H + 2;

/**
 * The Big Tech tower: a stepped crown with a mast, gold glass and rows of
 * windows, drawn behind the slip's text. `h` is 44 (one spot) or 90 (two).
 */
const TowerArt = ({ h }: { h: number }) => {
  const top = h > SLIP_H ? 13 : 7;
  const step = top / 2;
  const rows = Math.floor((h - top - 6) / 7);
  return (
    <svg className="map-tower-art" width={SLIP_W} height={h} viewBox={`0 0 ${SLIP_W} ${h}`} aria-hidden="true">
      <path
        className="map-tower-body"
        d={`M2 ${h - 1} V${top} H9 V${step} H17 V1 H39 V${step} H47 V${top} H54 V${h - 1} Z`}
      />
      <path className="map-tower-mast" d={`M28 1 V${-top}`} />
      {Array.from({ length: rows }, (_, r) => (
        <path key={r} className="map-tower-windows" d={`M6 ${top + 5 + r * 7} H50`} />
      ))}
    </svg>
  );
};

type MapSlipProps = {
  item: MapItem;
  /** Centre of the slip in px. */
  x: number;
  y: number;
  scale: number;
  hour: number;
  /** The people sent to this post, in the order they were picked. */
  sent: ShiftWorker[];
  selected: boolean;
  /** Pinned beside another district's building because its own was full. */
  borrowed: boolean;
  onTap: () => void;
};

/**
 * A post pinned on the map, beside the building of its first tag. It shows
 * the fee and how long the post stays open; once people are sent, their
 * faces. Everything else (and nothing about how it will go) is in the
 * post's sheet, which a tap opens.
 */
export const MapSlip = ({
  item,
  x,
  y,
  scale,
  hour,
  sent,
  selected,
  borrowed,
  onTap,
}: MapSlipProps) => {
  const { job, state, assignment, home } = item;
  const big = isBigTech(job);
  const height = big && item.tall ? TOWER_H : SLIP_H;
  const names = teamLabel(sent.map((w) => w.name));
  const left = hoursLeft(job, hour);
  const lastCall = state === 'open' && left <= 1;
  const due =
    assignment === null ? '' : backLabel(backAt(job, assignment), CLOSING_HOUR);
  const label =
    state === 'open'
      ? `${big ? `${BIG_TECH_TAG} post, the golden tower. ` : ''}${job.title}, for ${job.client}, at ${home.spoken}. ${payLabel(job)}, ${slotsLabel(job)}, ${leftLabel(left)}. Open the post.`
      : `${big ? `${BIG_TECH_TAG} post. ` : ''}${job.title}, at ${home.spoken}. ${names} at interview, ${due}.${state === 'sent' ? ' Open to call them back.' : ' Open the post.'}`;
  const faces = sent.length > 3 ? sent.slice(0, 2) : sent;

  return (
    <div
      className="map-pin"
      data-tier={big ? 'big' : 'normal'}
      style={{
        left: x - SLIP_W / 2,
        // A tall tower is centred between its two spots (x, y is the upper one).
        top: height === SLIP_H ? y - SLIP_H / 2 : y + (SLIP_H / 2 + 1) * scale - height / 2,
        height,
        scale: scale === 1 ? undefined : `${scale}`,
      }}
    >
      <button
        type="button"
        className="map-slip anim-drop"
        data-state={state}
        data-team={job.team}
        data-tier={big ? 'big' : 'normal'}
        data-tall={height !== SLIP_H}
        data-last={lastCall}
        data-selected={selected}
        data-side={home.side === -1 ? 'left' : 'right'}
        data-borrowed={borrowed}
        data-job-id={job.id}
        aria-label={label}
        onClick={onTap}
      >
        {big && <TowerArt h={height} />}
        {big && (
          <span className="map-tower-tag" aria-hidden="true">
            {BIG_TECH_TAG}
          </span>
        )}
        {big && height !== SLIP_H && (
          <span className="map-tower-name" aria-hidden="true">
            {job.client}
          </span>
        )}
        <span
          className="map-slip-pay"
          data-long={job.pay >= 100 && (job.team || job.slots > 1)}
          aria-hidden="true"
        >
          {money(job.pay)}
          {job.team ? (
            <small>team</small>
          ) : job.slots > 1 ? (
            <small>each</small>
          ) : null}
        </span>
        {state === 'open' &&
          (lastCall ? (
            <span className="map-slip-last" aria-hidden="true">
              Last call
            </span>
          ) : (
            <span className="map-slip-left" aria-hidden="true">
              <TimeRing left={left} />
              {left} hr
            </span>
          ))}
        {state !== 'open' && (
          <span className="map-slip-faces" aria-hidden="true">
            {faces.map((w) => (
              <span key={w.id} className="mini-portrait">
                <WorkerPortrait name={w.name} age={w.age} size={17} />
              </span>
            ))}
            {sent.length > 3 && (
              <span className="map-slip-more">+{sent.length - 2}</span>
            )}
          </span>
        )}
      </button>
    </div>
  );
};
