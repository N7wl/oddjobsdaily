import { useLayoutEffect, useRef, useState } from 'react';
import { GAME_NAME } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { Rating, ShiftWorker } from '../../shared/types';
import {
  DISTRICTS,
  type MapItem,
  SLIP_H,
  SLIP_W,
  SLOTS,
  cityGeometry,
  lotPoint,
  routePoints,
  slipBox,
} from '../lib/cityLayout';
import { ROLE_LABELS } from '../../shared/config';
import { RATING_LABEL, hourLabel, money } from '../lib/format';
import type { BoardItem } from '../lib/shiftState';
import { CityBuildings, CityClouds, CityDefs, CityGround } from './CityArt';
import { MapSlip } from './MapSlip';

type CityMapProps = {
  items: MapItem[];
  hour: number;
  /** Every applicant of the day, to show who was sent. */
  applicants: ShiftWorker[];
  /** The post whose sheet is open. */
  selectedJobId: string | null;
  onTapPost: (item: BoardItem) => void;
};

type Size = { w: number; h: number };

const sentTo = (applicants: ShiftWorker[], item: BoardItem): ShiftWorker[] =>
  (item.assignment?.workerIds ?? []).flatMap((id) => applicants.filter((w) => w.id === id));

const listOf = (words: string[]): string =>
  words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1] ?? ''}`;

const RATE_CLASS: Record<Rating, string> = {
  great: 'rate-great',
  ok: 'rate-ok',
  rejected: 'rate-rejected',
  missed: 'rate-missed',
};

const RANK: Record<Rating, number> = { great: 3, ok: 2, rejected: 1, missed: 0 };

/** The one stamp a finished post leaves on its building: its best result. */
const stampOf = (item: BoardItem): Rating =>
  (item.result?.outcomes ?? []).reduce<Rating>(
    (best, o) => (RANK[o.rating] > RANK[best] ? o.rating : best),
    'missed'
  );

const spokenResult = (item: BoardItem, applicants: ShiftWorker[]): string => {
  const result = item.result;
  if (result === null || result.outcomes.length === 0) return `${item.job.title}: closed with nobody sent`;
  return `${item.job.title}: ${teamLabel(sentTo(applicants, item).map((w) => w.name))}, ${RATING_LABEL[stampOf(item)].toLowerCase()}, ${money(result.earned)} earned`;
};

/**
 * The city map: a dense downtown seen from the agency's side of the sky,
 * with the agency tower in the middle. Display only; every decision is made
 * by PlayScreen. Each post is a card standing on the roof of a building (the
 * landmark of its first tag when that roof is free, the golden tower for
 * the Big Tech post). A route runs from the tower to every building someone
 * is interviewing at, next hour's posts are dimmed markers on their roofs,
 * and a finished post leaves its stamp where its card stood.
 */
export const CityMap = ({ items, hour, applicants, selectedJobId, onTapPost }: CityMapProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = size && size.w > 0 && size.h > 0 ? cityGeometry(size.w, size.h) : null;

  const slips = items.filter((i) => i.at !== null && i.state !== 'preview' && i.state !== 'done');
  const soon = items.filter((i) => i.at !== null && i.state === 'preview');
  const open = items.filter((i) => i.state === 'open').length;
  const done = items.filter((i) => i.at !== null && i.state === 'done');
  const away = items.filter((i) => i.at !== null && (i.state === 'sent' || i.state === 'out'));
  const soonWhere = [...new Set(soon.map((i) => i.home.spoken))];

  return (
    <section aria-label="City map" className="city-map relative min-h-0 flex-1 overflow-hidden">
      <div ref={boxRef} className="absolute inset-0">
        {g && (
          <>
            <svg
              width={g.w}
              height={g.h}
              viewBox={`0 0 ${g.w} ${g.h}`}
              className="pointer-events-none absolute inset-0 block"
              aria-hidden="true"
            >
              <CityDefs />
              <CityGround g={g} />
              {away.map((item) => {
                const slot = SLOTS[item.at ?? -1];
                if (!slot) return null;
                const points = routePoints(g, slot.lot);
                const end = points[points.length - 1];
                const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                return (
                  <g key={item.job.id} className="city-route" data-job-id={item.job.id}>
                    <polyline points={line} className="city-route-case" strokeWidth={5 * g.unit} />
                    <polyline points={line} className="city-route-line" strokeWidth={2.4 * g.unit} />
                    {end && <circle cx={end.x} cy={end.y} r={3 * g.unit} className="city-route-end" />}
                  </g>
                );
              })}
              <CityBuildings g={g} />
              <CityClouds g={g} />
            </svg>

            <p
              className="city-agency"
              aria-hidden="true"
              style={{ left: g.cx, top: g.cy + 19 * g.unit, fontSize: 10.5 * g.slip }}
            >
              {GAME_NAME}
            </p>
            {DISTRICTS.map((d) => {
              const at = lotPoint(g, d.lot);
              return (
                <p
                  key={d.id}
                  className="city-sign"
                  aria-hidden="true"
                  style={{ left: at.x, top: at.y - d.roof * g.unit - 3 * g.slip, fontSize: 8.5 * g.slip }}
                >
                  <span>{d.label}</span>
                </p>
              );
            })}

            {done.map((item) => {
              if (item.at === null) return null;
              const box = slipBox(g, item.at);
              const rating = stampOf(item);
              return (
                <button
                  key={item.job.id}
                  type="button"
                  className="city-done"
                  data-job-id={item.job.id}
                  data-selected={item.job.id === selectedJobId}
                  aria-label={`Finished post at ${item.home.spoken}. ${spokenResult(item, applicants)}. Open the report.`}
                  onClick={() => onTapPost(item)}
                  style={{ left: box.x0, top: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0, fontSize: 9 * g.slip }}
                >
                  <span className={`city-stamp anim-thunk ${RATE_CLASS[rating]}`} aria-hidden="true">
                    {RATING_LABEL[rating]}
                  </span>
                  <span className="city-earned" aria-hidden="true">
                    {ROLE_LABELS[item.job.role]} +{money(item.result?.earned ?? 0)}
                  </span>
                </button>
              );
            })}

            {soon.map((item) => {
              if (item.at === null) return null;
              const p = { x: (slipBox(g, item.at).x0 + slipBox(g, item.at).x1) / 2, y: (slipBox(g, item.at).y0 + slipBox(g, item.at).y1) / 2 };
              return (
                <div
                  key={item.job.id}
                  className="city-soon"
                  aria-hidden="true"
                  data-tier={item.job.tier === 'big' ? 'big' : 'normal'}
                  data-job-id={item.job.id}
                  style={{
                    left: p.x - SLIP_W / 2,
                    top: p.y - SLIP_H / 2,
                    scale: g.slip === 1 ? undefined : `${g.slip}`,
                  }}
                >
                  <span>{item.job.tier === 'big' ? 'big tech' : 'soon'}</span>
                  <b>{hourLabel(item.job.arrives)}</b>
                </div>
              );
            })}

            {slips.map((item) => {
              if (item.at === null) return null;
              const box = slipBox(g, item.at);
              const p = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
              return (
                <MapSlip
                  key={item.job.id}
                  item={item}
                  x={p.x}
                  y={p.y}
                  scale={g.slip}
                  hour={hour}
                  sent={sentTo(applicants, item)}
                  selected={item.job.id === selectedJobId}
                  onTap={() => onTapPost(item)}
                />
              );
            })}
          </>
        )}
      </div>

      <p className="city-count" aria-live="polite">
        {open === 0 ? 'No open posts. Quiet hour' : `${open} open ${open === 1 ? 'post' : 'posts'}`}
      </p>
      {soon.length > 0 && (
        <p className="sr-only">
          Coming at {hourLabel(hour + 1)}: {soon.length} {soon.length === 1 ? 'post' : 'posts'}, at{' '}
          {listOf(soonWhere)}.
        </p>
      )}
      <p className="sr-only">
        The agency tower is in the middle of a dense downtown. Each post is a card on the roof of a building.
        Landmarks:{' '}
        {listOf(DISTRICTS.map((d) => `${d.label}, ${d.spoken}`))}.
      </p>
    </section>
  );
};
