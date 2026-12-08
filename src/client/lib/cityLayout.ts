// Where things stand on the city map, and which post sits on which roof.
//
// The city is a dense downtown on an isometric grid of lots, one building
// (or a park) per lot, with a street between every two lots. Lot (i, j): +i
// runs down and to the right of the picture, +j down and to the left, and
// the agency tower stands on lot (0, 0), in the middle. On screen a lot is
// easier to think of as a column and a row: a = i - j (columns, 60px apart
// at scale 1) and b = i + j (rows, 30px apart, the back of town at the top).
//
// Sixteen buildings can carry a post: the eight landmarks (one per tag, with
// a joke name), seven plain office blocks and the golden Big Tech tower. A
// post is a card on the roof of its building. Every other lot is scenery.
//
// Nothing here knows how an interview will go: it only places what
// boardItems (shiftState) says is on the board.
import type { Assignment, Puzzle, ShiftJob, Tag } from '../../shared/types.ts';
import { type BoardItem, boardItems } from './shiftState.ts';

export type Point = { x: number; y: number };

/** A lot of the grid. */
export type Lot = { i: number; j: number };

/** The lot in column a, row b (a and b are both even or both odd). */
export const lotAt = (a: number, b: number): Lot => ({ i: (a + b) / 2, j: (b - a) / 2 });

export const columnOf = (lot: Lot): number => lot.i - lot.j;
export const rowOf = (lot: Lot): number => lot.i + lot.j;

export type DistrictId =
  | 'plaza'
  | 'servers'
  | 'garage'
  | 'suburb'
  | 'meetings'
  | 'factory'
  | 'station'
  | 'callcentre';

/** A landmark: the building of one tag, with a joke name on its sign. */
export type District = {
  id: DistrictId;
  tag: Tag;
  /** The sign in front of the building. */
  label: string;
  /** Spoken name: "the startup garage". */
  spoken: string;
  lot: Lot;
  /** How high its roof stands above the ground, in building units: a card sits there. */
  roof: number;
};

// Tall landmarks stand at the back, low ones at the front; four either side of the tower.
// A landmark's sign hangs at its roofline, right under any card on its roof. The card of the
// building in front reaches up to 14px below a lot's centre, so a landmark with a post
// roof in front of it has a roof of 20 or more; the two low ones stand in the front row.
export const DISTRICTS: District[] = [
  { id: 'plaza', tag: 'office', label: 'RTO Plaza', spoken: 'the office plaza', lot: lotAt(-2, -2), roof: 36 },
  { id: 'servers', tag: 'legacy', label: 'COBOL Crypt', spoken: 'the legacy server hall', lot: lotAt(-1, 3), roof: 18 },
  { id: 'garage', tag: 'startup', label: 'Garage Unicorn', spoken: 'the startup garage', lot: lotAt(-2, 4), roof: 16 },
  { id: 'suburb', tag: 'remote', label: 'Couch HQ', spoken: 'the remote suburb', lot: lotAt(-1, -1), roof: 20 },
  { id: 'meetings', tag: 'meetings', label: 'Sync Tank', spoken: 'the meeting block', lot: lotAt(1, -3), roof: 34 },
  { id: 'factory', tag: 'ai', label: 'Prompt Factory', spoken: 'the AI factory', lot: lotAt(2, 0), roof: 22 },
  { id: 'station', tag: 'oncall', label: '3am Station', spoken: 'the on-call station', lot: lotAt(1, 1), roof: 20 },
  { id: 'callcentre', tag: 'clients', label: 'Hold Music Hall', spoken: 'the client call centre', lot: lotAt(2, 4), roof: 24 },
];

export const districtForTag = (tag: Tag): District => {
  const found = DISTRICTS.find((d) => d.tag === tag);
  if (!found) throw new Error(`No district for tag ${tag}`);
  return found;
};

/**
 * A post belongs to the landmark of its first tag: an intended clue. A post
 * with no tag (never dealt, only in tests) gets a fixed landmark.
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

// ---------------------------------------------------------------------------
// The buildings that can carry a post
// ---------------------------------------------------------------------------

/** Roof height of a plain office block and of the golden tower, in building units. */
export const OFFICE_ROOF = 24;
export const BIG_ROOF = 60;

/** A building whose roof can carry a post's card. */
export type Slot = {
  lot: Lot;
  /** The landmark standing here, or null for an office block or the golden tower. */
  district: District | null;
  /** The golden tower: only the Big Tech post goes here. */
  big: boolean;
  roof: number;
};

const OFFICE_LOTS: Lot[] = [
  lotAt(-1, -3),
  lotAt(-2, 0),
  lotAt(-1, 1),
  lotAt(-2, 2),
  lotAt(1, -1),
  lotAt(2, 2),
  lotAt(1, 3),
];

/** The golden Big Tech tower: at the back, right of the agency. */
export const BIG_LOT: Lot = lotAt(2, -2);

/** Landmarks first (in DISTRICTS order), then the office blocks, then the golden tower. */
export const SLOTS: Slot[] = [
  ...DISTRICTS.map((d) => ({ lot: d.lot, district: d, big: false, roof: d.roof })),
  ...OFFICE_LOTS.map((lot) => ({ lot, district: null, big: false, roof: OFFICE_ROOF })),
  { lot: BIG_LOT, district: null, big: true, roof: BIG_ROOF },
];

const sameLot = (p: Lot, q: Lot): boolean => p.i === q.i && p.j === q.j;

/** The slot standing on a lot, or -1. */
export const slotOn = (lot: Lot): number => SLOTS.findIndex((s) => sameLot(s.lot, lot));

// ---------------------------------------------------------------------------
// Every lot of the city: what stands on it
// ---------------------------------------------------------------------------

export type SceneryShape = 'slab' | 'stepped' | 'twin' | 'glass' | 'low' | 'silo' | 'ell' | 'spire';

export type LotKind =
  | { kind: 'tower' }
  | { kind: 'park' }
  | { kind: 'square' }
  | { kind: 'landmark'; district: District }
  | { kind: 'office'; seed: number }
  | { kind: 'bigtech' }
  | { kind: 'scenery'; shape: SceneryShape; height: number; paint: number; seed: number };

const SHAPES: SceneryShape[] = ['slab', 'stepped', 'twin', 'glass', 'low', 'silo', 'ell', 'spire', 'slab', 'stepped'];

/** A fixed scatter per lot: never random, the same city every day. */
const lotHash = (lot: Lot): number => {
  let h = Math.imul(lot.i * 73 + 11, 0x9e3779b1) ^ Math.imul(lot.j * 151 + 7, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
};

/** What stands on a lot. */
export const lotKind = (lot: Lot): LotKind => {
  const a = columnOf(lot);
  const b = rowOf(lot);
  if (a === 0 && b === 0) return { kind: 'tower' };
  // The agency looks out over a park, then a square.
  if (a === 0 && b === 2) return { kind: 'park' };
  if (a === 0 && b === 4) return { kind: 'square' };
  const slot = SLOTS[slotOn(lot)];
  const h = lotHash(lot);
  if (slot) {
    if (slot.big) return { kind: 'bigtech' };
    return slot.district ? { kind: 'landmark', district: slot.district } : { kind: 'office', seed: h % 7 };
  }
  // One more patch of green on each side of town.
  if ((a === -3 && b === 1) || (a === 3 && b === 3)) return { kind: 'park' };
  const shape = SHAPES[h % SHAPES.length] ?? 'slab';
  // The skyline is taller at the back and at the edges, lower in front, so
  // no block of scenery hides a roof that carries a post.
  const back = b < -1 || Math.abs(a) >= 3;
  const base = shape === 'low' ? 9 : shape === 'spire' ? 30 : shape === 'silo' ? 14 : 16;
  const height = base + ((h >>> 4) % 5) * (back ? 5 : 2.5) + (back ? 8 : 0);
  return { kind: 'scenery', shape, height, paint: (h >>> 8) % 5, seed: (h >>> 12) % 7 };
};

/** How many buildings a lot shows (a twin lot has two, a park none). */
export const buildingsOn = (k: LotKind): number => {
  if (k.kind === 'park' || k.kind === 'square') return 0;
  return k.kind === 'scenery' && (k.shape === 'twin' || k.shape === 'ell') ? 2 : 1;
};

// ---------------------------------------------------------------------------
// Geometry: lots to pixels of the map's box
// ---------------------------------------------------------------------------

/** A card's size in px at scale 1. Both sides are 44px or more: a tap target. */
export const SLIP_W = 56;
export const SLIP_H = 44;
/** Half a lot's width and height on screen at scale 1: columns 60px apart, rows 30px. */
export const LOT_KX = 60;
export const LOT_KY = 30;
/** Buildings are drawn in their own units: this many px per unit at scale 1. */
export const BUILDING_SCALE = 0.98;
/** The gap between a roof and the card standing on it, at scale 1. */
export const CARD_GAP = 6;
/** Room the map needs above and below the agency's lot, at scale 1. */
const ROOM_UP = 172;
const ROOM_DOWN = 140;
/**
 * The smallest box the map is designed for: a little less than the 360 x 380
 * it gets on a 360 x 640 phone, so cards there stay full size.
 */
export const MAP_REF_W = 360;
export const MAP_REF_H = 368;

export type CityGeometry = {
  w: number;
  h: number;
  /** Screen position of the agency's lot centre. */
  cx: number;
  cy: number;
  /** Px per lot across and down: a lot's corner is (kx, 0) and (0, ky) away. */
  kx: number;
  ky: number;
  /** Scale of cards and signs (1 on a 360 x 640 phone, never above 1.5). */
  slip: number;
  /** Px per building unit. */
  unit: number;
};

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/**
 * The grid for a box of w x h px. Six columns fill the width of a phone; on
 * a short box everything shrinks so the rows that carry posts still fit. The
 * agency stands in the middle.
 */
export const cityGeometry = (w: number, h: number): CityGeometry => {
  const slip = clamp(Math.min(w / MAP_REF_W, h / (ROOM_UP + ROOM_DOWN + 4)), 0.6, 1.5);
  const cx = w / 2;
  const lo = (ROOM_UP + 1) * slip;
  const hi = Math.max(lo, h - ROOM_DOWN * slip);
  const cy = clamp(h / 2, lo, hi);
  return { w, h, cx, cy, kx: LOT_KX * slip, ky: LOT_KY * slip, slip, unit: BUILDING_SCALE * slip };
};

/** World (lots: x = i, y = j) to px. */
export const project = (g: CityGeometry, p: Point): Point => ({
  x: g.cx + (p.x - p.y) * g.kx,
  y: g.cy + (p.x + p.y) * g.ky,
});

/** Px to world (lots). */
export const unproject = (g: CityGeometry, p: Point): Point => {
  const a = (p.x - g.cx) / g.kx;
  const b = (p.y - g.cy) / g.ky;
  return { x: (a + b) / 2, y: (b - a) / 2 };
};

/** Centre of a lot in px: where its building stands. */
export const lotPoint = (g: CityGeometry, lot: Lot): Point => project(g, { x: lot.i, y: lot.j });

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** The card (or marker, or stamp) on a slot's roof, as a box in px. */
export const slipBox = (g: CityGeometry, slot: number): Box => {
  const s = SLOTS[slot] ?? SLOTS[0];
  if (!s) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  const p = lotPoint(g, s.lot);
  const bottom = p.y - s.roof * g.unit - CARD_GAP * g.slip;
  const hw = (SLIP_W / 2) * g.slip;
  return { x0: p.x - hw, y0: bottom - SLIP_H * g.slip, x1: p.x + hw, y1: bottom };
};

/** Centre of the card on a slot's roof in px. */
export const slipPoint = (g: CityGeometry, slot: number): Point => {
  const box = slipBox(g, slot);
  return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
};

/** Half the tower's width on screen, in building units. */
export const TOWER_HALF_W = 30;

/** The tower's shaft, as a box in px (its top is in the clouds at the top edge). */
export const towerBox = (g: CityGeometry): Box => ({
  x0: g.cx - TOWER_HALF_W * g.unit,
  y0: 0,
  x1: g.cx + TOWER_HALF_W * g.unit,
  y1: g.cy + 16 * g.unit,
});

/**
 * Every lot in or near the box, back row first (then left to right), which
 * is the order to draw them in.
 */
export const visibleLots = (g: CityGeometry): Lot[] => {
  const out: Lot[] = [];
  const far = Math.ceil(g.w / (2 * g.kx)) + 1;
  const up = Math.ceil(g.cy / g.ky) + 1;
  const down = Math.ceil((g.h - g.cy) / g.ky) + 2;
  for (let b = -up; b <= down; b++) {
    for (let a = -far; a <= far; a++) {
      if ((a + b) % 2 !== 0) continue;
      out.push(lotAt(a, b));
    }
  }
  return out;
};

/** True when the lot's centre is inside the box: its building is in full view or close to it. */
export const inView = (g: CityGeometry, lot: Lot): boolean => {
  const p = lotPoint(g, lot);
  return p.x >= 0 && p.x <= g.w && p.y >= 0 && p.y <= g.h;
};

/**
 * The way from the agency to a building, along the streets: out of the
 * tower's lot, down that street to the building's row, along the row's
 * street to its door. In px, for a polyline.
 */
export const routePoints = (g: CityGeometry, lot: Lot): Point[] => {
  const si = lot.i < 0 ? -1 : 1;
  const sj = lot.j < 0 ? -1 : 1;
  const world: Point[] = [
    { x: 0, y: 0 },
    { x: si / 2, y: 0 },
    { x: si / 2, y: lot.j - sj / 2 },
    { x: lot.i, y: lot.j - sj / 2 },
    { x: lot.i, y: lot.j },
  ];
  const points = world.map((p) => project(g, p));
  return points.filter((p, n) => {
    const prev = points[n - 1];
    return prev === undefined || prev.x !== p.x || prev.y !== p.y;
  });
};

// ---------------------------------------------------------------------------
// Which post sits on which roof
// ---------------------------------------------------------------------------

export type MapItem = BoardItem & {
  /** The landmark of the post's first tag. */
  home: District;
  /**
   * The slot (index in SLOTS) whose roof carries the post: nearly always its
   * own landmark, and the golden tower for the Big Tech post. A post keeps
   * its roof all day: as a coming-soon marker, a card, then its stamp. Null
   * only when the city ran out of roofs (more posts than a day ever has).
   */
  at: number | null;
};

/** A Big Tech post (JobDef.tier 'big'): it goes on the golden tower. */
export const isBigTechPost = (job: ShiftJob): boolean => job.tier === 'big';

/** How far apart two lots are on screen, in px at scale 1. */
const apart = (p: Lot, q: Lot): number =>
  Math.hypot((columnOf(p) - columnOf(q)) * LOT_KX, (rowOf(p) - rowOf(q)) * LOT_KY);

/**
 * The slots a post would take, best first: its own landmark, then the office
 * blocks from the nearest, then other landmarks from the nearest. The golden
 * tower comes first for a Big Tech post and last for any other.
 */
export const slotsFor = (job: ShiftJob): number[] => {
  const home = districtFor(job);
  const rank = (s: Slot): number => {
    if (s.big) return isBigTechPost(job) ? -1 : 1e6;
    if (s.district?.id === home.id) return 0;
    return apart(s.lot, home.lot) + (s.district ? 1e4 : 0);
  };
  return SLOTS.map((s, n) => ({ n, far: rank(s) }))
    .sort((p, q) => p.far - q.far || p.n - q.n)
    .map((e) => e.n);
};

/**
 * Gives each hour's posts their roof, given the board hour by hour from 9am.
 *
 * A post keeps the roof it got when it first showed up (as a coming-soon
 * marker or a card) for the rest of the day, so nothing ever jumps around
 * and two posts never share a roof. Only if every roof is taken does a new
 * post take over the roof of the post that finished longest ago.
 */
export const placeItems = (history: readonly (readonly BoardItem[])[]): MapItem[] => {
  const held = new Map<string, number>();
  let current: MapItem[] = [];
  for (const items of history) {
    const taken = new Set(held.values());
    for (const item of items) {
      if (held.has(item.job.id)) continue;
      let slot = slotsFor(item.job).find((n) => !taken.has(n));
      if (slot === undefined) {
        const oldest = items
          .filter((i) => i.state === 'done' && held.has(i.job.id))
          .sort((p, q) => (p.doneAt ?? 0) - (q.doneAt ?? 0))[0];
        if (!oldest) continue;
        slot = held.get(oldest.job.id);
        held.delete(oldest.job.id);
        if (slot === undefined) continue;
      }
      held.set(item.job.id, slot);
      taken.add(slot);
    }
    current = items.map((item) => ({
      ...item,
      home: districtFor(item.job),
      at: held.get(item.job.id) ?? null,
    }));
  }
  return current;
};

/**
 * Everything on the map at `hour`. The shift is replayed from 9am with the
 * sends made by each hour, so a post's roof depends only on the day and the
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
