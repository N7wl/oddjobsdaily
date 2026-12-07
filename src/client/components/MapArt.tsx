import { memo, type ReactNode } from 'react';
import {
  AGENCY,
  LANDMARKS,
  type LandmarkId,
  type Point,
  cell,
} from '../lib/mapLayout';

// The town, drawn in ink on the map sheet. Everything here is decoration:
// the slips, strings and pencil circles are layered on top by TownMap.
//
// Shapes are drawn with a small deterministic wobble so the lines look
// inked by hand, and the same on every device.

const INK = 'var(--color-ink)';
const PAPER = 'var(--color-paper)';
const WASH = 'var(--color-paper-dim)';

type XY = [number, number];

/** Small seeded generator: the same wobble every render. */
const wobbler = (seed: number) => {
  let s = seed >>> 0 || 1;
  return (amp: number): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s / 0xffffffff) * 2 - 1) * amp;
  };
};

/** A smooth hand-drawn line through the points (quadratic midpoints). */
const inkLine = (pts: XY[], seed: number, amp = 0.9): string => {
  const j = wobbler(seed);
  const p = pts.map(([x, y]): XY => [x + j(amp), y + j(amp)]);
  const first = p[0];
  if (!first) return '';
  if (p.length === 2) {
    const last = p[1] ?? first;
    const mx = (first[0] + last[0]) / 2 + j(amp * 1.5);
    const my = (first[1] + last[1]) / 2 + j(amp * 1.5);
    return `M${first[0]} ${first[1]}Q${mx} ${my} ${last[0]} ${last[1]}`;
  }
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i];
    const b = p[i + 1];
    if (!a || !b) continue;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    d += i === p.length - 2 ? `Q${a[0]} ${a[1]} ${b[0]} ${b[1]}` : `Q${a[0]} ${a[1]} ${mx} ${my}`;
  }
  return d;
};

const Ink = ({
  d,
  fill = 'none',
  w = 1.4,
  opacity,
}: {
  d: string;
  fill?: string;
  w?: number;
  opacity?: number;
}) => (
  <path
    d={d}
    fill={fill}
    stroke={INK}
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
    opacity={opacity}
  />
);

// ---------- landmark drawings (about 40 x 34, centred on 0,0) ----------

const Lighthouse = () => (
  <g>
    <Ink d="M-17 15 Q-11 7 -3 10 Q6 6 17 15 Z" fill={WASH} />
    <Ink d="M-6 11 L-4 -9 L4 -9 L6 11 Z" fill={PAPER} />
    <path d="M-5.5 5 L5.5 5 L5.1 1 L-5.1 1 Z M-4.7 -3 L4.7 -3 L4.4 -6.4 L-4.4 -6.4 Z" fill={INK} opacity={0.8} />
    <Ink d="M-5 -9 L-5 -14 L5 -14 L5 -9" fill={PAPER} />
    <Ink d="M-6.5 -14 L0 -19.5 L6.5 -14 Z" fill={INK} />
    <Ink d="M-8 -12 L-15 -15 M-8 -9.5 L-15 -8 M8 -12 L15 -15 M8 -9.5 L15 -8" w={1.1} />
  </g>
);

const Harbour = () => (
  <g>
    <Ink d="M-19 -1 L6 -1 L6 3 L-19 3" fill={WASH} />
    <Ink d="M-14 -1 L-14 3 M-9 -1 L-9 3 M-4 -1 L-4 3 M1 -1 L1 3" w={0.9} />
    <Ink d="M-15 3 L-15 9 M-6 3 L-6 9 M3 3 L3 9" w={1.2} />
    <Ink d="M4 7 Q11 14 19 7 Z" fill={PAPER} />
    <Ink d="M11 7 L11 -13" />
    <Ink d="M11 -12 L11 4 L18 4 Z" fill={PAPER} />
    <Ink d="M-18 12 q3 -2 6 0 t6 0 M2 14 q3 -2 6 0 t6 0" w={1} />
  </g>
);

const Farm = () => (
  <g>
    <Ink d="M-15 14 L-15 -2 L-4 -12 L7 -2 L7 14 Z" fill={PAPER} />
    <Ink d="M-15 -2 L7 -2" w={1} />
    <Ink d="M-9 14 L-9 3 L1 3 L1 14 M-9 3 L1 14 M1 3 L-9 14" w={1.1} />
    <Ink d="M10 14 L10 -6 Q14 -10 18 -6 L18 14" fill={WASH} />
    <Ink d="M-19 10 L-15 10 M7 10 L10 10 M-19 6 L-15 6" w={1} />
  </g>
);

const School = () => (
  <g>
    <Ink d="M-17 14 L-17 -1 L17 -1 L17 14 Z" fill={PAPER} />
    <Ink d="M-19 -1 L0 -11 L19 -1" fill={WASH} />
    <Ink d="M-4 -9 L-4 -15 L4 -15 L4 -9" fill={PAPER} />
    <Ink d="M-5 -15 L0 -19 L5 -15" />
    <Ink d="M0 -19 L0 -25 M0 -25 L7 -23 L0 -21" w={1.1} />
    <Ink d="M-3 14 L-3 6 L3 6 L3 14" w={1.1} />
    <Ink d="M-13 3 h5 v5 h-5 Z M8 3 h5 v5 h-5 Z" w={1} />
  </g>
);

const RepairShop = () => (
  <g>
    <Ink d="M-15 14 L-15 -2 L9 -2 L9 14 Z" fill={PAPER} />
    <Ink d="M-17 -2 L-13 -9 L11 -9 L13 -2 Z" fill={WASH} />
    <Ink d="M-11 14 L-11 3 L5 3 L5 14 M-11 6.5 L5 6.5 M-11 10 L5 10" w={1} />
    <circle cx="13" cy="-10" r="5" fill={PAPER} stroke={INK} strokeWidth={1.3} />
    <circle cx="13" cy="-10" r="1.6" fill={INK} />
    <Ink
      d="M13 -17 L13 -15 M13 -5 L13 -3 M6 -10 L8 -10 M18 -10 L20 -10 M8 -15 L9.5 -13.5 M16.5 -6.5 L18 -5 M18 -15 L16.5 -13.5 M9.5 -6.5 L8 -5"
      w={1.3}
    />
    <Ink d="M11 14 L17 9 M15.5 7.5 L18.5 10.5" w={1.6} />
  </g>
);

const Bakery = () => (
  <g>
    <Ink d="M-14 14 L-14 -4 L14 -4 L14 14 Z" fill={PAPER} />
    <Ink
      d="M-17 -4 L17 -4 L15 2 Q12.5 5 10 2 Q7.5 5 5 2 Q2.5 5 0 2 Q-2.5 5 -5 2 Q-7.5 5 -10 2 Q-12.5 5 -15 2 Z"
      fill={WASH}
    />
    <Ink d="M-10 -4 L-10 2.5 M-5 -4 L-5 2.5 M0 -4 L0 2.5 M5 -4 L5 2.5 M10 -4 L10 2.5" w={0.9} />
    <Ink d="M-3 14 L-3 6 L4 6 L4 14 M-11 6 h5 v4 h-5 Z" w={1} />
    <Ink d="M-9 -9 Q0 -17 9 -9 Q0 -6 -9 -9 Z" fill={PAPER} />
    <Ink d="M-4 -12 L-2 -9.5 M0 -13 L2 -10 M4 -12 L6 -9.7" w={1} />
  </g>
);

const OldMill = () => (
  <g>
    <Ink d="M-6 14 L-4 -5 L4 -5 L6 14 Z" fill={PAPER} />
    <Ink d="M-5 -5 Q0 -10 5 -5" fill={WASH} />
    <Ink d="M-2 14 L-2 8 Q0 6 2 8 L2 14" w={1} />
    <g transform="rotate(14 0 -6)">
      <Ink d="M0 -6 L0 -21 M0 -6 L15 -6 M0 -6 L0 7 M0 -6 L-11 -6" w={1.3} />
      <Ink d="M1 -9 h4 v-11 h-4 M3 -5 v4 h11 v-4 M-1 -3 h-4 v8 h4 M-3 -7 v-4 h-7 v4" w={0.9} />
    </g>
    <circle cx="0" cy="-6" r="1.8" fill={INK} />
    <Ink d="M11 -18 q2 -2 3 0 q1 -2 3 0 q-1.5 0 -3 1.5 q-1.5 -1.5 -3 -1.5 Z" fill={INK} w={0.8} />
  </g>
);

const TownSquare = () => (
  <g>
    <Ink d="M-15 12 Q0 17 15 12 Q0 8 -15 12 Z" fill={WASH} />
    <Ink d="M-11 11 L-11 -2 M-4 12 L-4 -2 M4 12 L4 -2 M11 11 L11 -2" w={1.1} />
    <Ink d="M-15 -2 L0 -12 L15 -2 Z" fill={PAPER} />
    <Ink d="M0 -12 L0 -18 M0 -18 L6 -16 L0 -14" w={1.1} />
    <Ink d="M-19 -6 Q-17 -1 -15 -2 M15 -2 Q17 -1 19 -6" w={0.9} />
    <path d="M-18.5 -4.5 l1.5 3 l1 -3.5 Z M16.5 -3.2 l1.5 3 l1 -3.5 Z" fill={INK} />
  </g>
);

const DRAWINGS: Record<LandmarkId, () => ReactNode> = {
  lighthouse: Lighthouse,
  harbour: Harbour,
  farm: Farm,
  school: School,
  repair: RepairShop,
  bakery: Bakery,
  mill: OldMill,
  square: TownSquare,
};

/** The agency: our office, the one splash of accent colour on the map. */
const Agency = () => (
  <g>
    <Ink d="M-24 16 L-24 -8 L24 -8 L24 16 Z" fill={PAPER} />
    <Ink d="M-26 -8 L-22 -17 L22 -17 L26 -8 Z" fill={WASH} />
    <rect x="-15" y="-27" width="30" height="9" rx="1.5" fill={PAPER} stroke={INK} strokeWidth={1.2} />
    <Ink d="M-11 -22.5 L11 -22.5" w={1.6} />
    <path d="M-27 -6 L27 -6 L25 0 L-25 0 Z" fill="var(--color-accent)" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M-5 16 L-5 4 L5 4 L5 16 Z" fill="var(--color-accent)" stroke={INK} strokeWidth={1.2} />
    <Ink d="M-19 4 h8 v6 h-8 Z M11 4 h8 v6 h-8 Z M-15 4 v6 M15 4 v6" w={1} />
  </g>
);

const Label = ({
  x,
  y,
  lines,
  bold,
  lineGap = 12,
}: {
  x: number;
  y: number;
  lines: string[];
  bold?: boolean;
  lineGap?: number;
}) => (
  <text
    x={x}
    y={y}
    textAnchor="middle"
    className="map-label"
    data-bold={bold ? 'true' : undefined}
  >
    {lines.map((line, i) => (
      <tspan key={line} x={x} dy={i === 0 ? 0 : lineGap}>
        {line}
      </tspan>
    ))}
  </text>
);

const Tree = ({ x, y, seed }: { x: number; y: number; seed: number }) => {
  const j = wobbler(seed);
  const r = 5.5 + j(1);
  return (
    <g>
      <Ink d={`M${x} ${y + r} L${x} ${y + r + 4}`} w={1.2} />
      <Ink
        d={`M${x - r} ${y} Q${x - r} ${y - r - 1} ${x} ${y - r} Q${x + r + 1} ${y - r} ${x + r} ${y} Q${x + r} ${y + r} ${x} ${y + r} Q${x - r - 1} ${y + r} ${x - r} ${y} Z`}
        fill={WASH}
        w={1.1}
      />
    </g>
  );
};

type MapArtProps = { width: number; height: number; scale: number };

/**
 * The town drawn for a sheet of `width` x `height` px. Drawings keep their
 * size (times `scale` on very small sheets); positions stretch.
 */
export const MapArt = memo(({ width: w, height: h, scale }: MapArtProps) => {
  const at = (p: Point): XY => [p.x * w, p.y * h];
  const cx = w / 2;
  const road = 5;
  const [ax, ay] = at(AGENCY);
  const streetTop = cell(2, 1).y * h + 6;
  const streetBottom = cell(2, 6).y * h + 18;
  const col = (c: number) => cell(c, 0).x * w;
  const row = (r: number) => cell(0, r).y * h;

  // Sea in the top-left corner, behind the lighthouse and the harbour.
  const coast: XY[] = [
    [0, row(3) + 34],
    [col(0) + 4, row(3) + 20],
    [col(0) + 22, row(2) + 10],
    [col(1) - 2, row(1) - 8],
    [col(1) + 16, row(0) - 4],
    [col(2) - 6, 0],
  ];
  const coastD = inkLine(coast, 11, 1.2);
  const waves: XY[] = [
    [col(0) - 16, row(1) + 4],
    [col(0) + 10, row(1) + 22],
    [col(0) - 20, row(2) + 14],
    [col(1) - 10, row(0) + 18],
    [col(0) + 14, row(0) + 30],
  ];

  // Lanes from each landmark to the streets.
  const lanes = LANDMARKS.map((l, i) => {
    const [x, y] = at(l.icon);
    const left = x < cx;
    const sx = left ? x + 20 * scale : x - 20 * scale;
    const ex = left ? cx - road : cx + road;
    const ey = Math.min(Math.max(y, streetTop + 10), streetBottom - 10);
    const midX = (sx + ex) / 2;
    return {
      id: l.id,
      d: inkLine(
        [
          [sx, y + 8 * scale],
          [midX, y + 8 * scale + (ey - y) * 0.35],
          [ex, ey],
        ],
        100 + i,
        0.8
      ),
    };
  });

  const fieldX = col(4) - 24;
  const fieldY = row(6) - 22;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="absolute inset-0 block"
      aria-hidden="true"
    >
      {/* the sea */}
      <path
        d={`${coastD}L0 0Z`}
        fill="var(--color-accent)"
        opacity={0.1}
      />
      <Ink d={coastD} w={1.6} />
      <Ink d={inkLine(coast.map(([x, y]): XY => [x - 6, y - 6]), 12, 1)} w={0.8} opacity={0.5} />
      {waves.map(([x, y], i) => (
        <Ink key={i} d={`M${x} ${y} q3 -2.5 6 0 t6 0`} w={1} opacity={0.7} />
      ))}

      {/* hills behind the old mill */}
      <Ink
        d={inkLine(
          [
            [col(3) + 30, row(1) + 10],
            [col(4) - 6, row(0) + 18],
            [col(4) + 26, row(1) - 4],
            [col(5) + 4, row(0) + 26],
            [w, row(0) + 30],
          ],
          21,
          1
        )}
        w={1}
        opacity={0.55}
      />

      {/* fields by the farm */}
      <g opacity={0.45}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Ink
            key={i}
            d={inkLine(
              [
                [fieldX + i * 4, fieldY + 30 + i * 18],
                [w - 4, fieldY + 12 + i * 18],
              ],
              40 + i,
              0.8
            )}
            w={0.9}
          />
        ))}
      </g>

      {/* streets: the high street runs down the middle, crossing at the agency */}
      <g>
        <Ink d={inkLine([[cx - road, streetTop], [cx - road, streetBottom]], 31, 0.7)} w={1.2} />
        <Ink d={inkLine([[cx + road, streetTop], [cx + road, streetBottom]], 32, 0.7)} w={1.2} />
        <Ink d={inkLine([[col(1) + 30, ay - road], [col(4) - 30, ay - road]], 33, 0.7)} w={1.2} />
        <Ink d={inkLine([[col(1) + 30, ay + road], [col(4) - 30, ay + road]], 34, 0.7)} w={1.2} />
        {lanes.map((l) => (
          <Ink key={l.id} d={l.d} w={1} opacity={0.6} />
        ))}
      </g>

      {/* trees and the compass */}
      <Tree x={cx - 34} y={row(2) - 4} seed={51} />
      <Tree x={cx + 30} y={row(2) + 8} seed={52} />
      <Tree x={cx - 30} y={row(5) + 10} seed={53} />
      <Tree x={cx + 34} y={row(6) - 6} seed={54} />
      <Tree x={cx - 40} y={row(6) + 14} seed={55} />
      <g transform={`translate(${cx} ${row(7) + 4})`}>
        <Ink d="M0 -13 L4 0 L0 13 L-4 0 Z" fill={WASH} w={1.1} />
        <path d="M0 -13 L4 0 L-4 0 Z" fill={INK} />
        <Ink d="M-11 0 L-5 0 M5 0 L11 0" w={1} />
        <text x="0" y="-16" textAnchor="middle" className="map-label" data-bold="true">
          N
        </text>
      </g>

      {/* the town's name */}
      <g transform={`translate(${cx} ${row(0) - 4})`}>
        <text x="0" y="0" textAnchor="middle" className="map-title">
          PENNYWICK
        </text>
        <Ink d="M-40 6 Q0 1 40 6" w={1} />
        <text x="0" y="20" textAnchor="middle" className="map-label">
          town map
        </text>
      </g>

      {/* landmarks */}
      {LANDMARKS.map((l) => {
        const [x, y] = at(l.icon);
        const Drawing = DRAWINGS[l.id];
        // Drawing above, label below, all inside the cell (ICON_BOX_*).
        const twoLines = l.label.length > 1;
        return (
          <g key={l.id} transform={`translate(${x} ${y}) scale(${scale})`}>
            <g transform={twoLines ? 'translate(0 -14.5) scale(0.7)' : 'translate(0 -5) scale(0.8)'}>
              <Drawing />
            </g>
            <Label x={0} y={twoLines ? 9 : 19} lines={l.label} lineGap={11} />
          </g>
        );
      })}

      {/* the agency */}
      <g transform={`translate(${ax} ${ay - 6}) scale(${scale})`}>
        <Agency />
        <rect x="-52" y="20" width="104" height="17" rx="3" fill={PAPER} />
        <Label x={0} y={32} lines={['Odd Jobs Agency']} bold />
      </g>
    </svg>
  );
});

MapArt.displayName = 'MapArt';
