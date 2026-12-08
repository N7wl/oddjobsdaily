// Where things sit on the city map, and which post is pinned where.
//
// The city is an isometric grid of blocks. World coordinates are in blocks:
// +x runs down and to the right of the picture, +y down and to the left, and
// the agency tower stands on block (0, 0). The eight districts stand in two
// columns either side of the tower, four rows each, so nothing is ever
// hidden behind the tower. Every district has its building at the outer
// edge of the picture and two pin spots beside it, one above the other.
//
// Nothing here knows how an interview will go: it only places what
// boardItems (shiftState) says is on the board.
import type { Assignment, Puzzle, ShiftJob, Tag } from '../../shared/types.ts';
import { type BoardItem, boardItems } from './shiftState.ts';

export type Point = { x: number; y: number };

export type DistrictId =
  | 'plaza'
  | 'servers'
  | 'garage'
  | 'suburb'
  | 'meetings'
  | 'factory'
  | 'station'
  | 'callcentre';

export type District = {
  id: DistrictId;
  tag: Tag;
  /** The sign under the building, one entry per line. */
  label: string[];
  /** Spoken name: "the startup garage". */
  spoken: string;
  /** Left (-1) or right (1) of the tower. */
  side: -1 | 1;
  /** 0 (back of the picture) to 3 (front). */
  row: number;
};

/** Pin spots beside each building. */
export const SPOTS_PER_DISTRICT = 2;
export const DISTRICT_ROWS = 4;

// Tall buildings stand at the back, low ones at the front.
export const DISTRICTS: District[] = [
  { id: 'plaza', tag: 'office', label: ['RTO', 'Plaza'], spoken: 'the office plaza', side: -1, row: 0 },
  { id: 'servers', tag: 'legacy', label: ['COBOL', 'Crypt'], spoken: 'the legacy server hall', side: -1, row: 1 },
  { id: 'garage', tag: 'startup', label: ['Garage', 'Unicorn'], spoken: 'the startup garage', side: -1, row: 2 },
  { id: 'suburb', tag: 'remote', label: ['Couch HQ'], spoken: 'the remote suburb', side: -1, row: 3 },
  { id: 'meetings', tag: 'meetings', label: ['Sync', 'Tank'], spoken: 'the meeting block', side: 1, row: 0 },
  { id: 'factory', tag: 'ai', label: ['Prompt', 'Factory'], spoken: 'the AI factory', side: 1, row: 1 },
  { id: 'station', tag: 'oncall', label: ['3am', 'Station'], spoken: 'the on-call station', side: 1, row: 2 },
  { id: 'callcentre', tag: 'clients', label: ['Hold', 'Music Hall'], spoken: 'the client call centre', side: 1, row: 3 },
];

export const districtForTag = (tag: Tag): District => {
  const found = DISTRICTS.find((d) => d.tag === tag);
  if (!found) throw new Error(`No district for tag ${tag}`);
  return found;
};

/**
 * A post is pinned on the district of its first tag: an intended clue. A
 * post with no tag (never dealt, only in tests) gets a fixed district.
 */
export const districtFor = (job: ShiftJob): District => {
  const tag = job.tags[0];
  if (tag !== undefined) return districtForTag(tag);
  let sum = 0;
  for (const ch of job.id) sum += ch.charCodeAt(0);
  const fallback = DISTRICTS[sum % DISTRICTS.length] ?? DISTRICTS[0];
  if (!fallback) throw new Error('No districts');
  return fallback;
};

/** The district's city block, in world coordinates. */
export const blockOf = (d: District): Point => {
  const m = 2 * d.row - (DISTRICT_ROWS - 1);
  return { x: (m + d.side) / 2, y: (m - d.side) / 2 };
};

// ---------------------------------------------------------------------------
// Geometry: world blocks to pixels of the map's box
// ---------------------------------------------------------------------------

/** A slip's size in px at scale 1. Both sides are 44px or more: a tap target. */
export const SLIP_W = 56;
export const SLIP_H = 44;
/** Half the gap between a district's two slips. */
const SLIP_GAP = 1;
/** How far a slip's outer edge stands in from its cell's centre line. */
const SLIP_INSET = 7;
/** Clear ground between a building and the slips, and between it and the box's edge. */
const BUILDING_GAP = 3;
/** A building's widest drawing, and its height above and below its base, at unit 1. */
export const BUILDING_W = 58;
export const BUILDING_UP = 46;
export const BUILDING_DOWN = 14;
/** How far below its cell's centre line a building's base stands, at unit 1. */
const BUILDING_LIFT = 8;
/** Room for the sign under a building: two lines. */
export const SIGN_H = 22;
/**
 * The smallest box the map is designed for: a little less than the 360 x 380
 * it gets on a 360 x 640 phone, so slips there stay full size.
 */
export const MAP_REF_W = 360;
export const MAP_REF_H = 368;

export type CityGeometry = {
  w: number;
  h: number;
  /** Screen position of the agency's block centre. */
  cx: number;
  cy: number;
  /** Px per block across and down: a block's corner is (kx, 0) and (0, ky) away. */
  kx: number;
  ky: number;
  /** Scale of slips and signs (1 on a 360 x 640 phone, never above 1.25). */
  slip: number;
  /** Scale of the buildings. */
  unit: number;
};

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/**
 * The grid for a box of w x h px. The four rows fill the height, the two
 * columns sit a third of the width either side of the tower (less on a wide
 * box, so the streets keep a believable slope).
 */
export const cityGeometry = (w: number, h: number): CityGeometry => {
  const slip = clamp(Math.min(w / MAP_REF_W, h / MAP_REF_H), 0.6, 1.25);
  const top = (SLIP_H + SLIP_GAP + 1) * slip;
  const bottom = (SLIP_H + SLIP_GAP + 2) * slip;
  const ky = Math.max(8, (h - top - bottom) / (2 * (DISTRICT_ROWS - 1)));
  const kx = Math.min(w / 3, 2.4 * ky);
  const cx = w / 2;
  const cy = top + (DISTRICT_ROWS - 1) * ky;
  // The building fills what is left between the slips and the box's edge,
  // and (with its sign) no more than one row.
  const room = cx - kx + SLIP_INSET * slip - 2 * BUILDING_GAP;
  const tall = (2 * ky - SIGN_H * slip - 4) / (BUILDING_UP + BUILDING_DOWN);
  const headroom = (top - 2) / (BUILDING_UP - BUILDING_LIFT);
  const footroom = (bottom - SIGN_H * slip - 1) / (BUILDING_LIFT + BUILDING_DOWN);
  const unit = clamp(Math.min(tall, headroom, footroom, room / BUILDING_W), 0.5, 2);
  return { w, h, cx, cy, kx, ky, slip, unit };
};

/** World (blocks) to px. */
export const project = (g: CityGeometry, p: Point): Point => ({
  x: g.cx + (p.x - p.y) * g.kx,
  y: g.cy + (p.x + p.y) * g.ky,
});

/** Px to world (blocks). */
export const unproject = (g: CityGeometry, p: Point): Point => {
  const a = (p.x - g.cx) / g.kx;
  const b = (p.y - g.cy) / g.ky;
  return { x: (a + b) / 2, y: (b - a) / 2 };
};

/** Centre of the district's cell: its slips are stacked around this height. */
const cellOf = (g: CityGeometry, d: District): Point => project(g, blockOf(d));

/** Centre of a pin spot in px. */
export const spotPoint = (g: CityGeometry, ref: SpotRef): Point => {
  const d = DISTRICTS[ref.district] ?? DISTRICTS[0];
  if (!d) return { x: g.cx, y: g.cy };
  const cell = cellOf(g, d);
  const dy = (SLIP_H / 2 + SLIP_GAP) * g.slip;
  return {
    x: cell.x - d.side * (SLIP_W / 2 + SLIP_INSET) * g.slip,
    y: cell.y + (ref.spot === 0 ? -dy : dy),
  };
};

/** Where the district's building stands (centre of its base) in px. */
export const buildingPoint = (g: CityGeometry, d: District): Point => {
  const cell = cellOf(g, d);
  const edge = cell.x - d.side * SLIP_INSET * g.slip;
  return {
    x: edge + d.side * (BUILDING_GAP + (BUILDING_W / 2) * g.unit),
    y: cell.y + BUILDING_LIFT * g.unit,
  };
};

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** The building's drawing and its sign, as a box in px. */
export const buildingBox = (g: CityGeometry, d: District): Box => {
  const p = buildingPoint(g, d);
  const half = (BUILDING_W / 2) * g.unit;
  return {
    x0: p.x - half,
    y0: p.y - BUILDING_UP * g.unit,
    x1: p.x + half,
    y1: p.y + BUILDING_DOWN * g.unit + SIGN_H * g.slip,
  };
};

/** A slip (or a coming-soon marker) on a spot, as a box in px. */
export const slipBox = (g: CityGeometry, ref: SpotRef): Box => {
  const p = spotPoint(g, ref);
  const hw = (SLIP_W / 2) * g.slip;
  const hh = (SLIP_H / 2) * g.slip;
  return { x0: p.x - hw, y0: p.y - hh, x1: p.x + hw, y1: p.y + hh };
};

/** Half the tower's width on screen at unit 1. */
export const TOWER_HALF_W = 34;

/** The tower's shaft, as a box in px (its top is in the clouds at the top edge). */
export const towerBox = (g: CityGeometry): Box => ({
  x0: g.cx - TOWER_HALF_W * g.unit,
  y0: 0,
  x1: g.cx + TOWER_HALF_W * g.unit,
  y1: g.cy + 16 * g.unit + 18 * g.slip,
});

/**
 * The way from the agency to a district, along the streets: out of the
 * tower's block, down the street to the corner nearest the building, then
 * up its drive. In px, for a polyline.
 */
export const routePoints = (g: CityGeometry, d: District): Point[] => {
  const b = blockOf(d);
  const door = buildingPoint(g, d);
  const start = project(g, { x: 0, y: 0 });
  if (b.x === 0 || b.y === 0) return [start, door];
  const sx = Math.sign(b.x);
  const sy = Math.sign(b.y);
  const corner = { x: b.x - sx / 2, y: b.y - sy / 2 };
  const world: Point[] =
    Math.abs(b.x) > Math.abs(b.y)
      ? [{ x: 0, y: sy / 2 }, { x: corner.x, y: sy / 2 }, corner]
      : [{ x: sx / 2, y: 0 }, { x: sx / 2, y: corner.y }, corner];
  const points = [start, ...world.map((p) => project(g, p)), door];
  return points.filter((p, i) => {
    const prev = points[i - 1];
    return prev === undefined || prev.x !== p.x || prev.y !== p.y;
  });
};

// ---------------------------------------------------------------------------
// Which post is pinned where
// ---------------------------------------------------------------------------

/** A pin spot: district index in DISTRICTS and spot 0 (upper) or 1 (lower). */
export type SpotRef = { district: number; spot: number };

export type MapItem = BoardItem & {
  /** The district of the post's first tag. */
  home: District;
  /**
   * Where the slip is pinned (nearly always beside its own building). Null
   * for a finished post: its stamp goes on the building itself.
   */
  at: SpotRef | null;
  /**
   * The Big Tech post stands on the map as a tall golden tower: it holds
   * both spots of one district (`at` is the upper one) and is drawn over the
   * two. False when no district had both spots free: then it is a tower one
   * slip high on `at`.
   */
  tall: boolean;
};

/** A Big Tech post (JobDef.tier 'big'): the golden tower. */
export const isBigTechPost = (job: ShiftJob): boolean => job.tier === 'big';

const spotKey = (s: SpotRef): string => `${s.district}:${s.spot}`;

/** Every spot in the city, nearest the district first (same side before across the street). */
const spotsNear = (home: number): SpotRef[] => {
  const from = DISTRICTS[home];
  if (!from) return [];
  return DISTRICTS.flatMap((d, district) =>
    Array.from({ length: SPOTS_PER_DISTRICT }, (_, spot) => ({
      ref: { district, spot },
      far: Math.abs(d.row - from.row) + (d.side === from.side ? 0 : 2.5) + spot * 0.1,
    }))
  )
    .sort((a, b) => a.far - b.far)
    .map((e) => e.ref);
};

/**
 * Pins each hour's posts, given the board hour by hour from 9am.
 *
 * A post keeps the spot it got when it first showed up (as a coming-soon
 * marker or a slip) until it is finished, so slips never jump around. A new
 * post takes the first free spot beside its own building; if both are taken
 * it borrows the nearest free spot, so two slips never share one. A finished
 * post gives its spot back. The Big Tech post takes both spots of the nearest
 * district that has both free (see MapItem.tall).
 */
export const placeItems = (history: readonly (readonly BoardItem[])[]): MapItem[] => {
  const held = new Map<string, SpotRef>();
  /** The lower spot a tall tower also holds. */
  const heldBelow = new Map<string, SpotRef>();
  let current: MapItem[] = [];
  for (const items of history) {
    const live = new Set(items.filter((i) => i.state !== 'done').map((i) => i.job.id));
    for (const id of [...held.keys()]) {
      if (!live.has(id)) {
        held.delete(id);
        heldBelow.delete(id);
      }
    }
    const taken = new Set([...held.values(), ...heldBelow.values()].map(spotKey));
    for (const item of items) {
      if (item.state === 'done' || held.has(item.job.id)) continue;
      const home = DISTRICTS.indexOf(districtFor(item.job));
      if (isBigTechPost(item.job)) {
        const upper = spotsNear(home).find(
          (s) => s.spot === 0 && !taken.has(spotKey(s)) && !taken.has(spotKey({ district: s.district, spot: 1 }))
        );
        if (upper) {
          const lower = { district: upper.district, spot: 1 };
          held.set(item.job.id, upper);
          heldBelow.set(item.job.id, lower);
          taken.add(spotKey(upper));
          taken.add(spotKey(lower));
          continue;
        }
      }
      const ref = spotsNear(home).find((s) => !taken.has(spotKey(s)));
      if (!ref) continue; // 16 spots for at most 14 posts: never happens
      held.set(item.job.id, ref);
      taken.add(spotKey(ref));
    }
    current = items.map((item) => ({
      ...item,
      home: districtFor(item.job),
      at: held.get(item.job.id) ?? null,
      tall: heldBelow.has(item.job.id),
    }));
  }
  return current;
};

/**
 * Everything on the map at `hour`. The shift is replayed from 9am with the
 * sends made by each hour, so a slip's spot depends only on the day and the
 * player's moves.
 */
export const cityItems = (
  puzzle: Puzzle,
  hour: number,
  assignments: readonly Assignment[]
): MapItem[] =>
  placeItems(
    Array.from({ length: hour + 1 }, (_, t) =>
      boardItems(
        puzzle,
        t,
        assignments.filter((a) => a.hour <= t)
      )
    )
  );

/** Finished posts on a district, newest first. */
export const finishedAt = (items: readonly MapItem[], d: District): MapItem[] =>
  items
    .filter((i) => i.state === 'done' && i.home.id === d.id)
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
