/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Assignment, Puzzle, ShiftJob, Tag } from '../../shared/types.ts';
import {
  type Box,
  DISTRICTS,
  MAP_REF_H,
  MAP_REF_W,
  SLIP_H,
  SLIP_W,
  SPOTS_PER_DISTRICT,
  blockOf,
  buildingBox,
  buildingPoint,
  cityGeometry,
  cityItems,
  districtFor,
  districtForTag,
  finishedAt,
  project,
  routePoints,
  slipBox,
  towerBox,
  unproject,
} from './cityLayout.ts';
import { NINE_AM, testPuzzle } from './testShift.ts';

const TAGS: Tag[] = ['startup', 'legacy', 'meetings', 'office', 'remote', 'ai', 'oncall', 'clients'];

/** The map's box on the phones and the desktop window the game is checked at. */
const SIZES: [number, number][] = [
  [MAP_REF_W, MAP_REF_H],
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

const spotOf = (puzzle: Puzzle, hour: number, id: string, moves: Assignment[] = []): string | null => {
  const at = cityItems(puzzle, hour, moves).find((i) => i.job.id === id)?.at;
  return at ? `${at.district}:${at.spot}` : null;
};

void test('one district per tag, on its own city block', () => {
  assert.equal(DISTRICTS.length, 8);
  for (const tag of TAGS) assert.equal(districtForTag(tag).tag, tag);
  const blocks = DISTRICTS.map((d) => `${blockOf(d).x},${blockOf(d).y}`);
  assert.equal(new Set(blocks).size, 8);
  assert.ok(!blocks.includes('0,0'), 'a district stands on the agency block');
  for (const d of DISTRICTS) {
    const b = blockOf(d);
    assert.ok(Number.isInteger(b.x) && Number.isInteger(b.y), `${d.id} is off the grid`);
  }
});

void test('project and unproject agree', () => {
  const g = cityGeometry(390, 500);
  const p = unproject(g, project(g, { x: 1.5, y: -0.5 }));
  assert.ok(Math.abs(p.x - 1.5) < 1e-9 && Math.abs(p.y + 0.5) < 1e-9);
});

void test('slips are tap targets on a phone and nothing overlaps at any size', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    assert.ok(g.slip >= 1, `slips shrink at ${w}x${h}`);
    assert.ok(SLIP_W * g.slip >= 44 && SLIP_H * g.slip >= 44);
    const boxes: { box: Box; what: string }[] = [
      { box: towerBox(g), what: 'tower' },
      ...DISTRICTS.flatMap((d, district) => [
        { box: buildingBox(g, d), what: `${d.id} building` },
        ...Array.from({ length: SPOTS_PER_DISTRICT }, (_, spot) => ({
          box: slipBox(g, { district, spot }),
          what: `${d.id} spot ${spot}`,
        })),
      ]),
    ];
    for (const { box, what } of boxes) {
      assert.ok(box.x0 >= 0 && box.y0 >= 0, `${what} starts off the map at ${w}x${h}`);
      assert.ok(box.x1 <= w && box.y1 <= h, `${what} runs off the map at ${w}x${h}`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a && b) assert.ok(!overlaps(a.box, b.box), `${a.what} overlaps ${b.what} at ${w}x${h}`);
      }
    }
  }
});

void test('a smaller box shrinks the slips instead of overlapping them', () => {
  assert.ok(cityGeometry(300, 300).slip < 1);
  assert.equal(cityGeometry(MAP_REF_W, MAP_REF_H).slip, 1);
  assert.equal(cityGeometry(2000, 2000).slip, 1.25);
});

void test('a post is pinned beside the building of its first tag', () => {
  const job = { ...post('a', 'ai', 0, 2), tags: ['ai', 'clients'] satisfies Tag[] };
  const [item] = cityItems(withJobs([job]), 0, []);
  assert.equal(item?.home.id, 'factory');
  assert.equal(DISTRICTS[item?.at?.district ?? -1]?.id, 'factory');
  assert.equal(districtFor(job).id, 'factory');
});

void test('spots are never shared, and a slip keeps its spot from marker to interview', () => {
  // Five posts for the garage at once: two beside it, three borrow nearby.
  const jobs = [
    post('a', 'startup', 0, 2),
    post('b', 'startup', 0, 2),
    post('c', 'startup', 1, 2),
    post('d', 'startup', 1, 2),
    post('e', 'startup', 1, 1),
  ];
  const puzzle = withJobs(jobs);
  const seen = new Map<string, string>();
  for (let h = 0; h <= 2; h++) {
    const items = cityItems(puzzle, h, []).filter((i) => i.at !== null);
    const keys = items.map((i) => `${i.at?.district}:${i.at?.spot}`);
    assert.equal(new Set(keys).size, keys.length, `shared spot at hour ${h}`);
    for (const i of items) {
      const key = `${i.at?.district}:${i.at?.spot}`;
      const before = seen.get(i.job.id);
      if (before !== undefined) assert.equal(key, before, `${i.job.id} moved`);
      seen.set(i.job.id, key);
    }
  }
  const garage = DISTRICTS.findIndex((d) => d.id === 'garage');
  const atOne = cityItems(puzzle, 1, []);
  assert.equal(atOne.filter((i) => i.at?.district === garage).length, 2);
  assert.equal(atOne.filter((i) => i.at !== null).length, 5);
  // Borrowed spots are on the garage's own side of the tower.
  for (const i of atOne) {
    assert.equal(DISTRICTS[i.at?.district ?? -1]?.side, DISTRICTS[garage]?.side);
  }
});

void test('a slip keeps its spot when people are sent, whatever came before', () => {
  const puzzle = testPuzzle();
  const before = spotOf(puzzle, 0, 'p1');
  assert.notEqual(before, null);
  assert.equal(spotOf(puzzle, 0, 'p1', NINE_AM), before);
  // p3 arrives at 10am: a marker at 9am, the same spot at 10am.
  const marker = cityItems(puzzle, 0, []).find((i) => i.job.id === 'p3');
  assert.equal(marker?.state, 'preview');
  assert.equal(spotOf(puzzle, 1, 'p3', NINE_AM), spotOf(puzzle, 0, 'p3'));
});

void test('a finished post leaves its spot and is listed on its building', () => {
  const puzzle = testPuzzle();
  const items = cityItems(puzzle, 1, NINE_AM);
  const p1 = items.find((i) => i.job.id === 'p1');
  assert.equal(p1?.state, 'done');
  assert.equal(p1?.at, null);
  assert.deepEqual(
    finishedAt(items, districtForTag('legacy')).map((i) => i.job.id),
    ['p1']
  );
  // Its spot is free for the next post of that district.
  const next = withJobs([post('a', 'legacy', 0, 1), post('b', 'legacy', 2, 1)]);
  assert.equal(spotOf(next, 2, 'b'), spotOf(next, 0, 'a'));
});

void test('a route runs from the tower to the building along the streets', () => {
  for (const [w, h] of SIZES) {
    const g = cityGeometry(w, h);
    for (const d of DISTRICTS) {
      const points = routePoints(g, d);
      const first = points[0];
      const last = points[points.length - 1];
      assert.deepEqual(first, { x: g.cx, y: g.cy });
      assert.deepEqual(last, buildingPoint(g, d));
      assert.ok(points.length >= 2 && points.length <= 5);
      for (const p of points) {
        assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h, `${d.id} route leaves the map at ${w}x${h}`);
      }
      // Every corner on the way is a street crossing: half-way between blocks.
      for (const p of points.slice(1, -1)) {
        const world = unproject(g, p);
        const onStreet = (n: number) => Math.abs(Math.abs(n % 1) - 0.5) < 1e-6;
        assert.ok(onStreet(world.x) || onStreet(world.y), `${d.id} route cuts through a block`);
      }
    }
  }
});

void test('the Big Tech post is a tall tower: both spots of one district, shared with nobody', () => {
  const big = (id: string, tag: Tag, arrives: number): ShiftJob => ({ ...post(id, tag, arrives, 2), tier: 'big' });
  const garage = DISTRICTS.findIndex((d) => d.id === 'garage');
  // Its own district is free: the tower stands there, on the upper spot, and holds the lower one too.
  const alone = withJobs([big('g', 'startup', 0), post('a', 'startup', 0, 2), post('b', 'startup', 1, 2)]);
  for (let h = 0; h <= 1; h++) {
    const items = cityItems(alone, h, []);
    const tower = items.find((i) => i.job.id === 'g');
    assert.equal(tower?.tall, true);
    assert.deepEqual(tower?.at, { district: garage, spot: 0 });
    const others = items.filter((i) => i.job.id !== 'g' && i.at !== null);
    assert.ok(others.length > 0 && others.every((i) => !i.tall && i.at?.district !== garage), `a slip under the tower at hour ${h}`);
  }
  // One spot of its district is taken first: the tower borrows the nearest district with both free.
  const late = withJobs([post('a', 'startup', 0, 2), big('g', 'startup', 1)]);
  const moved = cityItems(late, 1, []).find((i) => i.job.id === 'g');
  assert.equal(moved?.tall, true);
  assert.equal(moved?.at?.spot, 0);
  assert.notEqual(moved?.at?.district, garage);
  assert.equal(DISTRICTS[moved?.at?.district ?? -1]?.side, DISTRICTS[garage]?.side);
  // No district has both spots free: a tower one slip high, on a spot of its own.
  const full = withJobs([...TAGS.map((tag, i) => post(`n${i}`, tag, 0, 2)), big('g', 'startup', 1)]);
  const items = cityItems(full, 1, []).filter((i) => i.at !== null);
  const short = items.find((i) => i.job.id === 'g');
  assert.equal(short?.tall, false);
  const keys = items.map((i) => `${i.at?.district}:${i.at?.spot}`);
  assert.equal(new Set(keys).size, keys.length);
  // A normal post is never tall.
  assert.ok(cityItems(testPuzzle(), 0, []).every((i) => !i.tall));
});
