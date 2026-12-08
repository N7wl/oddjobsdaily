import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GAME_NAME } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { Rating, ShiftWorker } from '../../shared/types';
import {
  type Box,
  type CityGeometry,
  DISTRICTS,
  type MapItem,
  SLOTS,
  cityGeometry,
  lotPoint,
  routePoints,
  slipBox,
  slotOn,
} from '../lib/cityLayout';
import { ROLE_LABELS } from '../../shared/config';
import { RATING_LABEL, money } from '../lib/format';
import type { BoardItem } from '../lib/shiftState';
import { CityBuildings, CityClouds, CityDefs, CityGround } from './CityArt';
import { MapSlip } from './MapSlip';

type CityMapProps = {
  /** What is on the map: posts not popped yet are already left out. */
  items: MapItem[];
  hour: number;
  /** Every applicant of the day, to show who was sent. */
  applicants: ShiftWorker[];
  /** The post whose sheet is open. */
  selectedJobId: string | null;
  /** Applicants so far on each open post. */
  counts: ReadonlyMap<string, number>;
  /** Posts that popped up live this hour: they pop in. */
  popping: ReadonlySet<string>;
  /** Something covers the map (a result email): fresh stamps wait to be seen. */
  covered: boolean;
  onTapPost: (item: BoardItem) => void;
};

type Size = { w: number; h: number };

/** How long a fresh result stamp stays up before it shrinks to a badge. */
const STAMP_MS = 2600;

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

const BADGE_MARK: Record<Rating, string> = { great: '✓', ok: '✓', rejected: '✕', missed: '–' };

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

/** Font size of a landmark's sign, px at scale 1. */
const SIGN_PX = 7;
/** A finished post's badge: tap target and dot, px at scale 1. */
const BADGE_TAP = 26;

/** The small badge a finished post shrinks to: low on its card's spot, clear of the sign under it. */
const badgeBox = (g: CityGeometry, slot: number): Box => {
  const box = slipBox(g, slot);
  const cx = (box.x0 + box.x1) / 2;
  const half = (BADGE_TAP / 2) * g.slip;
  return { x0: cx - half, y0: box.y1 - 2 * half, x1: cx + half, y1: box.y1 };
};

/** A landmark's sign as a box in px (its width guessed from the letters). */
const signBox = (g: CityGeometry, district: (typeof DISTRICTS)[number]): Box => {
  const at = lotPoint(g, district.lot);
  const font = SIGN_PX * g.slip;
  const half = (district.label.length * font * 0.66 + font * 0.9) / 2;
  const top = at.y - district.roof * g.unit - 3 * g.slip;
  return { x0: at.x - half, y0: top, x1: at.x + half, y1: top + font * 1.35 };
};

/** Font size of the agency's name plate, px at scale 1. */
const AGENCY_PX = 10.5;

/** The agency's name plate as a box in px: it hides when a card would cover it. */
const agencyBox = (g: CityGeometry): Box => {
  const font = AGENCY_PX * g.slip;
  const half = (GAME_NAME.length * font * 0.66 + font * 1.2) / 2;
  const top = g.cy + 19 * g.unit;
  return { x0: g.cx - half, y0: top, x1: g.cx + half, y1: top + font * 1.6 };
};

const overlaps = (p: Box, q: Box): boolean => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;

/**
 * The city map: a dense downtown seen from the agency's side of the sky,
 * with the agency tower in the middle. Display only; every decision is made
 * by PlayScreen. Only an open post (or one with people at its interview) has
 * a card, standing on the roof of its building (the landmark of its first
 * tag when that roof is free, the golden tower for the Big Tech post). A
 * route runs from the tower to every building someone is interviewing at.
 * A finished post shows its stamp for a moment, then shrinks to a small
 * coloured badge that opens the report. Posts still to come never show.
 * A landmark's sign hides while a card or stamp would sit on it.
 */
export const CityMap = ({
  items,
  hour,
  applicants,
  selectedJobId,
  counts,
  popping,
  covered,
  onTapPost,
}: CityMapProps) => {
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

  const slips = items.filter((i) => i.at !== null && i.state !== 'done');
  const open = items.filter((i) => i.state === 'open').length;
  const done = items.filter((i) => i.at !== null && i.state === 'done');
  const away = items.filter((i) => i.at !== null && (i.state === 'sent' || i.state === 'out'));

  // Stamps from an earlier hour are badges already; this hour's stay up a
  // moment once the map is in view, then shrink.
  const [shrunk, setShrunk] = useState<ReadonlySet<string>>(
    () => new Set(done.filter((i) => (i.doneAt ?? 0) < hour).map((i) => i.job.id))
  );
  const fresh = done.filter((i) => !shrunk.has(i.job.id)).map((i) => i.job.id);
  const freshKey = fresh.join(',');
  useEffect(() => {
    if (covered || freshKey === '') return;
    const id = window.setTimeout(() => {
      setShrunk((prev) => new Set([...prev, ...freshKey.split(',')]));
    }, STAMP_MS);
    return () => window.clearTimeout(id);
  }, [covered, freshKey]);

  // Whatever stands on a roof, as boxes: a sign under any of them hides.
  const taken: Box[] = g
    ? [
        ...slips.map((i) => slipBox(g, i.at ?? 0)),
        ...done.map((i) => (shrunk.has(i.job.id) ? badgeBox(g, i.at ?? 0) : slipBox(g, i.at ?? 0))),
      ]
    : [];
  const busySlots = new Set([...slips, ...done.filter((i) => !shrunk.has(i.job.id))].map((i) => i.at));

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

            {!taken.some((t) => overlaps(t, agencyBox(g))) && (
              <p
                className="city-agency"
                aria-hidden="true"
                style={{ left: g.cx, top: g.cy + 19 * g.unit, fontSize: AGENCY_PX * g.slip }}
              >
                {GAME_NAME}
              </p>
            )}
            {DISTRICTS.map((d) => {
              const box = signBox(g, d);
              const hidden = busySlots.has(slotOn(d.lot)) || taken.some((t) => overlaps(t, box));
              if (hidden) return null;
              return (
                <p
                  key={d.id}
                  className="city-sign"
                  aria-hidden="true"
                  data-district={d.id}
                  style={{ left: (box.x0 + box.x1) / 2, top: box.y0, fontSize: SIGN_PX * g.slip }}
                >
                  <span>{d.label}</span>
                </p>
              );
            })}

            {done.map((item) => {
              if (item.at === null) return null;
              const rating = stampOf(item);
              const label = `Finished post at ${item.home.spoken}. ${spokenResult(item, applicants)}. Open the report.`;
              if (shrunk.has(item.job.id)) {
                const box = badgeBox(g, item.at);
                return (
                  <button
                    key={item.job.id}
                    type="button"
                    className={`city-badge ${RATE_CLASS[rating]}`}
                    data-job-id={item.job.id}
                    data-selected={item.job.id === selectedJobId}
                    aria-label={label}
                    onClick={() => onTapPost(item)}
                    style={{ left: box.x0, top: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0, fontSize: 9 * g.slip }}
                  >
                    <span aria-hidden="true">{BADGE_MARK[rating]}</span>
                  </button>
                );
              }
              const box = slipBox(g, item.at);
              return (
                <button
                  key={item.job.id}
                  type="button"
                  className="city-done"
                  data-job-id={item.job.id}
                  data-selected={item.job.id === selectedJobId}
                  aria-label={label}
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
                  applied={counts.get(item.job.id) ?? null}
                  popping={popping.has(item.job.id)}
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
        {open === 0 ? 'No open posts right now' : `${open} open ${open === 1 ? 'post' : 'posts'}`}
      </p>
      <p className="sr-only">
        The agency tower is in the middle of a dense downtown. Each post is a card on the roof of a building.
        Landmarks:{' '}
        {listOf(DISTRICTS.map((d) => `${d.label}, ${d.spoken}`))}.
      </p>
    </section>
  );
};
