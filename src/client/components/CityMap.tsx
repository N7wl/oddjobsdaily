import { useLayoutEffect, useRef, useState } from 'react';
import { GAME_NAME } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { Rating, ShiftWorker } from '../../shared/types';
import {
  BUILDING_DOWN,
  BUILDING_UP,
  BUILDING_W,
  DISTRICTS,
  type District,
  type MapItem,
  SLIP_H,
  SLIP_W,
  buildingPoint,
  cityGeometry,
  finishedAt,
  routePoints,
  spotPoint,
} from '../lib/cityLayout';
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

/** Stamps shown on one building; older ones are counted. */
const STAMPS_SHOWN = 2;

/**
 * The city map: downtown seen from the agency's side of the sky. Display
 * only; every decision is made by PlayScreen. Each post is a slip pinned
 * beside the building of its first tag, a route runs from the tower to
 * every building someone is interviewing at, next hour's posts are dimmed
 * markers, and a finished post leaves its stamp on the building.
 */
export const CityMap = ({ items, hour, applicants, selectedJobId, onTapPost }: CityMapProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  // Which finished post a building opens next: each tap moves on to an older one.
  const [turns, setTurns] = useState<Record<string, number>>({});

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
  const away = DISTRICTS.filter((d) =>
    items.some((i) => (i.state === 'sent' || i.state === 'out') && i.home.id === d.id)
  );
  const finished = DISTRICTS.map((d) => ({ d, done: finishedAt(items, d) })).filter((f) => f.done.length > 0);
  const soonWhere = [...new Set(soon.map((i) => i.home.spoken))];

  const tapBuilding = (d: District, done: MapItem[]) => {
    const item = done[(turns[d.id] ?? 0) % done.length];
    if (!item) return;
    setTurns((t) => ({ ...t, [d.id]: ((t[d.id] ?? 0) + 1) % done.length }));
    onTapPost(item);
  };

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
              {away.map((d) => {
                const points = routePoints(g, d);
                const end = points[points.length - 1];
                const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                return (
                  <g key={d.id} className="city-route" data-district={d.id}>
                    <polyline points={line} className="city-route-case" strokeWidth={5.5 * g.unit} />
                    <polyline points={line} className="city-route-line" strokeWidth={2.6 * g.unit} />
                    {end && <circle cx={end.x} cy={end.y} r={3.4 * g.unit} className="city-route-end" />}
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
              const at = buildingPoint(g, d);
              return (
                <p
                  key={d.id}
                  className="city-sign"
                  aria-hidden="true"
                  style={{
                    left: at.x,
                    top: at.y + BUILDING_DOWN * g.unit,
                    fontSize: 10 * g.slip,
                    maxWidth: BUILDING_W * g.unit + 2,
                  }}
                >
                  {d.label.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </p>
              );
            })}

            {finished.map(({ d, done }) => {
              const at = buildingPoint(g, d);
              const shown = done.slice(0, STAMPS_SHOWN);
              const w = Math.max(44, BUILDING_W * g.unit);
              const h = Math.max(44, (BUILDING_UP + BUILDING_DOWN - 6) * g.unit);
              return (
                <button
                  key={d.id}
                  type="button"
                  className="city-done"
                  data-district={d.id}
                  data-selected={done.some((i) => i.job.id === selectedJobId)}
                  aria-label={`${done.length === 1 ? 'Finished post' : `${done.length} finished posts`} at ${d.spoken}. ${done
                    .map((i) => spokenResult(i, applicants))
                    .join('. ')}. Open the report${done.length > 1 ? '; tap again for the next one' : ''}.`}
                  onClick={() => tapBuilding(d, done)}
                  style={{
                    left: at.x - w / 2,
                    top: at.y + (BUILDING_DOWN - 2) * g.unit - h,
                    width: w,
                    height: h,
                    fontSize: 8 * g.slip,
                  }}
                >
                  {shown
                    .map((item, i) => (
                      <span
                        key={item.job.id}
                        className={`city-stamp anim-thunk ${RATE_CLASS[stampOf(item)]}`}
                        data-depth={i}
                        aria-hidden="true"
                      >
                        {RATING_LABEL[stampOf(item)]}
                      </span>
                    ))
                    .reverse()}
                  {done.length > STAMPS_SHOWN && (
                    <span className="city-more" aria-hidden="true">
                      +{done.length - STAMPS_SHOWN}
                    </span>
                  )}
                </button>
              );
            })}

            {soon.map((item) => {
              if (item.at === null) return null;
              const p = spotPoint(g, item.at);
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
              const p = spotPoint(g, item.at);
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
                  borrowed={DISTRICTS[item.at.district]?.id !== item.home.id}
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
        The agency tower is in the middle. Around it:{' '}
        {listOf(DISTRICTS.map((d) => `${d.label.join(' ')}, ${d.spoken}`))}.
      </p>
    </section>
  );
};
