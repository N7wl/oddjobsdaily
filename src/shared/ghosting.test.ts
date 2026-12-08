// R3 ghosting: a rejection that missed by a wide margin gets no email.
// docs/RECRUITER_SPEC.md R3.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NO_REPLY_LINES } from './content/noReply.ts';
import {
  allApplicants,
  applicantStates,
  buildShareText,
  generatePuzzle,
  ghostedFor,
  outcomeFor,
  scoreShift,
} from './engine.ts';
import { NO_MODS, applicant, dayAt, must, post, puzzleOf, rolled } from './fixtures.test.ts';
import { sensiblePlan } from './sensible.ts';
import type { Assignment, Puzzle } from './types.ts';

const send = (jobId: string, workerIds: string[], hour: number): Assignment => ({ jobId, workerIds, hour });

void test('ghostedFor: only rejections, and only the top quarter of the missed range', () => {
  for (let fit = 0; fit <= 100; fit++) {
    for (let roll = 0; roll < 100; roll++) {
      if (roll < fit) assert.equal(ghostedFor(fit, roll), false, `a hire never ghosts (${fit}, ${roll})`);
    }
  }
  assert.equal(ghostedFor(0, 74), false);
  assert.equal(ghostedFor(0, 75), true);
  assert.equal(ghostedFor(43, 94), true);
  assert.equal(ghostedFor(43, 60), false);
  // A near miss is a plain rejection with an email.
  assert.equal(ghostedFor(90, 90), false);
});

void test('the same send gives the same result: rating, ghosting and line', () => {
  for (let offset = 0; offset < 10; offset++) {
    const day = dayAt(offset);
    const a = generatePuzzle(day, NO_MODS);
    const b = generatePuzzle(day, NO_MODS);
    for (const job of a.jobs.filter((j) => !j.team)) {
      for (const w of allApplicants(a)) {
        const twin = must(allApplicants(b).find((x) => x.id === w.id));
        const jobB = must(b.jobs.find((j) => j.id === job.id));
        assert.deepEqual(outcomeFor([w], job), outcomeFor([twin], jobB));
      }
    }
  }
});

void test('about a quarter of rejections are ghostings over 60 days', () => {
  let rejected = 0;
  let ghosted = 0;
  for (let offset = 0; offset < 60; offset++) {
    const day = dayAt(offset);
    const p: Puzzle = generatePuzzle(day, NO_MODS);
    // Every single send of the day, and the sensible player's real shift.
    for (const job of p.jobs.filter((j) => !j.team)) {
      for (const w of allApplicants(p)) {
        const o = outcomeFor([w], job);
        if (o.rating !== 'rejected') continue;
        rejected++;
        if (o.ghosted) ghosted++;
      }
    }
    for (const jr of scoreShift(p, sensiblePlan(p)).jobs) {
      for (const o of jr.outcomes) {
        if (o.ghosted) assert.equal(o.rating, 'rejected');
        if (o.ghosted) assert.equal(o.earned, 0);
      }
    }
  }
  const share = ghosted / rejected;
  assert.ok(rejected > 1000, `${rejected} rejections`);
  assert.ok(share > 0.2 && share < 0.3, `ghosted ${ghosted} of ${rejected} rejections (${share.toFixed(3)})`);
});

void test('a ghosting pays like a rejection, says "no reply" and keeps the trait hidden', () => {
  const z = applicant('z', [1, 1, 1]);
  const ghost = rolled(post('g', { muscle: 4 }), [[['z'], (roll) => ghostedFor(25, roll)]]);
  const plain = rolled(post('r', { muscle: 4 }), [[['z'], (roll) => roll >= 25 && !ghostedFor(25, roll)]]);

  const pg = puzzleOf([z], [], [ghost]);
  const plays = [send('g', ['z'], 0)];
  const jr = must(scoreShift(pg, plays).jobs[0]);
  const o = must(jr.outcomes[0]);
  assert.equal(o.rating, 'rejected');
  assert.equal(o.ghosted, true);
  assert.equal(o.earned, 0);
  assert.equal(jr.earned, 0);
  assert.ok(o.line.startsWith('No reply.'), o.line);
  assert.ok(!o.line.includes('flopped'), 'no trait feedback in a ghosting');
  const back = must(applicantStates(pg, plays, 1).find((s) => s.workerId === 'z'));
  assert.equal(back.where, 'lobby');
  assert.equal(back.traitKnown, false);

  // The same applicant, rejected with an email: the trait is revealed.
  const pr = puzzleOf([z], [], [plain]);
  const playsR = [send('r', ['z'], 0)];
  assert.equal(must(scoreShift(pr, playsR).jobs[0]?.outcomes[0]).ghosted, false);
  assert.equal(must(applicantStates(pr, playsR, 1).find((s) => s.workerId === 'z')).traitKnown, true);
});

void test('a ghosting gets its own square in the share text', () => {
  const z = applicant('z', [1, 1, 1]);
  const ghost = rolled(post('g', { muscle: 4 }), [[['z'], (roll) => ghostedFor(25, roll)]]);
  const p = puzzleOf([z], [], [ghost]);
  const text = buildShareText(p, scoreShift(p, [send('g', ['z'], 0)]));
  assert.ok(text.includes('⬜'), text);
  assert.ok(!text.includes('🟥'), text);
});

void test('no-reply lines: at least 8, distinct, short, and they start with "No reply."', () => {
  assert.ok(NO_REPLY_LINES.length >= 8);
  assert.equal(new Set(NO_REPLY_LINES).size, NO_REPLY_LINES.length);
  for (const line of NO_REPLY_LINES) {
    assert.ok(line.startsWith('No reply.'), line);
    assert.ok(line.length <= 70, line);
  }
});
