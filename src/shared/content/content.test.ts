import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { JobDef, Rating, Skill, Tag, WorkerDef } from '../types.ts';
import { JOBS, WORKERS } from './index.ts';

const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];
const TAGS: Tag[] = ['animals', 'water', 'heights', 'kids', 'tech', 'food', 'spooky', 'crowds'];
const RATINGS: Rating[] = ['great', 'ok', 'messy', 'disaster', 'missed'];
const PAY_LEVELS = [20, 30, 40, 50, 60];
const PLACEHOLDER = '{worker}';
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Need = { skill: Skill; level: number };

/** Needs in the order the keys were written, so "first key" ties are stable. */
const needsOf = (job: JobDef): Need[] => {
  const out: Need[] = [];
  for (const key of Object.keys(job.needs)) {
    const skill = SKILLS.find((s) => s === key);
    assert.ok(skill, `${job.id}: unknown skill "${key}"`);
    const level = job.needs[skill];
    assert.ok(level !== undefined, `${job.id}: need ${skill} is undefined`);
    out.push({ skill, level });
  }
  return out;
};

const mainSkill = (job: JobDef): Skill => {
  const needs = needsOf(job);
  let best = needs[0];
  assert.ok(best, `${job.id}: no needs`);
  for (const need of needs) {
    if (need.level > best.level) best = need;
  }
  return best.skill;
};

const difficulty = (job: JobDef): number =>
  needsOf(job).reduce((sum, n) => sum + n.level, 0) + 2 * (job.duration - 1);

/** Monotone pay rule: [min, max] pay allowed for a difficulty. */
const payBand = (diff: number): [number, number] => {
  if (diff <= 4) return [20, 30];
  if (diff <= 6) return [30, 40];
  if (diff <= 8) return [40, 50];
  return [50, 60];
};

/** SPEC rule 8 with status normal. */
const shortfall = (worker: WorkerDef, job: JobDef): number => {
  const mod = job.tags.includes(worker.quirk.tag) ? worker.quirk.mod : 0;
  return needsOf(job).reduce(
    (sum, n) => sum + Math.max(0, n.level - (worker.skills[n.skill] + mod)),
    0
  );
};

const countOf = (text: string, piece: string): number => text.split(piece).length - 1;

const share = (count: number): number => count / JOBS.length;

// ---------------------------------------------------------------- workers

void test('there are exactly 10 workers with unique ids and names', () => {
  assert.equal(WORKERS.length, 10);
  assert.equal(new Set(WORKERS.map((w) => w.id)).size, 10);
  assert.equal(new Set(WORKERS.map((w) => w.name)).size, 10);
});

void test('worker text fields respect their limits', () => {
  for (const w of WORKERS) {
    assert.match(w.id, /^[a-z]+(-[a-z]+)*$/, `${w.id}: id format`);
    assert.ok(w.id.length <= 12, `${w.id}: id too long`);
    assert.ok(w.name.trim().length > 0 && w.name.length <= 14, `${w.id}: name length`);
    assert.ok(w.role.trim().length > 0 && w.role.length <= 24, `${w.id}: role length`);
    assert.ok(w.bio.trim().length > 0 && w.bio.length <= 90, `${w.id}: bio length ${w.bio.length}`);
    assert.ok(
      w.quirk.text.trim().length > 0 && w.quirk.text.length <= 60,
      `${w.id}: quirk text length ${w.quirk.text.length}`
    );
    assert.ok(!w.name.includes('{') && !w.name.includes('}'), `${w.id}: braces in name`);
  }
});

void test('worker skills are integers 1-5 summing to 9, with distinct builds', () => {
  const triples = new Set<string>();
  for (const w of WORKERS) {
    assert.deepEqual(Object.keys(w.skills).sort(), [...SKILLS].sort(), `${w.id}: skill keys`);
    let sum = 0;
    for (const skill of SKILLS) {
      const value = w.skills[skill];
      assert.ok(Number.isInteger(value) && value >= 1 && value <= 5, `${w.id}: ${skill}=${value}`);
      sum += value;
    }
    assert.equal(sum, 9, `${w.id}: skills sum`);
    triples.add(SKILLS.map((s) => w.skills[s]).join('/'));
  }
  assert.equal(triples.size, WORKERS.length, 'two workers share a skill triple');
});

void test('each skill is the top skill (ties count) for at least 3 workers', () => {
  for (const skill of SKILLS) {
    const tops = WORKERS.filter(
      (w) => w.skills[skill] === Math.max(...SKILLS.map((s) => w.skills[s]))
    );
    assert.ok(tops.length >= 3, `${skill} is top for only ${tops.length}`);
  }
});

void test('quirks cover all 8 tags, none more than twice, with a balanced +2/-2 mix', () => {
  for (const tag of TAGS) {
    const n = WORKERS.filter((w) => w.quirk.tag === tag).length;
    assert.ok(n >= 1 && n <= 2, `quirk tag ${tag} used ${n} times`);
  }
  for (const w of WORKERS) {
    assert.ok(TAGS.includes(w.quirk.tag), `${w.id}: unknown quirk tag`);
    assert.ok(w.quirk.mod === 2 || w.quirk.mod === -2, `${w.id}: quirk mod`);
  }
  const plus = WORKERS.filter((w) => w.quirk.mod === 2).length;
  assert.ok(plus >= 4 && plus <= 6, `${plus} workers have +2`);
});

void test('quirk text makes the direction obvious', () => {
  const good = /\b(loves|great)\b/i;
  const bad = /\b(scared|afraid|hopeless|terrified)\b/i;
  for (const w of WORKERS) {
    if (w.quirk.mod === 2) {
      assert.match(w.quirk.text, good, `${w.id}: +2 quirk needs a positive cue`);
      assert.doesNotMatch(w.quirk.text, bad, `${w.id}: +2 quirk has a negative cue`);
    } else {
      assert.match(w.quirk.text, bad, `${w.id}: -2 quirk needs a negative cue`);
      assert.doesNotMatch(w.quirk.text, good, `${w.id}: -2 quirk has a positive cue`);
    }
  }
});

// ------------------------------------------------------------------- jobs

void test('there are at least 48 jobs with unique kebab-case ids', () => {
  assert.ok(JOBS.length >= 48, `only ${JOBS.length} jobs`);
  assert.equal(new Set(JOBS.map((j) => j.id)).size, JOBS.length, 'duplicate job id');
  for (const job of JOBS) assert.match(job.id, KEBAB, `${job.id}: id format`);
});

void test('job text fields respect their limits', () => {
  for (const job of JOBS) {
    assert.ok(job.title.trim().length > 0 && job.title.length <= 40, `${job.id}: title ${job.title.length}`);
    assert.ok(job.client.trim().length > 0 && job.client.length <= 28, `${job.id}: client ${job.client.length}`);
    assert.ok(job.blurb.trim().length > 0 && job.blurb.length <= 110, `${job.id}: blurb ${job.blurb.length}`);
    for (const text of [job.title, job.client, job.blurb]) {
      assert.ok(!text.includes('{'), `${job.id}: placeholder outside lines`);
      assert.equal(text, text.trim(), `${job.id}: stray whitespace`);
    }
  }
});

void test('titles are unique and no client appears more than twice', () => {
  assert.equal(new Set(JOBS.map((j) => j.title.toLowerCase())).size, JOBS.length, 'duplicate title');
  const clients = new Map<string, number>();
  for (const job of JOBS) clients.set(job.client, (clients.get(job.client) ?? 0) + 1);
  for (const [client, n] of clients) assert.ok(n <= 2, `client "${client}" used ${n} times`);
});

void test('needs are one skill at 3-6 or two skills at 2-4 each', () => {
  for (const job of JOBS) {
    const needs = needsOf(job);
    assert.ok(needs.length === 1 || needs.length === 2, `${job.id}: ${needs.length} needs`);
    for (const need of needs) {
      assert.ok(Number.isInteger(need.level), `${job.id}: ${need.skill} not an integer`);
      if (needs.length === 1) {
        assert.ok(need.level >= 3 && need.level <= 6, `${job.id}: single need ${need.level}`);
      } else {
        assert.ok(need.level >= 2 && need.level <= 4, `${job.id}: double need ${need.level}`);
      }
    }
  }
});

void test('tags are 1 or 2 distinct known tags', () => {
  for (const job of JOBS) {
    assert.ok(job.tags.length === 1 || job.tags.length === 2, `${job.id}: ${job.tags.length} tags`);
    assert.equal(new Set(job.tags).size, job.tags.length, `${job.id}: repeated tag`);
    for (const tag of job.tags) assert.ok(TAGS.includes(tag), `${job.id}: unknown tag ${tag}`);
  }
});

void test('duration and pay are legal, and pay rises with difficulty', () => {
  for (const job of JOBS) {
    assert.ok([1, 2, 3].includes(job.duration), `${job.id}: duration ${job.duration}`);
    assert.ok(PAY_LEVELS.includes(job.pay), `${job.id}: pay ${job.pay}`);
    const diff = difficulty(job);
    const [min, max] = payBand(diff);
    assert.ok(job.pay >= min && job.pay <= max, `${job.id}: difficulty ${diff} wants ${min}-${max}, pays ${job.pay}`);
  }
  // The band rule itself is monotone.
  for (let d = 3; d < 12; d++) {
    assert.ok(payBand(d + 1)[0] >= payBand(d)[0] && payBand(d + 1)[1] >= payBand(d)[1]);
  }
  // And so is the content: average pay never drops as difficulty rises.
  const avgPay = new Map<number, number>();
  for (const d of new Set(JOBS.map(difficulty))) {
    const group = JOBS.filter((j) => difficulty(j) === d);
    avgPay.set(d, group.reduce((sum, j) => sum + j.pay, 0) / group.length);
  }
  const ordered = [...avgPay.entries()].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const cur = ordered[i];
    assert.ok(prev && cur);
    assert.ok(cur[1] >= prev[1], `average pay drops from difficulty ${prev[0]} to ${cur[0]}`);
  }
});

void test('durations and pay levels are well spread', () => {
  const d1 = share(JOBS.filter((j) => j.duration === 1).length);
  const d2 = share(JOBS.filter((j) => j.duration === 2).length);
  const d3 = share(JOBS.filter((j) => j.duration === 3).length);
  assert.ok(d1 >= 0.3 && d1 <= 0.5, `duration 1 share ${d1}`);
  assert.ok(d2 >= 0.3 && d2 <= 0.5, `duration 2 share ${d2}`);
  assert.ok(d3 >= 0.12 && d3 <= 0.28, `duration 3 share ${d3}`);
  for (const pay of PAY_LEVELS) {
    const n = JOBS.filter((j) => j.pay === pay).length;
    assert.ok(n >= 4, `pay ${pay} used only ${n} times`);
  }
});

void test('outcome lines: five ratings, at most 120 chars, placeholder rules', () => {
  for (const job of JOBS) {
    assert.deepEqual(Object.keys(job.lines).sort(), [...RATINGS].sort(), `${job.id}: line keys`);
    for (const rating of RATINGS) {
      const line = job.lines[rating];
      assert.ok(line.trim().length > 0, `${job.id}.${rating}: empty`);
      assert.equal(line, line.trim(), `${job.id}.${rating}: stray whitespace`);
      assert.ok(line.length <= 120, `${job.id}.${rating}: ${line.length} chars`);
      const filled = line.split(PLACEHOLDER).join('Grandma Doris');
      assert.ok(!filled.includes('{') && !filled.includes('}'), `${job.id}.${rating}: malformed placeholder`);
      if (rating === 'missed') {
        assert.equal(countOf(line, PLACEHOLDER), 0, `${job.id}.missed must not mention the worker`);
      } else {
        assert.ok(countOf(line, PLACEHOLDER) >= 1, `${job.id}.${rating}: needs ${PLACEHOLDER}`);
      }
    }
    const distinct = new Set(RATINGS.map((r) => job.lines[r]));
    assert.equal(distinct.size, RATINGS.length, `${job.id}: repeated line`);
  }
});

void test('no banned content', () => {
  const banned =
    /\b(reddit|subreddit|upvote|karma|beer|wine|pub|whisky|whiskey|cider|drunk|vodka|gin|cigarette|church|vicar|priest|chapel|god|jesus|election|damn|hell|crap|bloody)\b/i;
  const texts: string[] = [];
  for (const w of WORKERS) texts.push(w.name, w.role, w.bio, w.quirk.text);
  for (const job of JOBS) {
    texts.push(job.title, job.client, job.blurb, ...RATINGS.map((r) => job.lines[r]));
  }
  for (const text of texts) {
    assert.doesNotMatch(text, banned);
    // Plain typeable characters only, so every font and share text renders them.
    assert.match(text, /^[\x20-\x7E]+$/, `non-ASCII character in: ${text}`);
  }
});

// ---------------------------------------------------------------- balance

void test('each skill is the main need in 28%-39% of jobs', () => {
  for (const skill of SKILLS) {
    const s = share(JOBS.filter((j) => mainSkill(j) === skill).length);
    assert.ok(s >= 0.28 && s <= 0.39, `${skill} main share ${s.toFixed(3)}`);
  }
});

void test('35%-45% of jobs need two skills', () => {
  const s = share(JOBS.filter((j) => needsOf(j).length === 2).length);
  assert.ok(s >= 0.35 && s <= 0.45, `two-skill share ${s.toFixed(3)}`);
});

void test('single-skill levels spread over 3-6, with 4-6 level-6 jobs', () => {
  const singles = JOBS.filter((j) => needsOf(j).length === 1);
  const at = (level: number): number => singles.filter((j) => needsOf(j)[0]?.level === level).length;
  for (const level of [3, 4, 5]) assert.ok(at(level) >= 6, `only ${at(level)} single jobs at level ${level}`);
  assert.ok(at(6) >= 4 && at(6) <= 6, `${at(6)} level-6 jobs`);
});

void test('each tag appears on at least 8 jobs', () => {
  for (const tag of TAGS) {
    const n = JOBS.filter((j) => j.tags.includes(tag)).length;
    assert.ok(n >= 8, `tag ${tag} on only ${n} jobs`);
  }
});

void test('every job can be done great by someone, and passably by at least 3', () => {
  for (const job of JOBS) {
    const falls = WORKERS.map((w) => shortfall(w, job));
    assert.ok(falls.some((f) => f === 0), `${job.id}: nobody can score great`);
    assert.ok(falls.filter((f) => f <= 2).length >= 3, `${job.id}: fewer than 3 workers within 2`);
    assert.ok(falls.some((f) => f >= 1), `${job.id}: everyone scores great, no decision`);
  }
});

void test('every worker is the right pick somewhere and the wrong pick somewhere', () => {
  for (const w of WORKERS) {
    const great = JOBS.filter((j) => shortfall(w, j) === 0).length;
    const bad = JOBS.filter((j) => shortfall(w, j) >= 3).length;
    assert.ok(great >= 8, `${w.id}: great on only ${great} jobs`);
    assert.ok(bad >= 5, `${w.id}: disaster on only ${bad} jobs`);
  }
});
