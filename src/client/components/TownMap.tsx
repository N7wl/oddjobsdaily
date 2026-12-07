import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { JobResult, ShiftWorker } from '../../shared/types';
import type { Tone } from '../lib/feedback';
import { hourLabel } from '../lib/format';
import {
  AGENCY,
  FOOTPRINT_DOWN,
  FOOTPRINT_UP,
  LANDMARKS,
  type MapItem,
  mapScale,
  spotPoint,
} from '../lib/mapLayout';
import { MapArt } from './MapArt';
import { MapSlip } from './MapSlip';

type TownMapProps = {
  items: MapItem[];
  hour: number;
  workers: ShiftWorker[];
  /** Engine results for jobs whose team is back. */
  results: JobResult[];
  /** The job whose ticket is open, if any. */
  selectedJobId: string | null;
  /** Jobs that left with no team when the clock last moved. */
  expiredCount: number;
  /**
   * How far down the map (px from its top) is still visible above an open
   * sheet, or null with no sheet. The map slides up so the selected slip
   * stays in view.
   */
  visibleHeight: number | null;
  /** The job whose report card is up, and how it went. */
  spotlight: { jobId: string; tone: Tone } | null;
  /** A team just called back: the string winds back and they pop off. */
  recall: Recall | null;
  onTapSlip: (item: MapItem) => void;
};

/** A team being recalled, drawn while the string winds back. */
export type Recall = { jobId: string; workerIds: string[] };

type Size = { w: number; h: number };

const NOBODY: ShiftWorker[] = [];

const teamOf = (workers: ShiftWorker[], ids: string[]): ShiftWorker[] =>
  ids.flatMap((id) => workers.filter((w) => w.id === id));

const listNames = (names: string[]): string =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;

/** The red string from the agency's sign to a slip's pin, sagging a little. */
const stringPath = (from: [number, number], to: [number, number]): string => {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 + 10 + len * 0.08;
  return `M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`;
};

/**
 * The town map pinned to the cork board: the drawing, one pinned slip per
 * job on the landmark of its first tag, pencil circles where next hour's
 * jobs will land, and a red string to every job a team is out on.
 */
export const TownMap = ({
  items,
  hour,
  workers,
  results,
  selectedJobId,
  expiredCount,
  visibleHeight,
  spotlight,
  recall,
  onTapSlip,
}: TownMapProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [noteHiddenAt, setNoteHiddenAt] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) =>
        prev && prev.w === Math.round(r.width) && prev.h === Math.round(r.height)
          ? prev
          : { w: Math.round(r.width), h: Math.round(r.height) }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The "left with no team" note shows for a few seconds after the clock moves.
  useEffect(() => {
    if (expiredCount === 0) return;
    const id = window.setTimeout(() => setNoteHiddenAt(hour), 4500);
    return () => window.clearTimeout(id);
  }, [hour, expiredCount]);

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const scale = size ? mapScale(w, h) : 1;
  const px = (item: MapItem): [number, number] => {
    const p = spotPoint(item.at);
    return [p.x * w, p.y * h];
  };
  const agencyPin: [number, number] = [AGENCY.x * w, AGENCY.y * h - 33 * scale];

  const slips = items
    .filter((i) => i.state !== 'preview')
    .sort((a, b) => a.at.landmark - b.at.landmark || a.at.spot - b.at.spot);
  const previews = items.filter((i) => i.state === 'preview');
  const strung = slips.filter((i) => i.state === 'sent' || i.state === 'out');
  // A recalled job is open again; its string winds back to the agency.
  const recalled =
    recall === null
      ? null
      : (slips.find((i) => i.job.id === recall.jobId && i.state === 'open') ?? null);

  const focus = slips.find((i) => i.job.id === selectedJobId) ?? null;
  let shift = 0;
  if (focus && visibleHeight !== null && size) {
    const [, fy] = px(focus);
    const top = fy - FOOTPRINT_UP * scale - 10;
    const bottom = fy + FOOTPRINT_DOWN * scale + 10;
    shift = Math.max(0, Math.min(bottom - visibleHeight, top));
  }

  const previewWhere = [
    ...new Set(previews.map((p) => p.home.spoken)),
  ];

  return (
    <div className="map-board relative min-h-0 flex-1 overflow-hidden">
      <div
        className="map-sheet absolute inset-[6px]"
        style={{ translate: shift > 0 ? `0 ${-shift}px` : undefined }}
      >
        <div ref={boxRef} className="absolute inset-0">
          {size && (
            <>
              <MapArt width={w} height={h} scale={scale} />
              <svg
                width={w}
                height={h}
                viewBox={`0 0 ${w} ${h}`}
                className="pointer-events-none absolute inset-0 block"
                aria-hidden="true"
              >
                {previews.map((p) => {
                  const [x, y] = px(p);
                  return (
                    <g key={p.job.id} className="pencil" transform={`translate(${x} ${y - 4 * scale}) scale(${scale})`}>
                      <circle r="19" fill="none" />
                      <text y="4.5" textAnchor="middle">
                        {hourLabel(p.job.arrives)}
                      </text>
                    </g>
                  );
                })}
                {strung.map((s) => {
                  const [x, y] = px(s);
                  return (
                    <path
                      key={s.job.id}
                      d={stringPath(agencyPin, [x, y - 24 * scale])}
                      className={`red-string ${s.state === 'sent' ? 'anim-string' : ''}`}
                      pathLength={1}
                    />
                  );
                })}
                {recalled && (
                  <path
                    key={`recall-${recalled.job.id}`}
                    d={stringPath(agencyPin, [px(recalled)[0], px(recalled)[1] - 24 * scale])}
                    className="red-string anim-unstring"
                    pathLength={1}
                  />
                )}
                {(strung.length > 0 || recalled) && (
                  <circle cx={agencyPin[0]} cy={agencyPin[1]} r={3.2} className="string-pin" />
                )}
              </svg>
              {slips.map((item) => {
                const [x, y] = px(item);
                const result =
                  item.state === 'back'
                    ? (results.find((r) => r.jobId === item.job.id) ?? null)
                    : null;
                return (
                  <MapSlip
                    key={item.job.id}
                    item={item}
                    x={x}
                    y={y}
                    scale={scale}
                    hour={hour}
                    team={teamOf(workers, item.assignment?.workerIds ?? [])}
                    result={result}
                    selected={item.job.id === selectedJobId}
                    spotlight={spotlight?.jobId === item.job.id ? spotlight.tone : null}
                    leaving={
                      recalled?.job.id === item.job.id && recall
                        ? teamOf(workers, recall.workerIds)
                        : NOBODY
                    }
                    onTap={() => onTapSlip(item)}
                  />
                );
              })}
            </>
          )}
        </div>
      </div>

      {previews.length > 0 && (
        <p className="sr-only">
          Coming at {hourLabel(hour + 1)}: {previews.length}{' '}
          {previews.length === 1 ? 'job' : 'jobs'}, at {listNames(previewWhere)}.
        </p>
      )}
      {slips.length === 0 && previews.length === 0 && (
        <p className="sr-only">No jobs on the map this hour.</p>
      )}
      <p role="status" className="sr-only">
        {expiredCount > 0
          ? `${expiredCount} ${expiredCount === 1 ? 'job' : 'jobs'} left with no team.`
          : ''}
      </p>
      {/* the report cards cover missed jobs while they are up */}
      {noteHiddenAt !== hour && expiredCount > 0 && spotlight === null && (
        <p className="map-note anim-drop" aria-hidden="true">
          {expiredCount} {expiredCount === 1 ? 'job' : 'jobs'} left with no team
        </p>
      )}
      <p className="sr-only">
        Landmarks: {LANDMARKS.map((l) => l.label.join(' ')).join(', ')}.
      </p>
    </div>
  );
};
