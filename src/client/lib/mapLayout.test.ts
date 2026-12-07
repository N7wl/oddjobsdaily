/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Assignment, ShiftJob, Tag } from '../../shared/types';
import {
  AGENCY,
  FOOTPRINT_DOWN,
  FOOTPRINT_UP,
  FOOTPRINT_W,
  ICON_BOX_DOWN,
  ICON_BOX_UP,
  ICON_BOX_W,
  LANDMARKS,
  MAP_REF_H,
  MAP_REF_W,
  type Point,
  landmarkForTag,
  mapItems,
  mapScale,
} from './mapLayout.ts';

const TAGS: Tag[] = [
  'animals',
  'water',
  'heights',
  'kids',
  'tech',
  'food',
  'spooky',
  'crowds',
];

type Box = { x0: number; y0: number; x1: number; y1: number; what: string };

const box = (p: Point, w: number, up: number, down: number, what: string): Box => {
  const cx = p.x * MAP_REF_W;
  const cy = p.y * MAP_REF_H;
  return { x0: cx - w / 2, y0: cy - up, x1: cx + w / 2, y1: cy + down, what };
};

const overlaps = (a: Box, b: Box): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const job = (
  id: string,
  tag: Tag,
  arrives: number,
  patience: number,
  duration: 1 | 2 | 3 | 4 = 1
): ShiftJob => ({
  id,
  title: `Job ${id}`,
  client: 'Client',
  blurb: 'Blurb.',
  why: 'Why.',
  tags: [tag],
  needs: { muscle: 3 },
  teamMax: 1,
  duration,
  pay: 40,
  lines: { great: '', ok: '', messy: '', disaster: '', missed: '' },
  arrives,
  patience,
});

void test('one landmark per tag, three spots each', () => {
  assert.equal(LANDMARKS.length, 8);
  for (const tag of TAGS) assert.equal(landmarkForTag(tag).tag, tag);
  for (const l of LANDMARKS) assert.equal(l.spots.length, 3);
});

void test('nothing on the map overlaps at the smallest sheet', () => {
  const boxes: Box[] = [
    box(AGENCY, 2 * ICON_BOX_W, 2 * ICON_BOX_UP, 2 * ICON_BOX_DOWN, 'agency'),
    ...LANDMARKS.flatMap((l) => [
      box(l.icon, ICON_BOX_W, ICON_BOX_UP, ICON_BOX_DOWN, `${l.id} drawing`),
      ...l.spots.map((s, i) =>
        box(s, FOOTPRINT_W, FOOTPRINT_UP, FOOTPRINT_DOWN, `${l.id} spot ${i}`)
      ),
    ]),
  ];
  for (const b of boxes) {
    assert.ok(b.x0 >= 0 && b.y0 >= 0, `${b.what} starts off the sheet`);
    assert.ok(b.x1 <= MAP_REF_W && b.y1 <= MAP_REF_H, `${b.what} runs off the sheet`);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a && b) assert.ok(!overlaps(a, b), `${a.what} overlaps ${b.what}`);
    }
  }
});

void test('a job is pinned on the landmark of its first tag', () => {
  const j = { ...job('a', 'food', 0, 2), tags: ['food', 'crowds'] satisfies Tag[] };
  const [item] = mapItems([j], 0, []);
  assert.equal(item?.home.id, 'bakery');
  assert.equal(LANDMARKS[item?.at.landmark ?? -1]?.id, 'bakery');
});

void test('slip states follow the clock', () => {
  const j = job('a', 'water', 1, 2, 2);
  const a: Assignment = { jobId: 'a', workerIds: ['w'], hour: 2 };
  const stateAt = (h: number, as: Assignment[]) =>
    mapItems([j], h, as)[0]?.state ?? null;
  assert.equal(stateAt(0, []), 'preview');
  assert.equal(stateAt(1, []), 'open');
  assert.equal(stateAt(2, []), 'open');
  assert.equal(stateAt(3, []), null); // expired
  assert.equal(stateAt(2, [a]), 'sent');
  assert.equal(stateAt(3, [a]), 'out');
  assert.equal(stateAt(4, [a]), 'back');
  assert.equal(stateAt(5, [a]), null);
});

void test('spots are never shared and a slip keeps its spot', () => {
  // Five jobs on the farm at once: three on the farm, two borrow nearby.
  const jobs = [
    job('a', 'animals', 0, 2),
    job('b', 'animals', 0, 2),
    job('c', 'animals', 1, 2),
    job('d', 'animals', 1, 2),
    job('e', 'animals', 1, 1),
  ];
  const seen = new Map<string, string>();
  for (let h = 0; h <= 3; h++) {
    const items = mapItems(jobs, h, []);
    const keys = items.map((i) => `${i.at.landmark}:${i.at.spot}`);
    assert.equal(new Set(keys).size, keys.length, `shared spot at hour ${h}`);
    for (const i of items) {
      const key = `${i.at.landmark}:${i.at.spot}`;
      const before = seen.get(i.job.id);
      if (before !== undefined) assert.equal(key, before, `${i.job.id} moved`);
      seen.set(i.job.id, key);
    }
  }
  const atOne = mapItems(jobs, 1, []);
  const farm = LANDMARKS.findIndex((l) => l.id === 'farm');
  assert.equal(atOne.filter((i) => i.at.landmark === farm).length, 3);
  assert.equal(atOne.length, 5);
});

void test('a job that leaves frees its spot for the next one', () => {
  const jobs = [
    job('a', 'kids', 0, 1),
    job('b', 'kids', 0, 1),
    job('c', 'kids', 0, 1),
    job('d', 'kids', 2, 1),
  ];
  const items = mapItems(jobs, 2, []);
  assert.deepEqual(
    items.map((i) => i.job.id),
    ['d']
  );
  assert.equal(items[0]?.at.spot, 0);
});

void test('small sheets shrink, phone sheets do not', () => {
  assert.equal(mapScale(MAP_REF_W, MAP_REF_H), 1);
  assert.equal(mapScale(500, 900), 1);
  assert.ok(mapScale(300, 440) < 1);
});
