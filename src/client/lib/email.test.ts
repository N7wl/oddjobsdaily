import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CLIFF_MS,
  EMAIL_CLIFFHANGERS,
  EMAIL_NOBODY,
  EMAIL_OPENERS,
  EMAIL_SENDERS,
  PARAGRAPH_MS,
  TYPE_MS,
  bodyLength,
  emailFrame,
  emailMs,
  emailSender,
  emailSubject,
  emailWording,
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
      const openers = Array.from({ length: EMAIL_OPENERS.length }, (_, i) => emailWording(day, from + i, 'Tariq', 'Acme').opener);
      assert.equal(new Set(openers).size, EMAIL_OPENERS.length, `${day}: an opener repeats from card ${from}`);
      const cliffs = Array.from({ length: EMAIL_CLIFFHANGERS.length }, (_, i) => emailWording(day, from + i, 'Tariq', 'Acme').cliffhanger);
      assert.equal(new Set(cliffs).size, EMAIL_CLIFFHANGERS.length, `${day}: a cliffhanger repeats from card ${from}`);
    }
  }
  // Two cards in a row never share either part.
  const a = emailWording('2026-12-09', 3, 'Tariq', 'Acme');
  const b = emailWording('2026-12-09', 4, 'Tariq', 'Acme');
  assert.notEqual(a.opener, b.opener);
  assert.notEqual(a.cliffhanger, b.cliffhanger);
});

void test('wording: the same card always reads the same, placeholders are filled, days start in different places', () => {
  assert.deepEqual(emailWording('2026-12-09', 2, 'Tariq', 'Acme'), emailWording('2026-12-09', 2, 'Tariq', 'Acme'));
  for (let order = 0; order < 20; order++) {
    const w = emailWording('2026-12-09', order, 'Ada, Bo and Cy', 'Hearth & Hustle');
    assert.equal(/\{[a-z]+\}/.exec(w.opener + w.cliffhanger), null, `card ${order} has a placeholder left`);
  }
  const firsts = new Set(Array.from({ length: 40 }, (_, d) => emailWording(`2027-03-${d + 1}`, 0, 'A', 'B').opener));
  assert.ok(firsts.size >= 4, 'every day starts on the same opener');
  assert.equal(emailSubject('Senior Button Mover', 'Tariq'), 'Re: Tariq for Senior Button Mover');
  assert.equal(emailSubject('Senior Button Mover', null), 'Position closed: Senior Button Mover');
  assert.equal(emailSender('Acme', 'job-1'), emailSender('Acme', 'job-1'));
  assert.ok(emailSender('Acme', 'job-1').startsWith('Acme '));
});

void test('timeline: types the opener, waits, types the cliffhanger, waits, then the stamp comes down once', () => {
  const wording = emailWording('2026-12-09', 0, 'Tariq', 'Acme');
  const all = bodyLength(wording);
  const first = wording.opener.length + 1;
  assert.deepEqual(emailFrame(wording, 0), { typed: 0, done: false });
  assert.deepEqual(emailFrame(wording, -50), { typed: 0, done: false });
  assert.equal(emailFrame(wording, first * TYPE_MS + PARAGRAPH_MS / 2).typed, first);
  const typingEnd = all * TYPE_MS + PARAGRAPH_MS;
  assert.deepEqual(emailFrame(wording, typingEnd + CLIFF_MS / 2), { typed: all, done: false });
  const total = emailMs(wording);
  assert.equal(total, typingEnd + CLIFF_MS);
  assert.deepEqual(emailFrame(wording, total - 1), { typed: all, done: false });
  assert.deepEqual(emailFrame(wording, total), { typed: all, done: true });
  assert.deepEqual(emailFrame(wording, total + 5000), { typed: all, done: true });
  // Typing never goes backwards, and once done it stays done.
  let before = 0;
  let wasDone = false;
  for (let t = 0; t <= total + 100; t += 7) {
    const { typed, done } = emailFrame(wording, t);
    assert.ok(typed >= before && typed <= all, `typed ${typed} at ${t} ms`);
    assert.ok(!wasDone || done, `undone again at ${t} ms`);
    before = typed;
    wasDone = done;
  }
  for (let order = 0; order < 12; order++) {
    const w = emailWording('2026-12-09', order, 'Ada, Bo and Cy', 'Hearth & Hustle Limited Co');
    const ms = emailMs(w);
    assert.ok(ms <= 3500, `card ${order}: ${ms} ms`);
  }
  // The timeline knows only the wording: no fit and no roll, so the stamp can only ever show the result.
  assert.equal(emailFrame.length, 2);
  assert.equal(emailMs.length, 1);
});
