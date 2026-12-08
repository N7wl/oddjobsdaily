import { type ReactNode, memo } from 'react';
import {
  BIG_ROOF,
  type CityGeometry,
  type DistrictId,
  type Lot,
  type LotKind,
  OFFICE_ROOF,
  lotKind,
  lotPoint,
  project,
  visibleLots,
} from '../lib/cityLayout';

// The downtown drawing: flat ground, then every lot's building as boxes with a
// lit top, a mid left wall and a shaded right wall (the light comes from
// the top left). Inline SVG only; every colour is a variable set in
// city.css from the theme tokens.
//
// A building is drawn in its own little space: +x runs down-right, +y
// down-left, z is up, all in px at unit 1, from the centre of its base.

type P3 = [number, number, number];
type Proj = (x: number, y: number, z?: number) => [number, number];
type Paint = { top: string; left: string; right: string };

const NAVY: Paint = { top: 'var(--navy-t)', left: 'var(--navy-l)', right: 'var(--navy-r)' };
const WHITE: Paint = { top: 'var(--white-t)', left: 'var(--white-l)', right: 'var(--white-r)' };
const COBALT: Paint = { top: 'var(--cobalt-t)', left: 'var(--cobalt-l)', right: 'var(--cobalt-r)' };
const STEEL: Paint = { top: 'var(--steel-t)', left: 'var(--steel-l)', right: 'var(--steel-r)' };
const DUST: Paint = { top: 'var(--dust-t)', left: 'var(--dust-l)', right: 'var(--dust-r)' };
const GLASS: Paint = { top: 'var(--glass-t)', left: 'var(--glass-l)', right: 'var(--glass-r)' };
const LIT = 'var(--lit)';
const SHADE = 'var(--shade)';

const n1 = (n: number): string => n.toFixed(1);

/** A projector for a building standing at (ox, oy) px. */
const projAt = (g: CityGeometry, ox: number, oy: number): Proj => {
  const hyp = Math.hypot(g.kx, g.ky);
  const c = (g.kx / hyp) * g.unit;
  const s = (g.ky / hyp) * g.unit;
  return (x, y, z = 0) => [ox + (x - y) * c, oy + (x + y) * s - z * g.unit];
};

const pts = (pr: Proj, list: P3[]): string =>
  list.map(([x, y, z]) => pr(x, y, z).map(n1).join(',')).join(' ');

type BlockProps = {
  pr: Proj;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0?: number;
  z1: number;
  paint: Paint;
};

/** A box: left wall, right wall, lit top. */
const Block = ({ pr, x0, y0, x1, y1, z0 = 0, z1, paint }: BlockProps) => (
  <>
    <polygon points={pts(pr, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]])} fill={paint.left} />
    <polygon points={pts(pr, [[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]])} fill={paint.right} />
    <polygon points={pts(pr, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])} fill={paint.top} />
  </>
);

/** The shadow a box of height h throws on the ground, down and to the right. */
const Shadow = ({ pr, x0, y0, x1, y1, h }: { pr: Proj; x0: number; y0: number; x1: number; y1: number; h: number }) => {
  const l = h * 0.45;
  return (
    <polygon
      points={pts(pr, [[x0, y1, 0], [x1 + l, y1, 0], [x1 + l, y0, 0], [x1, y0, 0], [x1, y1, 0]])}
      fill={SHADE}
    />
  );
};

type QuadProps = { pr: Proj; at: number; a: number; b: number; z0: number; z1: number; fill: string; opacity?: number | undefined };

/** A flat panel on the left wall (the wall at y = at), from x = a to b. */
const LeftQuad = ({ pr, at, a, b, z0, z1, fill, opacity }: QuadProps) => (
  <polygon points={pts(pr, [[a, at, z0], [b, at, z0], [b, at, z1], [a, at, z1]])} fill={fill} opacity={opacity} />
);

/** A flat panel on the right wall (the wall at x = at), from y = a to b. */
const RightQuad = ({ pr, at, a, b, z0, z1, fill, opacity }: QuadProps) => (
  <polygon points={pts(pr, [[at, a, z0], [at, b, z0], [at, b, z1], [at, a, z1]])} fill={fill} opacity={opacity} />
);

type WindowsProps = {
  pr: Proj;
  wall: 'left' | 'right';
  at: number;
  a: number;
  b: number;
  z0: number;
  z1: number;
  cols: number;
  rows: number;
  /** Fill of the window in column c, row r (r = 0 is the lowest floor). */
  fill: (c: number, r: number) => string;
  opacity?: number | undefined;
};

/** A grid of windows on one wall. */
const Windows = ({ pr, wall, at, a, b, z0, z1, cols, rows, fill, opacity }: WindowsProps) => {
  const cw = (b - a) / cols;
  const rh = (z1 - z0) / rows;
  const Quad = wall === 'left' ? LeftQuad : RightQuad;
  const out: ReactNode[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      out.push(
        <Quad
          key={`${c}-${r}`}
          pr={pr}
          at={at}
          a={a + c * cw + cw * 0.18}
          b={a + (c + 1) * cw - cw * 0.18}
          z0={z0 + r * rh + rh * 0.22}
          z1={z0 + (r + 1) * rh - rh * 0.22}
          fill={fill(c, r)}
          opacity={opacity}
        />
      );
    }
  }
  return <>{out}</>;
};

/** Which windows have the light on: a fixed scatter, never random. */
const lit = (c: number, r: number, seed: number): boolean => (c * 7 + r * 5 + seed * 3 + ((c + seed) * r) % 4) % 5 < 3;

const litOr =
  (seed: number, dark: string) =>
  (c: number, r: number): string =>
    lit(c, r, seed) ? LIT : dark;

const Tree = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <ellipse cx={n1(x + r * 0.6)} cy={n1(y + r * 0.15)} rx={n1(r * 1.1)} ry={n1(r * 0.42)} fill={SHADE} />
    <rect x={n1(x - r * 0.12)} y={n1(y - r * 0.8)} width={n1(r * 0.24)} height={n1(r * 0.9)} fill="var(--trunk)" />
    <circle cx={n1(x)} cy={n1(y - r * 1.45)} r={n1(r)} fill="var(--tree-d)" />
    <circle cx={n1(x - r * 0.26)} cy={n1(y - r * 1.72)} r={n1(r * 0.66)} fill="var(--tree-l)" />
  </g>
);

type Draw = (pr: Proj, u: number) => ReactNode;

// ---------------------------------------------------------------------------
// The eight districts
// ---------------------------------------------------------------------------

/** Office 5 days: a classic block, every floor the same, a flag on top. */
const plaza: Draw = (pr, u) => {
  const flag = pr(7, 7, 36);
  return (
    <>
      <Shadow pr={pr} x0={-13} y0={-13} x1={13} y1={13} h={36} />
      <Block pr={pr} x0={-13} y0={-13} x1={13} y1={13} z1={36} paint={WHITE} />
      <Windows pr={pr} wall="left" at={13} a={-12} b={12} z0={7} z1={35} cols={4} rows={5} fill={litOr(1, 'var(--glass-l)')} />
      <Windows pr={pr} wall="right" at={13} a={12} b={-12} z0={7} z1={35} cols={4} rows={5} fill={litOr(4, 'var(--glass-r)')} opacity={0.85} />
      <LeftQuad pr={pr} at={13} a={-4} b={4} z0={0} z1={6} fill="var(--navy-r)" />
      <LeftQuad pr={pr} at={13} a={-6} b={6} z0={6} z1={7.4} fill="var(--cobalt-l)" />
      <Block pr={pr} x0={-9} y0={-9} x1={-2} y1={-3} z0={36} z1={39.5} paint={STEEL} />
      <line x1={n1(flag[0])} y1={n1(flag[1])} x2={n1(flag[0])} y2={n1(flag[1] - 11 * u)} stroke="var(--navy-r)" strokeWidth={n1(0.9 * u)} />
      <polygon
        points={`${n1(flag[0])},${n1(flag[1] - 11 * u)} ${n1(flag[0] + 7 * u)},${n1(flag[1] - 9 * u)} ${n1(flag[0])},${n1(flag[1] - 6.5 * u)}`}
        fill="var(--cobalt-l)"
      />
    </>
  );
};

/** Legacy code: a long windowless server hall, dusty, with tape reels and an old mast. */
const servers: Draw = (pr, u) => {
  const mast = pr(-9, -4, 18);
  const reelA = pr(-7.5, 10, 10);
  const reelB = pr(-1, 10, 10);
  return (
    <>
      <Shadow pr={pr} x0={-15} y0={-10} x1={15} y1={10} h={18} />
      <Block pr={pr} x0={-15} y0={-10} x1={15} y1={10} z1={18} paint={DUST} />
      <LeftQuad pr={pr} at={10} a={-13} b={5} z0={4} z1={15} fill="var(--dust-r)" />
      <circle cx={n1(reelA[0])} cy={n1(reelA[1])} r={n1(2.9 * u)} fill="var(--dust-t)" stroke="var(--navy-r)" strokeWidth={n1(0.8 * u)} />
      <circle cx={n1(reelB[0])} cy={n1(reelB[1])} r={n1(2.9 * u)} fill="var(--dust-t)" stroke="var(--navy-r)" strokeWidth={n1(0.8 * u)} />
      <circle cx={n1(reelA[0])} cy={n1(reelA[1])} r={n1(0.9 * u)} fill="var(--navy-r)" />
      <circle cx={n1(reelB[0])} cy={n1(reelB[1])} r={n1(0.9 * u)} fill="var(--navy-r)" />
      <LeftQuad pr={pr} at={10} a={8} b={12.5} z0={0} z1={9} fill="var(--navy-r)" />
      <LeftQuad pr={pr} at={10} a={-12} b={-10.6} z0={1.5} z1={2.9} fill="var(--color-great)" />
      <LeftQuad pr={pr} at={10} a={-9.4} b={-8} z0={1.5} z1={2.9} fill={LIT} />
      <LeftQuad pr={pr} at={10} a={-6.8} b={-5.4} z0={1.5} z1={2.9} fill="var(--color-rejected)" />
      {[5, 9, 13].map((z) => (
        <RightQuad key={z} pr={pr} at={15} a={8} b={-8} z0={z} z1={z + 1.6} fill="var(--navy-r)" opacity={0.45} />
      ))}
      <Block pr={pr} x0={2} y0={-7} x1={9} y1={-1} z0={18} z1={21.5} paint={STEEL} />
      <Block pr={pr} x0={3} y0={2} x1={9} y1={7} z0={18} z1={20.5} paint={STEEL} />
      <g stroke="var(--navy-r)" strokeWidth={n1(0.9 * u)} strokeLinecap="round">
        <line x1={n1(mast[0])} y1={n1(mast[1])} x2={n1(mast[0])} y2={n1(mast[1] - 20 * u)} />
        <line x1={n1(mast[0] - 4 * u)} y1={n1(mast[1] - 16 * u)} x2={n1(mast[0] + 4 * u)} y2={n1(mast[1] - 16 * u)} />
        <line x1={n1(mast[0] - 2.8 * u)} y1={n1(mast[1] - 12 * u)} x2={n1(mast[0] + 2.8 * u)} y2={n1(mast[1] - 12 * u)} />
      </g>
      <circle className="city-blink" cx={n1(mast[0])} cy={n1(mast[1] - 20.5 * u)} r={n1(1.3 * u)} fill="var(--color-rejected)" />
    </>
  );
};

/** Lots of meetings: an all-glass block with a wall clock and a row of heads round a table. */
const meetings: Draw = (pr, u) => {
  const clock = pr(0, 13, 23);
  const heads = [-8, -4, 0, 4, 8].map((x) => pr(x, 13, 8.5));
  const lines: ReactNode[] = [];
  for (const x of [-6.5, 0, 6.5]) {
    const a = pr(x, 13, 0);
    const b = pr(x, 13, 33);
    const c = pr(13, x, 0);
    const d = pr(13, x, 33);
    lines.push(<line key={`l${x}`} x1={n1(a[0])} y1={n1(a[1])} x2={n1(b[0])} y2={n1(b[1])} />);
    lines.push(<line key={`r${x}`} x1={n1(c[0])} y1={n1(c[1])} x2={n1(d[0])} y2={n1(d[1])} />);
  }
  for (const z of [11, 22]) {
    const a = pr(-13, 13, z);
    const b = pr(13, 13, z);
    const c = pr(13, -13, z);
    lines.push(<polyline key={`z${z}`} points={`${n1(a[0])},${n1(a[1])} ${n1(b[0])},${n1(b[1])} ${n1(c[0])},${n1(c[1])}`} fill="none" />);
  }
  return (
    <>
      <Shadow pr={pr} x0={-13} y0={-13} x1={13} y1={13} h={33} />
      <Block pr={pr} x0={-13} y0={-13} x1={13} y1={13} z1={33} paint={GLASS} />
      <LeftQuad pr={pr} at={13} a={-11} b={11} z0={4.5} z1={6.3} fill="var(--navy-r)" opacity={0.75} />
      {heads.map((h, i) => (
        <circle key={i} cx={n1(h[0])} cy={n1(h[1])} r={n1(1.7 * u)} fill="var(--navy-r)" opacity={0.75} />
      ))}
      <g stroke="var(--white-t)" strokeWidth={n1(0.9 * u)} opacity={0.9}>
        {lines}
      </g>
      <Block pr={pr} x0={-13.6} y0={-13.6} x1={13.6} y1={13.6} z0={33} z1={34.6} paint={WHITE} />
      <circle cx={n1(clock[0])} cy={n1(clock[1])} r={n1(5.2 * u)} fill="var(--white-t)" stroke="var(--navy-r)" strokeWidth={n1(1.1 * u)} />
      <path
        d={`M${n1(clock[0])} ${n1(clock[1] - 3.4 * u)}V${n1(clock[1])}L${n1(clock[0] + 2.6 * u)} ${n1(clock[1] + 1.2 * u)}`}
        fill="none"
        stroke="var(--navy-r)"
        strokeWidth={n1(1.1 * u)}
        strokeLinecap="round"
      />
    </>
  );
};

/** Fast-paced startup: a garage with the door half up and a rocket on the roof. */
const garage: Draw = (pr, u) => {
  const pad = pr(4, -3, 16);
  const x = pad[0];
  const y = pad[1];
  return (
    <>
      <Shadow pr={pr} x0={-14} y0={-12} x1={14} y1={12} h={16} />
      <Block pr={pr} x0={-14} y0={-12} x1={14} y1={12} z1={16} paint={{ top: COBALT.top, left: WHITE.left, right: WHITE.right }} />
      <LeftQuad pr={pr} at={12} a={-14} b={14} z0={13.4} z1={16} fill="var(--cobalt-l)" />
      <RightQuad pr={pr} at={14} a={12} b={-12} z0={13.4} z1={16} fill="var(--cobalt-r)" />
      <LeftQuad pr={pr} at={12} a={-11} b={6} z0={0} z1={11} fill={LIT} />
      <LeftQuad pr={pr} at={12} a={-11} b={6} z0={4} z1={11} fill="var(--steel-t)" />
      {[6, 8.4].map((z) => (
        <LeftQuad key={z} pr={pr} at={12} a={-11} b={6} z0={z} z1={z + 0.8} fill="var(--steel-r)" />
      ))}
      <LeftQuad pr={pr} at={12} a={8.5} b={12} z0={0} z1={8} fill="var(--navy-l)" />
      <RightQuad pr={pr} at={14} a={7} b={1} z0={5} z1={10} fill="var(--glass-r)" />
      <ellipse cx={n1(x)} cy={n1(y)} rx={n1(5 * u)} ry={n1(2 * u)} fill="var(--navy-r)" opacity={0.35} />
      <polygon points={`${n1(x - 2 * u)},${n1(y - 2.5 * u)} ${n1(x)},${n1(y + 3 * u)} ${n1(x + 2 * u)},${n1(y - 2.5 * u)}`} fill={LIT} />
      <polygon points={`${n1(x - 3 * u)},${n1(y - 7 * u)} ${n1(x - 5.6 * u)},${n1(y - 1.5 * u)} ${n1(x - 2.4 * u)},${n1(y - 3 * u)}`} fill="var(--cobalt-l)" />
      <polygon points={`${n1(x + 3 * u)},${n1(y - 7 * u)} ${n1(x + 5.6 * u)},${n1(y - 1.5 * u)} ${n1(x + 2.4 * u)},${n1(y - 3 * u)}`} fill="var(--cobalt-r)" />
      <path
        d={`M${n1(x - 3 * u)} ${n1(y - 2.5 * u)}V${n1(y - 11 * u)}Q${n1(x)} ${n1(y - 19 * u)} ${n1(x + 3 * u)} ${n1(y - 11 * u)}V${n1(y - 2.5 * u)}Z`}
        fill="var(--white-t)"
        stroke="var(--navy-r)"
        strokeWidth={n1(0.8 * u)}
      />
      <path
        d={`M${n1(x - 2.5 * u)} ${n1(y - 12.4 * u)}Q${n1(x)} ${n1(y - 19 * u)} ${n1(x + 2.5 * u)} ${n1(y - 12.4 * u)}Z`}
        fill="var(--color-rejected)"
      />
      <circle cx={n1(x)} cy={n1(y - 8.6 * u)} r={n1(1.4 * u)} fill="var(--cobalt-l)" />
    </>
  );
};

/** Fully remote: a house in the suburbs with a lawn, a tree and wifi coming off the roof. */
const suburb: Draw = (pr, u) => {
  const tree = pr(-12, 12, 0);
  const wifi = pr(2, -2, 24);
  return (
    <>
      <polygon points={pts(pr, [[-17, -15, 0], [17, -15, 0], [17, 15, 0], [-17, 15, 0]])} fill="var(--lawn)" />
      <Shadow pr={pr} x0={-10} y0={-8} x1={10} y1={8} h={16} />
      <Block pr={pr} x0={-10} y0={-8} x1={10} y1={8} z1={12} paint={WHITE} />
      <polygon points={pts(pr, [[-11.5, -9.5, 11.4], [11.5, -9.5, 11.4], [11.5, 0, 21], [-11.5, 0, 21]])} fill="var(--cobalt-t)" />
      <polygon points={pts(pr, [[10, -8, 12], [10, 8, 12], [10, 0, 20.5]])} fill="var(--white-r)" />
      <Block pr={pr} x0={-6} y0={-5} x1={-3} y1={-2} z0={15} z1={24.5} paint={DUST} />
      <polygon points={pts(pr, [[-11.5, 9.5, 11.4], [11.5, 9.5, 11.4], [11.5, 0, 21], [-11.5, 0, 21]])} fill="var(--cobalt-l)" />
      <LeftQuad pr={pr} at={8} a={-2} b={2} z0={0} z1={7.5} fill={LIT} />
      <LeftQuad pr={pr} at={8} a={4.5} b={8.5} z0={3.5} z1={8.5} fill="var(--glass-l)" />
      <LeftQuad pr={pr} at={8} a={-8.5} b={-4.5} z0={3.5} z1={8.5} fill="var(--glass-l)" />
      <RightQuad pr={pr} at={10} a={3} b={-3} z0={3.5} z1={8.5} fill="var(--glass-r)" />
      <g fill="none" stroke="var(--cobalt-l)" strokeWidth={n1(1.3 * u)} strokeLinecap="round">
        {[3.2, 6.2, 9.2].map((r) => (
          <path
            key={r}
            d={`M${n1(wifi[0] - r * 0.74 * u)} ${n1(wifi[1] - r * 0.68 * u)}A${n1(r * u)} ${n1(r * u)} 0 0 1 ${n1(wifi[0] + r * 0.74 * u)} ${n1(wifi[1] - r * 0.68 * u)}`}
          />
        ))}
      </g>
      <circle cx={n1(wifi[0])} cy={n1(wifi[1])} r={n1(1.4 * u)} fill="var(--cobalt-l)" />
      <Tree x={tree[0]} y={tree[1]} r={4.6 * u} />
    </>
  );
};

/** AI-first: a dark plant with a glowing band, a spark on the wall and two stacks puffing. */
const factory: Draw = (pr, u) => {
  const star = pr(-1, 12, 7.5);
  const sx = star[0];
  const sy = star[1];
  const r = 5.2 * u;
  const q = 1.3 * u;
  const stack = (x: number, y: number, h: number) => {
    const base = pr(x, y, 22);
    const rx = 3.4 * u;
    const ry = 1.5 * u;
    const top = base[1] - h * u;
    return (
      <g key={`${x}`}>
        <rect x={n1(base[0] - rx)} y={n1(top)} width={n1(rx * 2)} height={n1(h * u)} fill="var(--steel-l)" />
        <rect x={n1(base[0])} y={n1(top)} width={n1(rx)} height={n1(h * u)} fill="var(--steel-r)" />
        <ellipse cx={n1(base[0])} cy={n1(base[1])} rx={n1(rx)} ry={n1(ry)} fill="var(--steel-r)" />
        <rect x={n1(base[0] - rx)} y={n1(top + 3 * u)} width={n1(rx * 2)} height={n1(2 * u)} fill="var(--cobalt-t)" />
        <ellipse cx={n1(base[0])} cy={n1(top)} rx={n1(rx)} ry={n1(ry)} fill="var(--steel-t)" />
        <ellipse cx={n1(base[0])} cy={n1(top)} rx={n1(rx * 0.6)} ry={n1(ry * 0.6)} fill="var(--navy-r)" />
        <g className="city-puff" fill="var(--white-t)">
          <circle cx={n1(base[0] + 1.5 * u)} cy={n1(top - 4 * u)} r={n1(2.6 * u)} opacity={0.95} />
          <circle cx={n1(base[0] + 4.5 * u)} cy={n1(top - 8 * u)} r={n1(3.4 * u)} opacity={0.8} />
        </g>
      </g>
    );
  };
  return (
    <>
      <Shadow pr={pr} x0={-14} y0={-12} x1={14} y1={12} h={22} />
      <Block pr={pr} x0={-14} y0={-12} x1={14} y1={12} z1={22} paint={NAVY} />
      <LeftQuad pr={pr} at={12} a={-14} b={14} z0={15.5} z1={18.5} fill="var(--cobalt-t)" />
      <RightQuad pr={pr} at={14} a={12} b={-12} z0={15.5} z1={18.5} fill="var(--cobalt-l)" />
      <Windows pr={pr} wall="right" at={14} a={11} b={-11} z0={3} z1={13} cols={4} rows={2} fill={litOr(2, 'var(--win-dark)')} opacity={0.9} />
      <polygon
        points={`${n1(sx)},${n1(sy - r)} ${n1(sx + q)},${n1(sy - q)} ${n1(sx + r)},${n1(sy)} ${n1(sx + q)},${n1(sy + q)} ${n1(sx)},${n1(sy + r)} ${n1(sx - q)},${n1(sy + q)} ${n1(sx - r)},${n1(sy)} ${n1(sx - q)},${n1(sy - q)}`}
        fill={LIT}
      />
      <polygon
        points={`${n1(sx + 6.4 * u)},${n1(sy - 5.6 * u)} ${n1(sx + 7 * u)},${n1(sy - 4.2 * u)} ${n1(sx + 8.4 * u)},${n1(sy - 3.6 * u)} ${n1(sx + 7 * u)},${n1(sy - 3 * u)} ${n1(sx + 6.4 * u)},${n1(sy - 1.6 * u)} ${n1(sx + 5.8 * u)},${n1(sy - 3 * u)} ${n1(sx + 4.4 * u)},${n1(sy - 3.6 * u)} ${n1(sx + 5.8 * u)},${n1(sy - 4.2 * u)}`}
        fill={LIT}
      />
      {stack(-6, -5, 15)}
      {stack(4, -3, 11)}
    </>
  );
};

/** On-call: a station with a red bay door and a siren tower that never sleeps. */
const station: Draw = (pr, u) => {
  const lamp = pr(-8, -8, 37);
  return (
    <>
      <Shadow pr={pr} x0={-12} y0={-12} x1={12} y1={12} h={22} />
      <Block pr={pr} x0={-12} y0={-12} x1={12} y1={12} z1={20} paint={WHITE} />
      <LeftQuad pr={pr} at={12} a={-12} b={12} z0={16.4} z1={20} fill="var(--color-rejected)" />
      <RightQuad pr={pr} at={12} a={12} b={-12} z0={16.4} z1={20} fill="var(--red-r)" />
      <LeftQuad pr={pr} at={12} a={-9} b={5} z0={0} z1={12.5} fill="var(--color-rejected)" />
      {[3.4, 6.6, 9.8].map((z) => (
        <LeftQuad key={z} pr={pr} at={12} a={-9} b={5} z0={z} z1={z + 0.8} fill="var(--white-t)" opacity={0.7} />
      ))}
      <LeftQuad pr={pr} at={12} a={7} b={10.5} z0={0} z1={8} fill="var(--navy-l)" />
      <Windows pr={pr} wall="right" at={12} a={10} b={-10} z0={4} z1={14} cols={3} rows={1} fill={litOr(3, 'var(--glass-r)')} />
      <Block pr={pr} x0={-12} y0={-12} x1={-4} y1={-4} z0={20} z1={36} paint={WHITE} />
      <LeftQuad pr={pr} at={-4} a={-10} b={-6} z0={25} z1={31} fill={LIT} />
      <RightQuad pr={pr} at={-4} a={-6} b={-10} z0={25} z1={31} fill="var(--glass-r)" />
      <circle className="city-beacon" cx={n1(lamp[0])} cy={n1(lamp[1] - 1.5 * u)} r={n1(7.5 * u)} fill="var(--color-rejected)" opacity={0.22} />
      <rect x={n1(lamp[0] - 2.4 * u)} y={n1(lamp[1] - 0.2 * u)} width={n1(4.8 * u)} height={n1(1.6 * u)} fill="var(--navy-r)" />
      <path
        d={`M${n1(lamp[0] - 2.2 * u)} ${n1(lamp[1])}A${n1(2.2 * u)} ${n1(2.6 * u)} 0 0 1 ${n1(lamp[0] + 2.2 * u)} ${n1(lamp[1])}Z`}
        fill="var(--color-rejected)"
      />
    </>
  );
};

/** Client-facing: a call centre with ribbon windows, a dish and a speech bubble on the roof. */
const callcentre: Draw = (pr, u) => {
  const pole = pr(-5, -3, 24);
  const dish = pr(8, -5, 24);
  const bx = pole[0];
  const by = pole[1] - 9 * u;
  return (
    <>
      <Shadow pr={pr} x0={-15} y0={-11} x1={15} y1={11} h={24} />
      <Block pr={pr} x0={-15} y0={-11} x1={15} y1={11} z1={24} paint={COBALT} />
      {[5, 13].map((z) => (
        <g key={z}>
          <LeftQuad pr={pr} at={11} a={-13} b={13} z0={z} z1={z + 5} fill="var(--glass-t)" />
          <RightQuad pr={pr} at={15} a={9} b={-9} z0={z} z1={z + 5} fill="var(--glass-l)" />
        </g>
      ))}
      <Windows pr={pr} wall="left" at={11} a={-13} b={13} z0={13} z1={18} cols={6} rows={1} fill={(c) => (c % 3 === 1 ? LIT : 'var(--glass-t)')} />
      <LeftQuad pr={pr} at={11} a={-3} b={3} z0={0} z1={6.5} fill="var(--navy-r)" />
      <line x1={n1(dish[0])} y1={n1(dish[1])} x2={n1(dish[0])} y2={n1(dish[1] - 4 * u)} stroke="var(--navy-r)" strokeWidth={n1(1 * u)} />
      <ellipse
        cx={n1(dish[0])}
        cy={n1(dish[1] - 5.5 * u)}
        rx={n1(4.4 * u)}
        ry={n1(2.4 * u)}
        fill="var(--white-t)"
        stroke="var(--navy-r)"
        strokeWidth={n1(0.8 * u)}
        transform={`rotate(-28 ${n1(dish[0])} ${n1(dish[1] - 5.5 * u)})`}
      />
      <line x1={n1(pole[0])} y1={n1(pole[1])} x2={n1(pole[0])} y2={n1(by + 4 * u)} stroke="var(--navy-r)" strokeWidth={n1(1 * u)} />
      <path
        d={`M${n1(bx - 9 * u)} ${n1(by - 8 * u)}h${n1(18 * u)}a${n1(2 * u)} ${n1(2 * u)} 0 0 1 ${n1(2 * u)} ${n1(2 * u)}v${n1(7 * u)}a${n1(2 * u)} ${n1(2 * u)} 0 0 1 ${n1(-2 * u)} ${n1(2 * u)}h${n1(-10 * u)}l${n1(-4 * u)} ${n1(3.4 * u)}v${n1(-3.4 * u)}h${n1(-4 * u)}a${n1(2 * u)} ${n1(2 * u)} 0 0 1 ${n1(-2 * u)} ${n1(-2 * u)}v${n1(-7 * u)}a${n1(2 * u)} ${n1(2 * u)} 0 0 1 ${n1(2 * u)} ${n1(-2 * u)}z`}
        fill="var(--white-t)"
        stroke="var(--navy-r)"
        strokeWidth={n1(0.9 * u)}
        strokeLinejoin="round"
      />
      {[-5, 0, 5].map((dx) => (
        <circle key={dx} cx={n1(bx + dx * u)} cy={n1(by - 2.5 * u)} r={n1(1.5 * u)} fill="var(--cobalt-l)" />
      ))}
    </>
  );
};

const DRAW: Record<DistrictId, Draw> = {
  plaza,
  servers,
  meetings,
  garage,
  suburb,
  factory,
  station,
  callcentre,
};

// ---------------------------------------------------------------------------
// Buildings that carry a post without being a landmark, and the scenery
// ---------------------------------------------------------------------------

const GOLD: Paint = { top: 'var(--gold-t)', left: 'var(--gold-l)', right: 'var(--gold-r)' };
const PAINTS: Paint[] = [WHITE, STEEL, NAVY, COBALT, WHITE, GLASS, NAVY];

const paintOf = (n: number): Paint => PAINTS[n % PAINTS.length] ?? WHITE;
const darkOf = (paint: Paint, wall: 'left' | 'right'): string =>
  paint === NAVY ? 'var(--win-dark)' : paint === GLASS ? 'var(--white-t)' : wall === 'left' ? 'var(--glass-l)' : 'var(--glass-r)';

/**
 * Window lights of a block: a navy block glows at night-shift strength, a
 * pale one shows glass with the odd lamp on, so the only gold building in
 * town is the Big Tech tower.
 */
const windowsOf =
  (paint: Paint, seed: number, wall: 'left' | 'right') =>
  (c: number, r: number): string => {
    const on = lit(c, r, seed) && (paint === NAVY || (c * 3 + r * 5 + seed) % 4 === 0);
    return on ? LIT : darkOf(paint, wall);
  };

type BoxProps = {
  pr: Proj;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0?: number;
  z1: number;
  paint: Paint;
  seed: number;
  /** Rows of windows; 0 for a blank wall. */
  rows: number;
  cols?: number;
};

/** A box with a grid of windows on both walls in view. */
const WindowBox = ({ pr, x0, y0, x1, y1, z0 = 0, z1, paint, seed, rows, cols = 3 }: BoxProps) => (
  <>
    <Block pr={pr} x0={x0} y0={y0} x1={x1} y1={y1} z0={z0} z1={z1} paint={paint} />
    {rows > 0 && (
      <>
        <Windows pr={pr} wall="left" at={y1} a={x0 + 1} b={x1 - 1} z0={z0 + 2} z1={z1 - 1.5} cols={cols} rows={rows} fill={windowsOf(paint, seed, 'left')} />
        <Windows pr={pr} wall="right" at={x1} a={y1 - 1} b={y0 + 1} z0={z0 + 2} z1={z1 - 1.5} cols={cols} rows={rows} fill={windowsOf(paint, seed + 3, 'right')} opacity={0.85} />
      </>
    )}
  </>
);

const floors = (h: number): number => Math.max(1, Math.floor((h - 3) / 6.5));

/** A plain office block whose flat roof carries a post: a rim and a landing mark. */
const office = (pr: Proj, u: number, seed: number): ReactNode => {
  const paint = [WHITE, STEEL, COBALT, WHITE, GLASS, STEEL, WHITE][seed % 7] ?? WHITE;
  const pad = pr(0, 0, OFFICE_ROOF + 1.4);
  return (
    <>
      <Shadow pr={pr} x0={-13} y0={-13} x1={13} y1={13} h={OFFICE_ROOF} />
      <WindowBox pr={pr} x0={-13} y0={-13} x1={13} y1={13} z1={OFFICE_ROOF} paint={paint} seed={seed} rows={3} cols={4} />
      <LeftQuad pr={pr} at={13} a={-3.5} b={3.5} z0={0} z1={6} fill="var(--navy-r)" />
      <Block pr={pr} x0={-13.6} y0={-13.6} x1={13.6} y1={13.6} z0={OFFICE_ROOF} z1={OFFICE_ROOF + 1.4} paint={NAVY} />
      <ellipse cx={n1(pad[0])} cy={n1(pad[1])} rx={n1(8 * u)} ry={n1(3.6 * u)} fill="none" stroke="var(--white-t)" strokeWidth={n1(1.2 * u)} opacity={0.8} />
    </>
  );
};

/** The golden Big Tech tower: a stepped crown, gold glass, a mast. */
const bigTech = (pr: Proj, u: number): ReactNode => {
  const tip = pr(0, 0, BIG_ROOF);
  return (
    <>
      <Shadow pr={pr} x0={-14} y0={-14} x1={14} y1={14} h={BIG_ROOF} />
      <Block pr={pr} x0={-14} y0={-14} x1={14} y1={14} z1={7} paint={WHITE} />
      <LeftQuad pr={pr} at={14} a={-4} b={4} z0={0} z1={6} fill={LIT} />
      <Block pr={pr} x0={-12} y0={-12} x1={12} y1={12} z0={7} z1={46} paint={GOLD} />
      <Windows pr={pr} wall="left" at={12} a={-11} b={11} z0={9} z1={45} cols={4} rows={6} fill={(c, r) => (lit(c, r, 1) ? 'var(--white-t)' : 'var(--gold-d)')} />
      <Windows pr={pr} wall="right" at={12} a={11} b={-11} z0={9} z1={45} cols={4} rows={6} fill={(c, r) => (lit(c, r, 4) ? 'var(--gold-t)' : 'var(--gold-d)')} opacity={0.9} />
      <Block pr={pr} x0={-12.6} y0={-12.6} x1={12.6} y1={12.6} z0={46} z1={48} paint={WHITE} />
      <Block pr={pr} x0={-9} y0={-9} x1={9} y1={9} z0={48} z1={55} paint={GOLD} />
      <Block pr={pr} x0={-5.5} y0={-5.5} x1={5.5} y1={5.5} z0={55} z1={BIG_ROOF} paint={GOLD} />
      <line x1={n1(tip[0])} y1={n1(tip[1])} x2={n1(tip[0])} y2={n1(tip[1] - 9 * u)} stroke="var(--gold-r)" strokeWidth={n1(1.2 * u)} strokeLinecap="round" />
    </>
  );
};

type Scenery = Extract<LotKind, { kind: 'scenery' }>;

/** One lot of scenery: a building (or two) of one of eight shapes. */
const scenery = (pr: Proj, u: number, k: Scenery): ReactNode => {
  const h = k.height;
  const paint = paintOf(k.paint);
  const other = paintOf(k.paint + 2);
  switch (k.shape) {
    case 'slab': {
      const d = k.seed % 2 === 0 ? 12 : 9;
      return (
        <>
          <Shadow pr={pr} x0={-13} y0={-d} x1={13} y1={d} h={h} />
          <WindowBox pr={pr} x0={-13} y0={-d} x1={13} y1={d} z1={h} paint={paint} seed={k.seed} rows={floors(h)} cols={4} />
          <Block pr={pr} x0={-8} y0={-d + 2} x1={-2} y1={-d + 7} z0={h} z1={h + 3} paint={STEEL} />
        </>
      );
    }
    case 'stepped': {
      const mid = h * 0.6;
      return (
        <>
          <Shadow pr={pr} x0={-13} y0={-13} x1={13} y1={13} h={h * 0.8} />
          <WindowBox pr={pr} x0={-13} y0={-13} x1={13} y1={13} z1={mid} paint={paint} seed={k.seed} rows={floors(mid)} cols={4} />
          <WindowBox pr={pr} x0={-8.5} y0={-8.5} x1={8.5} y1={8.5} z0={mid} z1={h} paint={other} seed={k.seed + 1} rows={floors(h - mid)} />
        </>
      );
    }
    case 'twin':
      return (
        <>
          <Shadow pr={pr} x0={-13} y0={-9} x1={-2} y1={9} h={h} />
          <WindowBox pr={pr} x0={-13} y0={-9} x1={-2} y1={9} z1={h} paint={paint} seed={k.seed} rows={floors(h)} cols={2} />
          <Shadow pr={pr} x0={3} y0={-9} x1={13} y1={9} h={h * 0.7} />
          <WindowBox pr={pr} x0={3} y0={-9} x1={13} y1={9} z1={h * 0.7} paint={other} seed={k.seed + 2} rows={floors(h * 0.7)} cols={2} />
        </>
      );
    case 'glass': {
      const lines: ReactNode[] = [];
      for (const x of [-6, 0, 6]) {
        const a = pr(x, 12, 0);
        const b = pr(x, 12, h);
        const c = pr(12, x, 0);
        const d = pr(12, x, h);
        lines.push(<line key={`l${x}`} x1={n1(a[0])} y1={n1(a[1])} x2={n1(b[0])} y2={n1(b[1])} />);
        lines.push(<line key={`r${x}`} x1={n1(c[0])} y1={n1(c[1])} x2={n1(d[0])} y2={n1(d[1])} />);
      }
      for (let z = 8; z < h - 2; z += 8) {
        const a = pr(-12, 12, z);
        const b = pr(12, 12, z);
        const c = pr(12, -12, z);
        lines.push(<polyline key={`z${z}`} points={`${n1(a[0])},${n1(a[1])} ${n1(b[0])},${n1(b[1])} ${n1(c[0])},${n1(c[1])}`} fill="none" />);
      }
      return (
        <>
          <Shadow pr={pr} x0={-12} y0={-12} x1={12} y1={12} h={h} />
          <Block pr={pr} x0={-12} y0={-12} x1={12} y1={12} z1={h} paint={GLASS} />
          <g stroke="var(--white-t)" strokeWidth={n1(0.8 * u)} opacity={0.9}>
            {lines}
          </g>
          <Block pr={pr} x0={-12.6} y0={-12.6} x1={12.6} y1={12.6} z0={h} z1={h + 1.4} paint={k.seed % 2 === 0 ? WHITE : COBALT} />
        </>
      );
    }
    case 'low':
      return (
        <>
          <Shadow pr={pr} x0={-14} y0={-12} x1={14} y1={12} h={h} />
          <Block pr={pr} x0={-14} y0={-12} x1={14} y1={12} z1={h} paint={{ top: other.top, left: WHITE.left, right: WHITE.right }} />
          <LeftQuad pr={pr} at={12} a={-14} b={14} z0={h - 2.4} z1={h} fill={other.left} />
          <RightQuad pr={pr} at={14} a={12} b={-12} z0={h - 2.4} z1={h} fill={other.right} />
          <LeftQuad pr={pr} at={12} a={-11} b={-3} z0={1.5} z1={h - 4} fill="var(--glass-l)" />
          <LeftQuad pr={pr} at={12} a={2} b={6} z0={0} z1={h - 4} fill="var(--navy-l)" />
          <RightQuad pr={pr} at={14} a={8} b={-8} z0={2} z1={h - 4} fill="var(--glass-r)" />
          <Block pr={pr} x0={-9} y0={-8} x1={-3} y1={-3} z0={h} z1={h + 3} paint={STEEL} />
        </>
      );
    case 'silo': {
      const tank = (x: number, y: number, r: number, hh: number) => {
        const base = pr(x, y, 0);
        const rx = r * u;
        const ry = r * 0.45 * u;
        const top = base[1] - hh * u;
        return (
          <g key={`${x}`}>
            <ellipse cx={n1(base[0] + rx * 0.5)} cy={n1(base[1] + ry * 0.3)} rx={n1(rx * 1.3)} ry={n1(ry * 1.1)} fill={SHADE} />
            <rect x={n1(base[0] - rx)} y={n1(top)} width={n1(rx * 2)} height={n1(hh * u)} fill={paint.left} />
            <rect x={n1(base[0])} y={n1(top)} width={n1(rx)} height={n1(hh * u)} fill={paint.right} />
            <ellipse cx={n1(base[0])} cy={n1(base[1])} rx={n1(rx)} ry={n1(ry)} fill={paint.right} />
            <rect x={n1(base[0] - rx)} y={n1(top + 3 * u)} width={n1(rx * 2)} height={n1(1.8 * u)} fill="var(--cobalt-l)" />
            <ellipse cx={n1(base[0])} cy={n1(top)} rx={n1(rx)} ry={n1(ry)} fill={paint.top} />
          </g>
        );
      };
      return (
        <>
          {tank(-6, -4, 7, h)}
          {tank(6, 4, 6, h * 0.75)}
        </>
      );
    }
    case 'ell':
      return (
        <>
          <Shadow pr={pr} x0={-13} y0={-13} x1={13} y1={-1} h={h} />
          <WindowBox pr={pr} x0={-13} y0={-13} x1={13} y1={-1} z1={h} paint={paint} seed={k.seed} rows={floors(h)} cols={4} />
          <Shadow pr={pr} x0={1} y0={-1} x1={13} y1={13} h={h * 0.6} />
          <WindowBox pr={pr} x0={1} y0={-1} x1={13} y1={13} z1={h * 0.6} paint={other} seed={k.seed + 1} rows={floors(h * 0.6)} cols={2} />
        </>
      );
    case 'spire': {
      const tip = pr(0, 0, h + 5);
      return (
        <>
          <Shadow pr={pr} x0={-10} y0={-10} x1={10} y1={10} h={h * 0.8} />
          <WindowBox pr={pr} x0={-10} y0={-10} x1={10} y1={10} z1={h} paint={paint} seed={k.seed} rows={floors(h)} />
          <Block pr={pr} x0={-6} y0={-6} x1={6} y1={6} z0={h} z1={h + 5} paint={other} />
          <line x1={n1(tip[0])} y1={n1(tip[1])} x2={n1(tip[0])} y2={n1(tip[1] - 8 * u)} stroke="var(--navy-r)" strokeWidth={n1(1 * u)} strokeLinecap="round" />
        </>
      );
    }
  }
};

// ---------------------------------------------------------------------------
// The agency tower
// ---------------------------------------------------------------------------

/** How far below the top edge the tower's roof sits, in slip units. */
const TOWER_TOP = 30;

const Tower = ({ g }: { g: CityGeometry }) => {
  const pr = projAt(g, g.cx, g.cy);
  const u = g.unit;
  // The roof is always near the top edge of the picture, in the clouds.
  const h = Math.max(60, (g.cy - TOWER_TOP * g.slip) / u);
  const shaft = h - 30;
  const rows = Math.max(3, Math.floor((shaft - 12) / 8.5));
  const tip = pr(0, 0, h);
  return (
    <g>
      <Shadow pr={pr} x0={-18} y0={-18} x1={18} y1={18} h={70} />
      <Block pr={pr} x0={-18} y0={-18} x1={18} y1={18} z1={9} paint={WHITE} />
      <LeftQuad pr={pr} at={18} a={-15} b={15} z0={1} z1={7} fill="var(--glass-l)" />
      <LeftQuad pr={pr} at={18} a={-4} b={4} z0={0} z1={7.5} fill={LIT} />
      <RightQuad pr={pr} at={18} a={15} b={-15} z0={1} z1={7} fill="var(--glass-r)" />
      <Block pr={pr} x0={-15.5} y0={-15.5} x1={15.5} y1={15.5} z0={9} z1={shaft} paint={NAVY} />
      <Windows pr={pr} wall="left" at={15.5} a={-14} b={14} z0={12} z1={shaft - 1} cols={4} rows={rows} fill={litOr(0, 'var(--win-dark)')} />
      <Windows pr={pr} wall="right" at={15.5} a={14} b={-14} z0={12} z1={shaft - 1} cols={4} rows={rows} fill={litOr(2, 'var(--win-dark)')} opacity={0.78} />
      <Block pr={pr} x0={-16.2} y0={-16.2} x1={16.2} y1={16.2} z0={shaft} z1={shaft + 3} paint={{ top: LIT, left: LIT, right: 'var(--lit-r)' }} />
      <Block pr={pr} x0={-12} y0={-12} x1={12} y1={12} z0={shaft + 3} z1={h - 7} paint={COBALT} />
      <Windows pr={pr} wall="left" at={12} a={-11} b={11} z0={shaft + 5} z1={h - 9} cols={3} rows={2} fill={() => LIT} />
      <Windows pr={pr} wall="right" at={12} a={11} b={-11} z0={shaft + 5} z1={h - 9} cols={3} rows={2} fill={() => 'var(--glass-t)'} />
      <Block pr={pr} x0={-7} y0={-7} x1={7} y1={7} z0={h - 7} z1={h} paint={NAVY} />
      <line x1={n1(tip[0])} y1={n1(tip[1])} x2={n1(tip[0])} y2={n1(tip[1] - 13 * u)} stroke="var(--navy-r)" strokeWidth={n1(1.3 * u)} strokeLinecap="round" />
      <circle className="city-blink" cx={n1(tip[0])} cy={n1(tip[1] - 13 * u)} r={n1(1.7 * u)} fill="var(--color-rejected)" />
      <ellipse className="city-halo" cx={n1(tip[0])} cy={n1(tip[1] - 6.5 * u)} rx={n1(10 * u)} ry={n1(3.2 * u)} fill="none" stroke={LIT} strokeWidth={n1(1.8 * u)} />
    </g>
  );
};

// ---------------------------------------------------------------------------
// Ground: lots, streets, the parks
// ---------------------------------------------------------------------------

/** Half a lot's pavement, in lots: the rest is street. */
const PAD = 0.4;

const corners = (g: CityGeometry, lot: Lot, dy: number, half = PAD): string =>
  [
    [lot.i - half, lot.j - half],
    [lot.i + half, lot.j - half],
    [lot.i + half, lot.j + half],
    [lot.i - half, lot.j + half],
  ]
    .map(([a, b]) => {
      const p = project(g, { x: a ?? 0, y: b ?? 0 });
      return `${n1(p.x)},${n1(p.y + dy)}`;
    })
    .join(' ');

/** Park trees, in lots from the park's centre, back to front: [x, y, size]. */
const PARK_TREES: [number, number, number][] = [
  [-0.3, -0.3, 4.6],
  [0.04, -0.34, 3.8],
  [-0.34, 0.04, 4],
  [0.3, -0.08, 4.2],
  [-0.08, 0.3, 4.4],
  [0.32, 0.24, 3.8],
];

const SQUARE_TREES: [number, number, number][] = [
  [-0.3, 0.3, 3.8],
  [0.3, -0.3, 3.8],
];

/** A few cars on the streets: [world x, world y, runs along x?, paint]. */
const YELLOW: Paint = { top: 'var(--lit)', left: 'var(--lit-r)', right: 'var(--lit-r)' };
const CARS: [number, number, boolean, Paint][] = [
  [0.5, -0.22, false, YELLOW],
  [-0.2, 0.5, true, WHITE],
  [0.3, 1.5, true, COBALT],
  [-0.5, -0.9, false, WHITE],
  [1.5, 0.75, false, COBALT],
  [-0.75, -1.5, true, YELLOW],
  [-1.5, 0.3, false, WHITE],
  [0.8, -1.5, true, COBALT],
  [2.5, 1.2, false, YELLOW],
  [-1.2, 2.5, true, WHITE],
  [2.2, -0.5, true, WHITE],
  [-2.5, -0.3, false, COBALT],
];

export const CityGround = memo(function CityGround({ g }: { g: CityGeometry }) {
  const u = g.unit;
  const lots = visibleLots(g);
  const span = lots.reduce((m, l) => Math.max(m, Math.abs(l.i), Math.abs(l.j)), 1) + 1;
  const lines: ReactNode[] = [];
  for (let n = -span; n < span; n++) {
    const a = project(g, { x: n + 0.5, y: -span });
    const b = project(g, { x: n + 0.5, y: span });
    const c = project(g, { x: -span, y: n + 0.5 });
    const d = project(g, { x: span, y: n + 0.5 });
    lines.push(
      <line key={`x${n}`} x1={n1(a.x)} y1={n1(a.y)} x2={n1(b.x)} y2={n1(b.y)} />,
      <line key={`y${n}`} x1={n1(c.x)} y1={n1(c.y)} x2={n1(d.x)} y2={n1(d.y)} />
    );
  }
  return (
    <g>
      <rect width={g.w} height={g.h} fill="var(--asphalt)" />
      <g stroke="var(--white-t)" strokeWidth={n1(0.9 * u)} strokeDasharray={`${n1(3.5 * u)} ${n1(4.5 * u)}`} opacity={0.5}>
        {lines}
      </g>
      {lots.map((lot) => {
        const k = lotKind(lot).kind;
        const green = k === 'park';
        const at = lotPoint(g, lot);
        return (
          <g key={`${lot.i},${lot.j}`}>
            <polygon points={corners(g, lot, 2.4 * u)} fill={green ? 'var(--lawn-d)' : 'var(--curb)'} />
            <polygon points={corners(g, lot, 0)} fill={green ? 'var(--lawn)' : k === 'square' || k === 'tower' ? 'var(--pad-light)' : 'var(--pad)'} />
            {!green && k !== 'square' && k !== 'tower' && <polygon points={corners(g, lot, 0, PAD - 0.06)} fill="var(--lot)" />}
            {green && (
              <>
                {lot.i === 1 && lot.j === 1 && (
                  <ellipse cx={n1(at.x + g.kx * 0.1)} cy={n1(at.y + g.ky * 0.1)} rx={n1(g.kx * 0.2)} ry={n1(g.ky * 0.2)} fill="var(--water)" stroke="var(--pad-light)" strokeWidth={n1(1.2 * u)} />
                )}
                {PARK_TREES.map(([dx, dy, r]) => {
                  const p = project(g, { x: lot.i + dx, y: lot.j + dy });
                  return <Tree key={`${dx},${dy}`} x={p.x} y={p.y} r={r * u} />;
                })}
              </>
            )}
            {k === 'square' && (
              <>
                <ellipse cx={n1(at.x)} cy={n1(at.y)} rx={n1(g.kx * 0.17)} ry={n1(g.ky * 0.17)} fill="var(--water)" stroke="var(--curb)" strokeWidth={n1(1.4 * u)} />
                {SQUARE_TREES.map(([dx, dy, r]) => {
                  const p = project(g, { x: lot.i + dx, y: lot.j + dy });
                  return <Tree key={`${dx},${dy}`} x={p.x} y={p.y} r={r * u} />;
                })}
              </>
            )}
          </g>
        );
      })}
      {/* the far end of town fades into the sky */}
      <rect width={g.w} height={n1(g.h * 0.16)} fill="url(#city-haze)" />
      {CARS.map(([x, y, alongX, paint]) => {
        const p = project(g, { x, y });
        const pr = projAt(g, p.x, p.y);
        const [hx, hy] = alongX ? [3.2, 1.7] : [1.7, 3.2];
        return (
          <g key={`${x},${y}`}>
            <Shadow pr={pr} x0={-hx} y0={-hy} x1={hx} y1={hy} h={3} />
            <Block pr={pr} x0={-hx} y0={-hy} x1={hx} y1={hy} z1={2.4} paint={paint} />
            <Block pr={pr} x0={-hx * 0.5} y0={-hy * 0.5} x1={hx * 0.5} y1={hy * 0.5} z0={2.4} z1={4} paint={GLASS} />
          </g>
        );
      })}
    </g>
  );
});

/** Every building, back row first, with the tower in the middle of them. */
export const CityBuildings = memo(function CityBuildings({ g }: { g: CityGeometry }) {
  return (
    <g>
      {visibleLots(g).map((lot) => {
        const k = lotKind(lot);
        if (k.kind === 'park' || k.kind === 'square') return null;
        const key = `${lot.i},${lot.j}`;
        if (k.kind === 'tower') return <Tower key={key} g={g} />;
        const at = lotPoint(g, lot);
        const pr = projAt(g, at.x, at.y);
        return (
          <g key={key} data-lot={k.kind}>
            {k.kind === 'landmark' && DRAW[k.district.id](pr, g.unit)}
            {k.kind === 'office' && office(pr, g.unit, k.seed)}
            {k.kind === 'bigtech' && bigTech(pr, g.unit)}
            {k.kind === 'scenery' && scenery(pr, g.unit, k)}
          </g>
        );
      })}
    </g>
  );
});

type CloudProps = { x: number; y: number; s: number; drift: 'a' | 'b'; opacity?: number };

const Cloud = ({ x, y, s, drift, opacity = 0.94 }: CloudProps) => (
  <g className={`city-cloud city-cloud-${drift}`} opacity={opacity}>
    <g transform={`translate(${n1(x)} ${n1(y)}) scale(${n1(s)})`}>
      <ellipse cx="0" cy="2.5" rx="27" ry="6.5" fill="var(--cloud-shade)" />
      <ellipse cx="0" cy="0" rx="26" ry="6.5" fill="var(--white-t)" />
      <ellipse cx="-9" cy="-4.5" rx="10" ry="6.5" fill="var(--white-t)" />
      <ellipse cx="5" cy="-6.5" rx="12" ry="8" fill="var(--white-t)" />
      <ellipse cx="16" cy="-2" rx="8" ry="5" fill="var(--white-t)" />
    </g>
  </g>
);

/** Wisps round the top of the tower and a low bank at the near edge of town. */
export const CityClouds = memo(function CityClouds({ g }: { g: CityGeometry }) {
  const k = g.slip;
  const top = TOWER_TOP * k;
  return (
    <g>
      <Cloud x={g.cx - 26 * k} y={top + 26 * k} s={0.7 * k} drift="a" />
      <Cloud x={g.cx + 30 * k} y={top + 4 * k} s={0.55 * k} drift="b" />
      <Cloud x={g.cx - 30 * k} y={g.h - 4 * k} s={1.1 * k} drift="a" opacity={0.9} />
      <Cloud x={g.cx + 60 * k} y={g.h - 1 * k} s={0.9 * k} drift="b" opacity={0.85} />
    </g>
  );
});

/** Gradients the drawing uses. */
export const CityDefs = () => (
  <defs>
    <linearGradient id="city-haze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="var(--haze)" stopOpacity="0.9" />
      <stop offset="1" stopColor="var(--haze)" stopOpacity="0" />
    </linearGradient>
  </defs>
);
