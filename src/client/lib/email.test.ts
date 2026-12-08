import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CLIFF_MS,
  EMAIL_CLIFFHANGERS,
  EMAIL_NOBODY,
  EMAIL_OPENERS,
  EMAIL_SENDERS,
  PARAGRAPH_MS,
  STAMP_MIN_BEAT_MS,
  TYPE_MS,
  bodyLength,
  emailFrame,
  emailMs,
  emailSender,
  emailSubject,
  emailWording,
  stampSchedule,
  stampTension,
} from './email.ts';

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2027-01-01', '2027-02-28'];

void test('wording: at least 6 openers and 6 cliffhangers, all different, none gives the result away', () => {
  assert.ok(EMAIL_OPENERS.length >= 6, `${EMAIL_OPENERS.length} openers`);
  assert.ok(EMAIL_CLIFFHANGERS.length >= 6, `${EMAIL_CLIFFHANGERS.length} cliffhangers`);
  assert.equal(new Set(EMAIL_OPENERS).size, EMAIL_OPENERS.length, 'an opener repeats');
  assert.equal(new Set(EMAIL_CLIFFHANGERS).size, EMAIL_CLIFFHANGERS.length, 'a cliffhanger repeats');
  assert.ok(EMAIL_SENDERS.length >= 3);
  const tells = /\b(hired?|offer|reject\w*|unfortunately|regret|pleased|delighted|congratulat\w*|sorry|not (be )?mov\w+|welcome)\b/i;
  for (const text of [...EMAIL_OPENERS, ...EMAIL_CLIFFHANGERS]) {
    assert.equal(tells.exec(text), null, `"${text}" gives the result away`);
    assert.ok(text.length <= 80, `"${text}" is ${text.length} characters`);
    assert.ok(!/[\p{Extended_Pictographic}\p{Cc}]/u.test(text), `"${text}": emoji or control character`);
  }
  for (const text of EMAIL_CLIFFHANGERS) assert.ok(text.endsWith('...'), `"${text}" does not stop on a cliffhanger`);
  for (const text of EMAIL_OPENERS) {
    const used = [...text.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]);
    assert.deepEqual(used.filter((u) => u !== 'names' && u !== 'client'), [], `"${text}" uses another placeholder`);
  }
  assert.equal(tells.exec(EMAIL_NOBODY), null);
});

void test('wording: no opener and no cliffhanger repeats within a run of cards as long as its list, on any day', () => {
  for (const day of DAYS) {
    for (let from = 0; from < 30; from++) {
      const openers = Array.from({ length: EMAIL_OPENERS.length }, (_, i) => emailWording(day, from + i, 'Mogger', 'Acme').opener);
      assert.equal(new Set(openers).size, EMAIL_OPENERS.length, `${day}: an opener repeats from card ${from}`);
      const cliffs = Array.from({ length: EMAIL_CLIFFHANGERS.length }, (_, i) => emailWording(day, from + i, 'Mogger', 'Acme').cliffhanger);
      assert.equal(new Set(cliffs).size, EMAIL_CLIFFHANGERS.length, `${day}: a cliffhanger repeats from card ${from}`);
    }
  }
  // Two cards in a row never share either part.
  const a = emailWording('2026-12-09', 3, 'Mogger', 'Acme');
  const b = emailWording('2026-12-09', 4, 'Mogger', 'Acme');
  assert.notEqual(a.opener, b.opener);
  assert.notEqual(a.cliffhanger, b.cliffhanger);
});

void test('wording: the same card always reads the same, placeholders are filled, days start in different places', () => {
  assert.deepEqual(emailWording('2026-12-09', 2, 'Mogger', 'Acme'), emailWording('2026-12-09', 2, 'Mogger', 'Acme'));
  for (let order = 0; order < 20; order++) {
    const w = emailWording('2026-12-09', order, 'Ada, Bo and Cy', 'Hearth & Hustle');
    assert.equal(/\{[a-z]+\}/.exec(w.opener + w.cliffhanger), null, `card ${order} has a placeholder left`);
  }
  const firsts = new Set(Array.from({ length: 40 }, (_, d) => emailWording(`2027-03-${d + 1}`, 0, 'A', 'B').opener));
  assert.ok(firsts.size >= 4, 'every day starts on the same opener');
  assert.equal(emailSubject('Senior Button Mover', 'Mogger'), 'Re: Mogger for Senior Button Mover');
  assert.equal(emailSubject('Senior Button Mover', null), 'Position closed: Senior Button Mover');
  assert.equal(emailSender('Acme', 'job-1'), emailSender('Acme', 'job-1'));
  assert.ok(emailSender('Acme', 'job-1').startsWith('Acme '));
});

/** Share of the hover spent on HIRED, in percent. */
const hiredShare = (fit: number, key: string): number => {
  const s = stampSchedule(fit, key);
  const on = s.beats.filter((b) => b.face === 'hired').reduce((sum, b) => sum + b.ms, 0);
  return (100 * on) / s.ms;
};

const flips = (fit: number, key: string): number => {
  const { beats } = stampSchedule(fit, key);
  return beats.filter((b, i) => i > 0 && beats[i - 1]?.face !== b.face).length;
};

const maxTilt = (fit: number, key: string): number =>
  Math.max(...stampSchedule(fit, key).beats.map((b) => Math.abs(b.tilt)));

void test('stamp: the time on HIRED is about the fit %, for every fit', () => {
  for (let fit = 0; fit <= 100; fit++) {
    for (const key of ['post-a:w1', 'post-b:w2', 'team:x+y+z']) {
      const share = hiredShare(fit, key);
      assert.ok(Math.abs(share - fit) <= 10, `fit ${fit} (${key}): HIRED shows ${share.toFixed(1)}% of the time`);
    }
  }
});

void test('stamp: 100% never shows REJECTED, 0% never shows HIRED, anything between shows both', () => {
  for (const key of ['a', 'b', 'c']) {
    assert.ok(stampSchedule(100, key).beats.every((b) => b.face === 'hired'));
    assert.ok(stampSchedule(0, key).beats.every((b) => b.face === 'rejected'));
    for (const fit of [1, 5, 40, 50, 90, 99]) {
      const faces = new Set(stampSchedule(fit, key).beats.map((b) => b.face));
      assert.equal(faces.size, 2, `fit ${fit}: only one face`);
    }
  }
});

void test('stamp: a 40% fit flips more, tilts harder and hovers longer than a 90% fit; it leans to the likely side', () => {
  for (const key of ['a', 'b', 'c', 'd']) {
    assert.ok(flips(40, key) > flips(90, key), `${key}: flips`);
    assert.ok(maxTilt(40, key) > maxTilt(90, key) + 1.5, `${key}: tilt`);
    assert.ok(maxTilt(50, key) <= 9 && maxTilt(100, key) <= 2, `${key}: the stamp never tilts out of its row`);
    assert.ok(stampSchedule(40, key).ms > stampSchedule(90, key).ms, `${key}: length`);
    // The hover starts and ends on the likely side.
    for (const [fit, likely] of [[90, 'hired'], [60, 'hired'], [40, 'rejected'], [5, 'rejected']] as const) {
      const { beats } = stampSchedule(fit, key);
      assert.equal(beats[0]?.face, likely, `fit ${fit}: first face`);
      assert.equal(beats[beats.length - 1]?.face, likely, `fit ${fit}: last face`);
    }
    // 5% mostly shows REJECTED, 90% mostly HIRED.
    assert.ok(hiredShare(5, key) <= 15);
    assert.ok(hiredShare(90, key) >= 80);
  }
  assert.equal(stampTension(50), 1);
  assert.equal(stampTension(0), 0);
  assert.equal(stampTension(100), 0);
  assert.ok(stampTension(40) > stampTension(90));
});

void test('stamp: every face shows long enough to read, the hover is short, and the same card always wobbles the same', () => {
  for (let fit = 0; fit <= 100; fit += 5) {
    const s = stampSchedule(fit, 'k');
    assert.ok(s.beats.length >= 3 && s.beats.length % 2 === 1, `fit ${fit}: ${s.beats.length} beats`);
    for (const b of s.beats) assert.ok(b.ms >= STAMP_MIN_BEAT_MS, `fit ${fit}: a beat of ${b.ms} ms`);
    assert.equal(s.ms, s.beats.reduce((sum, b) => sum + b.ms, 0));
    assert.ok(s.ms >= 500 && s.ms <= 2200, `fit ${fit}: hover of ${s.ms} ms`);
    assert.deepEqual(s, stampSchedule(fit, 'k'));
  }
  // The schedule knows the fit and nothing else: the roll is not an input, so it cannot leak or bend the result.
  assert.equal(stampSchedule.length, 2);
});

void test('timeline: types the opener, waits, types the cliffhanger, waits, hovers, then is done', () => {
  const wording = emailWording('2026-12-09', 0, 'Mogger', 'Acme');
  const schedule = stampSchedule(40, 'k');
  const all = bodyLength(wording);
  const first = wording.opener.length + 1;
  assert.deepEqual(emailFrame(wording, schedule, 0), { typed: 0, stamp: null, done: false });
  assert.deepEqual(emailFrame(wording, schedule, -50), { typed: 0, stamp: null, done: false });
  assert.equal(emailFrame(wording, schedule, first * TYPE_MS + PARAGRAPH_MS / 2).typed, first);
  const typingEnd = all * TYPE_MS + PARAGRAPH_MS;
  assert.deepEqual(emailFrame(wording, schedule, typingEnd + CLIFF_MS / 2), { typed: all, stamp: null, done: false });
  assert.deepEqual(emailFrame(wording, schedule, typingEnd + CLIFF_MS + 1).stamp, schedule.beats[0]);
  const total = emailMs(wording, schedule);
  assert.equal(total, typingEnd + CLIFF_MS + schedule.ms);
  assert.deepEqual(emailFrame(wording, schedule, total - 1).stamp, schedule.beats[schedule.beats.length - 1]);
  assert.deepEqual(emailFrame(wording, schedule, total), { typed: all, stamp: null, done: true });
  assert.deepEqual(emailFrame(wording, schedule, total + 5000), { typed: all, stamp: null, done: true });
  // Typing never goes backwards and the whole thing stays short.
  let before = 0;
  for (let t = 0; t <= total; t += 7) {
    const { typed } = emailFrame(wording, schedule, t);
    assert.ok(typed >= before && typed <= all, `typed ${typed} at ${t} ms`);
    before = typed;
  }
  for (let order = 0; order < 12; order++) {
    for (const fit of [0, 40, 50, 90, 100]) {
      const w = emailWording('2026-12-09', order, 'Ada, Bo and Cy', 'Hearth & Hustle Limited Co');
      const ms = emailMs(w, stampSchedule(fit, 'k'));
      assert.ok(ms <= 5500, `card ${order} at ${fit}%: ${ms} ms`);
    }
  }
});
