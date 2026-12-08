// Live hours: when posts pop up inside their hour, how the applicant count
// climbs, and the crowd's missed lines. All fixed per post.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayString, generatePuzzle } from '../../shared/engine.ts';
import type { DayModifiers } from '../../shared/types.ts';
import {
  CROWD_LINE_COUNT,
  HOUR_SECONDS,
  POP_BY_S,
  POP_FIRST_S,
  applicantCount,
  countLabel,
  crowdLine,
  finalApplicants,
  hasPopped,
  popSecond,
  popShare,
  secondsLeft,
  timeLeftLabel,
} from './liveHour.ts';

const NO_MODS: DayModifiers = { burntOutId: null, firedUpId: null };
const dayAt = (offset: number): string => dayString(new Date(Date.UTC(2026, 11, 7 + offset)));

const days = [0, 1, 2, 3, 4].map((d) => generatePuzzle(dayAt(d), NO_MODS));

void test('HOUR_SECONDS is the one knob for the length of an hour', () => {
  assert.equal(HOUR_SECONDS, 90);
});

void test('pop timing: every post of an hour within 20 s, the first about 1 s in, a few seconds apart, the same every time', () => {
  for (const p of days) {
    for (let hour = 0; hour <= 7; hour++) {
      const secs = p.jobs.filter((j) => j.arrives === hour).map((j) => popSecond(p.jobs, j));
      if (secs.length === 0) continue;
      const first = secs[0] ?? 0;
      assert.ok(first >= POP_FIRST_S && first <= POP_FIRST_S + 0.5, `first pop at ${first} s`);
      for (const s of secs) assert.ok(s < POP_BY_S, `pop at ${s} s`);
      for (let k = 1; k < secs.length; k++) {
        const gap = (secs[k] ?? 0) - (secs[k - 1] ?? 0);
        assert.ok(gap >= 2 && gap <= 9, `${gap} s between pops: one after another, a few seconds apart`);
      }
    }
    // 9am: both opening posts are up within the first few seconds.
    const nine = p.jobs.filter((j) => j.arrives === 0).map((j) => popSecond(p.jobs, j));
    assert.equal(nine.length, 2);
    assert.ok(Math.max(...nine) <= 6, `9am posts up by ${Math.max(...nine)} s`);
    for (const j of p.jobs) assert.equal(popShare(p.jobs, j), popSecond(p.jobs, j) / HOUR_SECONDS);
    const again = generatePuzzle(p.day, NO_MODS);
    assert.deepEqual(
      again.jobs.map((j) => popShare(again.jobs, j)),
      p.jobs.map((j) => popShare(p.jobs, j)),
      'every player gets the same timing'
    );
  }
  // Not every post pops at the same moment of its stretch.
  const p = days[0];
  assert.ok(p);
  const starts = new Set(p.jobs.map((j) => popShare(p.jobs, j).toFixed(3)));
  assert.ok(starts.size > p.jobs.length / 2);
});

void test('arrival rule: a post shows from its moment in its hour, and in every later hour', () => {
  const p = days[1];
  assert.ok(p);
  for (const job of p.jobs) {
    const at = popShare(p.jobs, job);
    assert.equal(hasPopped(p.jobs, job, job.arrives - 1, 0.99), false, 'never before its hour');
    assert.equal(hasPopped(p.jobs, job, job.arrives, at - 0.001), false);
    assert.equal(hasPopped(p.jobs, job, job.arrives, at), true);
    assert.equal(hasPopped(p.jobs, job, job.arrives + 1, 0), true);
    // A reload keeps a popped post up while the clock starts again.
    assert.equal(hasPopped(p.jobs, job, job.arrives, 0, new Set([job.id])), true);
  }
});

void test('a late pop still closes when the engine says: time left runs to the end of its last hour', () => {
  const p = days[2];
  assert.ok(p);
  for (const job of p.jobs) {
    const at = popShare(p.jobs, job);
    assert.equal(secondsLeft(job, job.arrives, at), Math.ceil((job.patience - at) * HOUR_SECONDS));
    assert.equal(secondsLeft(job, job.arrives + job.patience - 1, 1), 0);
  }
  assert.equal(timeLeftLabel(65), '1:05 left');
  assert.equal(timeLeftLabel(9), '0:09 left');
});

void test('applicant count: climbs while the post is open, from a handful to its final crowd, the same for everyone', () => {
  for (const p of days) {
    for (const job of p.jobs) {
      const at = popShare(p.jobs, job);
      const seen: number[] = [applicantCount(p.jobs, job, job.arrives, at)];
      for (let t = 0; t <= job.patience * 20; t++) {
        const hour = job.arrives + Math.floor(t / 20);
        const share = (t % 20) / 20;
        if (hour === job.arrives && share <= at) continue;
        seen.push(applicantCount(p.jobs, job, hour, share));
      }
      seen.push(applicantCount(p.jobs, job, job.arrives + job.patience - 1, 1));
      for (let k = 1; k < seen.length; k++) assert.ok((seen[k] ?? 0) >= (seen[k - 1] ?? 0), 'never goes down');
      assert.ok((seen[0] ?? 0) < 40, `starts small: ${seen[0]}`);
      assert.equal(seen[seen.length - 1], finalApplicants(job));
      assert.ok(finalApplicants(job) >= 380);
    }
  }
  assert.equal(countLabel(1204), '1,204');
});

void test('missed line: blames the crowd, with its final count, fixed per post', () => {
  assert.ok(CROWD_LINE_COUNT >= 6);
  const lines = new Set<string>();
  for (const p of days) {
    for (const job of p.jobs) {
      const line = crowdLine(job);
      assert.equal(line, crowdLine(job));
      assert.ok(line.includes(countLabel(finalApplicants(job))), line);
      assert.ok(line.length <= 110, `${line.length}: ${line}`);
      lines.add(line.replace(/[\d,]+/, 'N'));
    }
  }
  assert.ok(lines.size >= 4, 'the lines vary');
});

void test('pop timing: even a crowded hour has every post up by 20 s, in order', () => {
  const p = days[0];
  assert.ok(p);
  // Every post of the day in one hour: far more than any real hour.
  const crowd = p.jobs.map((j) => ({ ...j, arrives: 3 }));
  const secs = crowd.map((j) => popSecond(crowd, j));
  for (let k = 1; k < secs.length; k++) assert.ok((secs[k] ?? 0) > (secs[k - 1] ?? 0));
  assert.ok(Math.max(...secs) < POP_BY_S, `last pop at ${Math.max(...secs)} s`);
});
