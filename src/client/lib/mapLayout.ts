// Where things sit on the town map, and which job is pinned where.
//
// Pure and free of runtime imports (type imports only), so the unit tests
// can run it under Node's type stripping.
//
// The map is a 6 x 8 grid of cells laid over a portrait sheet. Positions are
// stored as fractions of the sheet (0..1), so the drawing stretches to any
// phone; slips and icons keep a fixed pixel size and are centred on their
// cell. The grid is sized so that at the smallest sheet we lay out for
// (MAP_REF_W x MAP_REF_H) no two footprints overlap, and a bigger sheet
// only moves them further apart.
import type { Assignment, ShiftJob, Tag } from '../../shared/types';

export const MAP_COLS = 6;
export const MAP_ROWS = 8;

/** Smallest sheet the grid is designed for (a 360 x 640 phone). */
export const MAP_REF_W = 348;
export const MAP_REF_H = 432;

/**
 * A slip is centred on its spot. Its footprint adds the pin above it and a
 * little room for its tilt, in px from the spot's centre.
 */
export const SLIP_W = 56;
export const SLIP_H = 44;
export const FOOTPRINT_W = 58;
export const FOOTPRINT_UP = 27;
export const FOOTPRINT_DOWN = 23;

/** A landmark drawing with its label under it, in px from the cell centre. */
export const ICON_BOX_W = 58;
export const ICON_BOX_UP = 27;
export const ICON_BOX_DOWN = 24;

export type Point = { x: number; y: number };

export type LandmarkId =
  | 'harbour'
  | 'lighthouse'
  | 'farm'
  | 'school'
  | 'repair'
  | 'bakery'
  | 'mill'
  | 'square';

export type Landmark = {
  id: LandmarkId;
  tag: Tag;
  /** The ink label, one entry per line. */
  label: string[];
  /** Spoken name: "the harbour". */
  spoken: string;
  /** Centre of the drawing's cell. */
  icon: Point;
  /** Three pin spots, nearest the drawing first. */
  spots: [Point, Point, Point];
};

/** Centre of grid cell (col, row) as fractions of the sheet. */
export const cell = (col: number, row: number): Point => ({
  x: (col + 0.5) / MAP_COLS,
  y: (row + 0.5) / MAP_ROWS,
});

const lm = (
  id: LandmarkId,
  tag: Tag,
  label: string[],
  spoken: string,
  icon: [number, number],
  spots: [[number, number], [number, number], [number, number]]
): Landmark => ({
  id,
  tag,
  label,
  spoken,
  icon: cell(icon[0], icon[1]),
  spots: [
    cell(spots[0][0], spots[0][1]),
    cell(spots[1][0], spots[1][1]),
    cell(spots[2][0], spots[2][1]),
  ],
});

// Sea along the top left, hills top right, fields bottom right. The middle
// two columns hold the agency, the streets and the town's name.
export const LANDMARKS: Landmark[] = [
  lm('lighthouse', 'heights', ['lighthouse'], 'the lighthouse', [0, 0], [[1, 0], [0, 1], [1, 1]]),
  lm('harbour', 'water', ['harbour'], 'the harbour', [0, 3], [[1, 3], [0, 2], [1, 2]]),
  lm('repair', 'tech', ['repair', 'shop'], 'the repair shop', [0, 4], [[1, 4], [0, 5], [1, 5]]),
  lm('bakery', 'food', ['bakery'], 'the bakery', [0, 7], [[1, 7], [0, 6], [1, 6]]),
  lm('mill', 'spooky', ['old mill'], 'the old mill', [5, 0], [[4, 0], [5, 1], [4, 1]]),
  lm('school', 'kids', ['school'], 'the school', [5, 3], [[4, 3], [5, 2], [4, 2]]),
  lm('square', 'crowds', ['town', 'square'], 'the town square', [5, 4], [[4, 4], [5, 5], [4, 5]]),
  lm('farm', 'animals', ['farm'], 'the farm', [5, 7], [[4, 7], [5, 6], [4, 6]]),
];

/** The agency, where every string starts. */
export const AGENCY: Point = { x: 0.5, y: 0.5 };

export const landmarkForTag = (tag: Tag): Landmark => {
  const found = LANDMARKS.find((l) => l.tag === tag);
  if (!found) throw new Error(`No landmark for tag ${tag}`);
  return found;
};

/** A job sits on the landmark of its first tag: an intended hint. */
export const landmarkFor = (job: ShiftJob): Landmark => {
  const tag = job.tags[0];
  if (tag === undefined) throw new Error(`Job ${job.id} has no tag`);
  return landmarkForTag(tag);
};

/**
 * preview: arrives next hour (a pencil circle).
 * open:    on the board, no team.
 * sent:    team sent this hour (can still be called back).
 * out:     team sent in an earlier hour, still away.
 * back:    team came back this hour; the slip is stamped.
 */
export type SlipState = 'preview' | 'open' | 'sent' | 'out' | 'back';

/** A pin spot: landmark index in LANDMARKS and spot 0-2. */
export type SpotRef = { landmark: number; spot: number };

export type MapItem = {
  job: ShiftJob;
  state: SlipState;
  /** Where the slip is pinned (usually on its own landmark). */
  at: SpotRef;
  /** The landmark of the job's first tag. */
  home: Landmark;
  assignment: Assignment | null;
};

const stateAt = (
  job: ShiftJob,
  t: number,
  assignment: Assignment | undefined
): SlipState | null => {
  if (assignment && assignment.hour <= t) {
    const back = assignment.hour + job.duration;
    if (t < back) return assignment.hour === t ? 'sent' : 'out';
    return t === back ? 'back' : null;
  }
  if (job.arrives <= t && t < job.arrives + job.patience) return 'open';
  if (job.arrives === t + 1) return 'preview';
  return null;
};

const spotKey = (s: SpotRef): string => `${s.landmark}:${s.spot}`;

const dist2 = (a: Point, b: Point): number =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** Every spot on the map, nearest `from` first. */
const spotsByDistance = (from: Point): SpotRef[] =>
  LANDMARKS.flatMap((l, landmark) =>
    l.spots.map((p, spot) => ({ ref: { landmark, spot }, d: dist2(p, from) }))
  )
    .sort((a, b) => a.d - b.d)
    .map((e) => e.ref);

/**
 * The slips and pencil circles on the map at `hour`, each with a pin spot.
 *
 * Spots are handed out by replaying the shift from 9am: a job keeps the
 * spot it got when it first showed up (as a pencil circle or a slip) until
 * it leaves the map, so slips never jump around. A new job takes the first
 * free spot on its own landmark; if all three are taken it borrows the
 * nearest free spot elsewhere, so two slips never share a spot.
 */
export const mapItems = (
  jobs: ShiftJob[],
  hour: number,
  assignments: Assignment[]
): MapItem[] => {
  const held = new Map<string, SpotRef>();
  let current: MapItem[] = [];
  for (let t = 0; t <= hour; t++) {
    const visible = jobs.flatMap((job) => {
      const a = assignments.find((x) => x.jobId === job.id);
      const state = stateAt(job, t, a);
      return state === null ? [] : [{ job, state, assignment: a ?? null }];
    });
    const ids = new Set(visible.map((v) => v.job.id));
    for (const id of [...held.keys()]) {
      if (!ids.has(id)) held.delete(id);
    }
    const taken = new Set([...held.values()].map(spotKey));
    for (const v of visible) {
      if (held.has(v.job.id)) continue;
      const home = landmarkFor(v.job);
      const homeIndex = LANDMARKS.indexOf(home);
      const own = [0, 1, 2]
        .map((spot) => ({ landmark: homeIndex, spot }))
        .find((s) => !taken.has(spotKey(s)));
      const ref =
        own ?? spotsByDistance(home.icon).find((s) => !taken.has(spotKey(s)));
      if (!ref) continue; // 24 spots for at most 14 jobs: never happens
      held.set(v.job.id, ref);
      taken.add(spotKey(ref));
    }
    current = visible.flatMap((v) => {
      const at = held.get(v.job.id);
      return at
        ? [{ job: v.job, state: v.state, at, home: landmarkFor(v.job), assignment: v.assignment }]
        : [];
    });
  }
  return current;
};

/** Fractional position of a spot. */
export const spotPoint = (ref: SpotRef): Point => {
  const p = LANDMARKS[ref.landmark]?.spots[ref.spot];
  return p ?? AGENCY;
};

/**
 * How much to shrink slips and drawings on a sheet smaller than the one
 * the grid was designed for, so they still never overlap. 1 on any phone
 * at least 360 x 640.
 */
export const mapScale = (w: number, h: number): number =>
  Math.min(1, w / MAP_REF_W, h / MAP_REF_H);
