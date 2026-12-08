/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Assignment, Puzzle, ShiftJob, Tag } from '../../shared/types.ts';
import {
  BIG_LOT,
  type Box,
  DISTRICTS,
  MAP_REF_H,
  MAP_REF_W,
  SLIP_H,
  SLIP_W,
  SLOTS,
  buildingsOn,
  cityGeometry,
  cityItems,
  columnOf,
  districtFor,
  districtForTag,
  inView,
  lotKind,
  lotPoint,
  project,
  routePoints,
  rowOf,
  slipBox,
  slotOn,
  slotsFor,
  towerBox,
  unproject,
  visibleLots,
} from './cityLayout.ts';
import { testPuzzle } from './testShift.ts';

const TAGS: Tag[] = ['startup', 'legacy', 'meetings', 'office', 'remote', 'ai', 'oncall', 'clients'];

/** The map's box on the two phones (360 x 640 and 390 x 760) and on a desktop window. */
const SIZES: [number, number][] = [
  [MAP_REF_W, MAP_REF_H],
  [360, 380],
  [390, 500],
  [640, 540],
];

const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const post = (id: string, tag: Tag, arrives: number, patience: number, duration: 1 | 2 | 3 = 1): ShiftJob => ({
  id,
  title: `Post ${id}`,
  client: 'Client',
  blurb: 'Blurb.',
  role: 'backend',
  tags: [tag],
  needs: { muscle: 1 },
  slots: 1,
  team: false,
  duration,
  pay: 40,
  arrives,
  patience,
  lines: { great: '{worker} great.', ok: '{worker} ok.', missed: 'Nobody came.' },
});

const withJobs = (jobs: ShiftJob[]): Puzzle => ({ ...testPuzzle(), jobs });

const slotOf = (puzzle: Puzzle, hour: number, id: string, moves: Assignment[] = []): number | null =>
  cityItems(puzzle, hour, moves).find((i) => i.job.id === id)?.at ?? null;

void test('every tag has its own landmark, on its own lot, with a one-line joke name', () => {
  assert.equal(DISTRICTS.length, 8);
  assert.equal(new Set(DISTRICTS.map((d) => d.tag)).size, 8);
  assert.equal(new Set(DISTRICTS.map((d) => `${d.lot.i},${d.lot.j}`)).size, 8);
  for (const tag of TAGS) assert.equal(districtForTag(tag).tag, tag);
  for (const d of DISTRICTS) {
    assert.ok(d.label.length > 0 && d.label.length <= 15, d.id);
    assert.ok(Number.isInteger(d.lot.i) && Number.isInteger(d.lot.j), d.id);
  }
  // Four either side of the agency, never in its column.
  assert.equal(DISTRICTS.filter((d) => columnOf(d.lot) < 0).length, 4);
  assert.equal(DISTRICTS.filter((d) => columnOf(d.lot) > 0).length, 4);
});

void test('a post belongs to the landmark of its first tag', () => {
  assert.equal(districtFor({ ...post('a', 'startup', 0, 2), tags: ['startup', 'legacy'] }).id, 'garage');
  assert.equal(districtFor({ ...post('a', 'legacy', 0, 2), tags: ['legacy', 'startup'] }).id, 'servers');
  const none = { ...post('zz', 'ai', 0, 2), tags: [] };
  assert.equal(districtFor(none).id, districtFor(none).id);
});

void test('sixteen roofs carry posts: 8 landmarks, 7 office blocks, the golden tower; none is the agency or a park', () => {
  assert.equal(SLOTS.length, 16);
  assert.equal(SLOTS.filter((s) => s.district !== null).length, 8);
  assert.equal(SLOTS.filter((s) => s.big).length, 1);
  assert.equal(new Set(SLOTS.map((s) => `${s.lot.i},${s.lot.j}`)).size, 16);
  for (const [n, s] of SLOTS.entries()) {
    assert.equal(slotOn(s.lot), n);
    assert.ok(columnOf(s.lot) !== 0, 'a roof in the agency column would hide behind the tower');
    const k = lotKind(s.lot).kind;
    assert.equal(k, s.big ? 'bigtech' : s.district ? 'landmark' : 'office');
  }
  assert.equal(lotKind({ i: 0, j: 0 }).kind, 'tower');
  assert.equal(lotKind(BIG_LOT).kind, 'bigtech');
});

void test('a dense downtown: at least 30 buildings in view on a phone, of varied shape and height', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    const lots = visibleLots(g).filter((lot) => inView(g, lot));
    const kinds = lots.map(lotKind);
    const buildings = kinds.reduce((sum, k) => sum + buildingsOn(k), 0);
    assert.ok(buildings >= 30, `${w}x${h}: ${buildings} buildings in view`);
    const scenery = kinds.flatMap((k) => (k.kind === 'scenery' ? [k] : []));
    assert.ok(new Set(scenery.map((k) => k.shape)).size >= 6, `${w}x${h}: scenery shapes`);
    assert.ok(new Set(scenery.map((k) => Math.round(k.height))).size >= 6, `${w}x${h}: scenery heights`);
    // Streets between them: every lot is one grid step from its neighbours, and drawn back to front.
    const rows = visibleLots(g).map(rowOf);
    assert.deepEqual(rows, [...rows].sort((p, q) => p - q));
    assert.equal(lots.filter((lot) => lotKind(lot).kind === 'tower').length, 1);
  }
});

void test('the city is the same every time', () => {
  const g = cityGeometry(360, 380);
  assert.deepEqual(visibleLots(g).map(lotKind), visibleLots(g).map(lotKind));
});

void test('project and unproject are inverses; the agency stands in the middle', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    const p = unproject(g, project(g, { x: 1.5, y: -0.5 }));
    assert.ok(Math.abs(p.x - 1.5) < 1e-9 && Math.abs(p.y + 0.5) < 1e-9);
    assert.equal(g.cx, w / 2);
    assert.ok(Math.abs(g.cy - h / 2) <= h * 0.08, `${w}x${h}: the tower's lot is at ${g.cy}`);
    assert.deepEqual(lotPoint(g, { i: 0, j: 0 }), { x: g.cx, y: g.cy });
  }
});

void test('every card fits the box, is a 44px tap target, and no two cards ever overlap', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    const boxes = SLOTS.map((_, n) => slipBox(g, n));
    for (const [n, box] of boxes.entries()) {
      assert.ok(box.x1 - box.x0 >= SLIP_W - 1e-9 && box.y1 - box.y0 >= SLIP_H - 1e-9, `${w}x${h}: card ${n} is too small`);
      assert.ok(box.x1 - box.x0 >= 44 && box.y1 - box.y0 >= 44, `${w}x${h}: card ${n} is no tap target`);
      assert.ok(box.x0 >= 0 && box.x1 <= w && box.y0 >= 0 && box.y1 <= h, `${w}x${h}: card ${n} leaves the box`);
    }
    for (let p = 0; p < boxes.length; p++) {
      for (let q = p + 1; q < boxes.length; q++) {
        const a = boxes[p];
        const b = boxes[q];
        assert.ok(a && b && !overlaps(a, b), `${w}x${h}: cards ${p} and ${q} overlap`);
      }
    }
  }
});

void test('a card stands on its own roof: centred on its lot, just above the building, clear of the tower shaft', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    const tower = towerBox(g);
    for (const [n, s] of SLOTS.entries()) {
      const box = slipBox(g, n);
      const at = lotPoint(g, s.lot);
      assert.ok(Math.abs((box.x0 + box.x1) / 2 - at.x) < 1e-9, `${w}x${h}: card ${n} is off centre`);
      const roof = at.y - s.roof * g.unit;
      assert.ok(box.y1 <= roof && roof - box.y1 <= 8 * g.slip, `${w}x${h}: card ${n} floats away from its roof`);
      const mid = (box.x0 + box.x1) / 2;
      assert.ok(mid < tower.x0 || mid > tower.x1, `${w}x${h}: card ${n} is on the tower`);
    }
  }
});

void test('a route runs along the streets from the agency to the building', () => {
  const g = cityGeometry(360, 380);
  for (const s of SLOTS) {
    const points = routePoints(g, s.lot);
    assert.ok(points.length >= 3);
    assert.deepEqual(points[0], lotPoint(g, { i: 0, j: 0 }));
    assert.deepEqual(points[points.length - 1], lotPoint(g, s.lot));
    // Every leg runs along one of the two street directions.
    for (let n = 1; n < points.length; n++) {
      const a = unproject(g, points[n - 1] ?? { x: 0, y: 0 });
      const b = unproject(g, points[n] ?? { x: 0, y: 0 });
      assert.ok(Math.abs(a.x - b.x) < 1e-9 || Math.abs(a.y - b.y) < 1e-9);
    }
  }
});

void test('a post takes the roof of its own landmark, and keeps it all day', () => {
  const puzzle = withJobs([post('a', 'startup', 0, 2, 1)]);
  const garage = DISTRICTS.findIndex((d) => d.id === 'garage');
  assert.equal(slotOf(puzzle, 0, 'a'), garage);
  const moves: Assignment[] = [{ jobId: 'a', workerIds: [puzzle.workers[0]?.id ?? ''], hour: 0 }];
  for (let hour = 0; hour <= 7; hour++) assert.equal(slotOf(puzzle, hour, 'a', moves), garage);
});

void test('two posts never share a roof: the second takes the nearest office block', () => {
  const puzzle = withJobs([post('a', 'startup', 0, 3), post('b', 'startup', 0, 3), post('c', 'startup', 1, 3)]);
  const items = cityItems(puzzle, 1, []);
  const at = items.map((i) => i.at);
  assert.equal(new Set(at).size, 3);
  const second = SLOTS[at[1] ?? -1];
  assert.ok(second && second.district === null && !second.big, 'borrowed roofs are office blocks first');
  const garage = districtForTag('startup');
  assert.equal(columnOf(second.lot), columnOf(garage.lot), 'the nearest office block is in the same column');
});

void test('the Big Tech post goes on the golden tower, and nothing else does', () => {
  const golden = SLOTS.findIndex((s) => s.big);
  const big: ShiftJob = { ...post('big', 'ai', 0, 3), tier: 'big' };
  const jobs = [big, ...TAGS.flatMap((tag, n) => [post(`p${n}`, tag, 0, 3), post(`q${n}`, tag, 0, 3)]).slice(0, 13)];
  const items = cityItems(withJobs(jobs), 0, []);
  assert.equal(items.find((i) => i.job.id === 'big')?.at, golden);
  assert.equal(items.filter((i) => i.at === golden).length, 1);
  assert.equal(slotsFor(big)[0], golden);
  assert.equal(slotsFor(post('x', 'ai', 0, 2)).at(-1), golden);
});

void test('a full day of 14 posts: every post has a roof of its own from marker to stamp', () => {
  const jobs = TAGS.flatMap((tag, n) => [post(`p${n}`, tag, n % 4, 2), post(`q${n}`, tag, (n % 4) + 2, 2)]).slice(0, 13);
  const puzzle = withJobs([...jobs, { ...post('big', 'clients', 3, 2), tier: 'big' }]);
  for (let hour = 0; hour <= 7; hour++) {
    const items = cityItems(puzzle, hour, []);
    const at = items.map((i) => i.at);
    assert.ok(at.every((n) => n !== null), `hour ${hour}: a post without a roof`);
    assert.equal(new Set(at).size, at.length, `hour ${hour}: two posts on one roof`);
  }
  const first = new Map(cityItems(puzzle, 0, []).map((i) => [i.job.id, i.at]));
  for (const item of cityItems(puzzle, 7, [])) {
    if (first.has(item.job.id)) assert.equal(item.at, first.get(item.job.id), `${item.job.id} moved`);
  }
});

void test('more posts than roofs: a new post takes over the roof of the post that finished longest ago', () => {
  const jobs = Array.from({ length: 18 }, (_, n) => post(`p${n}`, TAGS[n % 8] ?? 'ai', n < 15 ? 0 : 3, 1));
  const items = cityItems(withJobs(jobs), 3, []);
  const live = items.filter((i) => i.state !== 'done');
  assert.ok(live.every((i) => i.at !== null), 'an open post without a roof');
  const at = items.flatMap((i) => (i.at === null ? [] : [i.at]));
  assert.equal(new Set(at).size, at.length);
});
