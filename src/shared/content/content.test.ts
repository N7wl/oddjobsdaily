import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { JobDef, Rating, Skill, Tag, WorkerDef } from '../types.ts';
import { JOBS, WORKERS } from './index.ts';
import { CREW_JOBS } from './jobs-crew.ts';

const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];
const TAGS: Tag[] = ['animals', 'water', 'heights', 'kids', 'tech', 'food', 'spooky', 'crowds'];
const RATINGS: Rating[] = ['great', 'ok', 'messy', 'disaster', 'missed'];
const WORKED: Rating[] = ['great', 'ok', 'messy', 'disaster'];
const SOLO_PAY_LEVELS = [20, 30, 40, 50, 60];
const WORKER = '{worker}';
const TEAM = '{team}';
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TEAM_MAXES: (1 | 2 | 3)[] = [1, 2, 3];

/** SPEC rule 5: [min, max] team-total need per skill, for team jobs. */
const needRange = (teamMax: 2 | 3): [number, number] => (teamMax === 2 ? [6, 9] : [9, 13]);

/** SPEC rule 5: [min, max] pay per teamMax. */
const payRange = (teamMax: 1 | 2 | 3): [number, number] => {
  if (teamMax === 1) return [20, 60];
  return teamMax === 2 ? [50, 90] : [80, 120];
};

const SOLO = JOBS.filter((j) => j.teamMax === 1);
const TEAM_JOBS = JOBS.filter((j) => j.teamMax > 1);
const NEW_IDS = new Set(CREW_JOBS.map((j) => j.id));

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

/** Monotone pay rule per teamMax: [min, max] pay allowed for a difficulty. */
const payBand = (teamMax: 1 | 2 | 3, diff: number): [number, number] => {
  if (teamMax === 1) {
    if (diff <= 4) return [20, 30];
    if (diff <= 6) return [30, 40];
    if (diff <= 8) return [40, 50];
    return [50, 60];
  }
  if (teamMax === 2) {
    if (diff <= 7) return [50, 60];
    if (diff <= 9) return [60, 70];
    if (diff <= 12) return [70, 80];
    if (diff <= 15) return [80, 90];
    return [90, 90];
  }
  if (diff <= 12) return [80, 90];
  if (diff <= 16) return [90, 110];
  if (diff <= 22) return [100, 110];
  return [110, 120];
};

/**
 * SPEC rule 8 at normal status, written here on purpose (the engine is being
 * rewritten in parallel): each member's effective skill is base + quirk mod
 * (if the job has the quirk tag), floored at 0; team skill is the sum.
 */
const teamShortfall = (team: WorkerDef[], job: JobDef): number =>
  needsOf(job).reduce((sum, n) => {
    let total = 0;
    for (const w of team) {
      const mod = job.tags.includes(w.quirk.tag) ? w.quirk.mod : 0;
      total += Math.max(0, w.skills[n.skill] + mod);
    }
    return sum + Math.max(0, n.level - total);
  }, 0);

const shortfall = (worker: WorkerDef, job: JobDef): number => teamShortfall([worker], job);

/** Every set of exactly k distinct roster workers. */
const teamsOfSize = (k: number): WorkerDef[][] => {
  const out: WorkerDef[][] = [];
  const pick = (from: number, current: WorkerDef[]): void => {
    if (current.length === k) {
      out.push(current);
      return;
    }
    for (let i = from; i < WORKERS.length; i++) {
      const w = WORKERS[i];
      if (w) pick(i + 1, [...current, w]);
    }
  };
  pick(0, []);
  return out;
};

const PAIRS = teamsOfSize(2);
const TEAMS_UP_TO: Record<1 | 2 | 3, WorkerDef[][]> = {
  1: teamsOfSize(1),
  2: [...teamsOfSize(1), ...PAIRS],
  3: [...teamsOfSize(1), ...PAIRS, ...teamsOfSize(3)],
};

/** Great teams of size <= teamMax where every member is needed for great. */
const minimalGreatTeams = (job: JobDef): WorkerDef[][] =>
  TEAMS_UP_TO[job.teamMax].filter(
    (team) =>
      teamShortfall(team, job) === 0 &&
      team.every((_, i) => teamShortfall(team.filter((__, j) => j !== i), job) > 0)
  );

const countOf = (text: string, piece: string): number => text.split(piece).length - 1;

const shareOf = (jobs: JobDef[], pred: (j: JobDef) => boolean): number =>
  jobs.filter(pred).length / jobs.length;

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

void test('job ids are unique kebab-case', () => {
  assert.equal(new Set(JOBS.map((j) => j.id)).size, JOBS.length, 'duplicate job id');
  for (const job of JOBS) assert.match(job.id, KEBAB, `${job.id}: id format`);
});

void test('teamMax is 1, 2 or 3 on every job', () => {
  for (const job of JOBS) {
    assert.ok([1, 2, 3].includes(job.teamMax), `${job.id}: teamMax ${String(job.teamMax)}`);
  }
});

void test('job counts: about 45 solo, about 30 team (18 x2, 12 x3), about 15 new', () => {
  const t2 = JOBS.filter((j) => j.teamMax === 2).length;
  const t3 = JOBS.filter((j) => j.teamMax === 3).length;
  assert.ok(SOLO.length >= 42 && SOLO.length <= 48, `${SOLO.length} solo jobs`);
  assert.ok(TEAM_JOBS.length >= 27 && TEAM_JOBS.length <= 33, `${TEAM_JOBS.length} team jobs`);
  assert.ok(t2 >= 15 && t2 <= 21, `${t2} teamMax 2 jobs`);
  assert.ok(t3 >= 10 && t3 <= 14, `${t3} teamMax 3 jobs`);
  // jobs-crew.ts holds the new v2 jobs; converted v1 jobs stay in their skill files.
  assert.ok(CREW_JOBS.length >= 13 && CREW_JOBS.length <= 17, `${CREW_JOBS.length} new jobs`);
  for (const job of CREW_JOBS) {
    assert.ok(job.teamMax > 1, `${job.id}: new crew job must be a team job`);
    assert.ok(JOBS.includes(job), `${job.id}: not wired into JOBS`);
  }
  const converted = TEAM_JOBS.filter((j) => !NEW_IDS.has(j.id)).length;
  assert.ok(converted >= 13 && converted <= 17, `${converted} converted jobs`);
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

void test('solo needs are one skill at 3-6 or two skills at 2-4 each', () => {
  for (const job of SOLO) {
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

void test('team needs are one or two skills, each at 6-9 (teamMax 2) or 9-13 (teamMax 3)', () => {
  for (const job of TEAM_JOBS) {
    if (job.teamMax === 1) continue;
    const needs = needsOf(job);
    assert.ok(needs.length === 1 || needs.length === 2, `${job.id}: ${needs.length} needs`);
    const [min, max] = needRange(job.teamMax);
    for (const need of needs) {
      assert.ok(Number.isInteger(need.level), `${job.id}: ${need.skill} not an integer`);
      assert.ok(need.level >= min && need.level <= max, `${job.id}: ${need.skill} ${need.level} outside ${min}-${max}`);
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

void test('duration is 1-4 and pay sits in its teamMax range, in steps of 10', () => {
  for (const job of JOBS) {
    assert.ok([1, 2, 3, 4].includes(job.duration), `${job.id}: duration ${job.duration}`);
    const [min, max] = payRange(job.teamMax);
    assert.ok(job.pay % 10 === 0, `${job.id}: pay ${job.pay} not a step of 10`);
    assert.ok(job.pay >= min && job.pay <= max, `${job.id}: teamMax ${job.teamMax} pays ${job.pay}, wants ${min}-${max}`);
  }
  for (const job of SOLO) assert.ok(SOLO_PAY_LEVELS.includes(job.pay), `${job.id}: pay ${job.pay}`);
});

void test('pay rises with difficulty within each teamMax', () => {
  for (const teamMax of TEAM_MAXES) {
    const group = JOBS.filter((j) => j.teamMax === teamMax);
    for (const job of group) {
      const diff = difficulty(job);
      const [min, max] = payBand(teamMax, diff);
      assert.ok(job.pay >= min && job.pay <= max, `${job.id}: difficulty ${diff} wants ${min}-${max}, pays ${job.pay}`);
    }
    // The band rule itself is monotone.
    for (let d = 3; d < 30; d++) {
      const a = payBand(teamMax, d);
      const b = payBand(teamMax, d + 1);
      assert.ok(b[0] >= a[0] && b[1] >= a[1], `teamMax ${teamMax} band drops at ${d}`);
    }
    // And so is the content: average pay never drops as difficulty rises.
    const avgPay = new Map<number, number>();
    for (const d of new Set(group.map(difficulty))) {
      const same = group.filter((j) => difficulty(j) === d);
      avgPay.set(d, same.reduce((sum, j) => sum + j.pay, 0) / same.length);
    }
    const ordered = [...avgPay.entries()].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      const cur = ordered[i];
      assert.ok(prev && cur);
      assert.ok(cur[1] >= prev[1], `teamMax ${teamMax}: average pay drops from difficulty ${prev[0]} to ${cur[0]}`);
    }
  }
});

void test('solo durations and pay levels are well spread', () => {
  const d1 = shareOf(SOLO, (j) => j.duration === 1);
  const d2 = shareOf(SOLO, (j) => j.duration === 2);
  const d3 = shareOf(SOLO, (j) => j.duration === 3);
  assert.ok(d1 >= 0.3 && d1 <= 0.5, `solo duration 1 share ${d1}`);
  assert.ok(d2 >= 0.3 && d2 <= 0.5, `solo duration 2 share ${d2}`);
  assert.ok(d3 >= 0.12 && d3 <= 0.28, `solo duration 3 share ${d3}`);
  for (const pay of SOLO_PAY_LEVELS) {
    const n = SOLO.filter((j) => j.pay === pay).length;
    assert.ok(n >= 4, `solo pay ${pay} used only ${n} times`);
  }
});

void test('team jobs mostly last 1-2 hours; 4 hours is rare everywhere', () => {
  const short = shareOf(TEAM_JOBS, (j) => j.duration <= 2);
  assert.ok(short >= 0.8, `only ${(short * 100).toFixed(0)}% of team jobs last 1-2 hours`);
  const d1 = TEAM_JOBS.filter((j) => j.duration === 1).length;
  const d2 = TEAM_JOBS.filter((j) => j.duration === 2).length;
  assert.ok(d1 >= 6 && d2 >= 6, `team durations 1h=${d1}, 2h=${d2}`);
  const d4 = JOBS.filter((j) => j.duration === 4).length;
  assert.ok(d4 <= 3, `${d4} jobs last 4 hours`);
});

void test('outcome lines: five ratings, length limits, placeholder rules', () => {
  for (const job of JOBS) {
    assert.deepEqual(Object.keys(job.lines).sort(), [...RATINGS].sort(), `${job.id}: line keys`);
    for (const rating of RATINGS) {
      const line = job.lines[rating];
      assert.ok(line.trim().length > 0, `${job.id}.${rating}: empty`);
      assert.equal(line, line.trim(), `${job.id}.${rating}: stray whitespace`);
      // Measured with placeholders in place. {team} can be three names, so it gets more room.
      assert.ok(line.length <= 120, `${job.id}.${rating}: ${line.length} chars`);
      if (line.includes(TEAM)) assert.ok(line.length <= 105, `${job.id}.${rating}: ${line.length} chars with {team}`);
      const filled = line.split(WORKER).join('Grandma Doris').split(TEAM).join('Grandma Doris, Dazzling Dave and Big Bruno');
      assert.ok(!filled.includes('{') && !filled.includes('}'), `${job.id}.${rating}: malformed placeholder`);
      const mentions = countOf(line, WORKER) + countOf(line, TEAM);
      if (rating === 'missed') {
        assert.equal(mentions, 0, `${job.id}.missed must not mention the worker or team`);
      } else {
        assert.ok(mentions >= 1, `${job.id}.${rating}: needs ${WORKER} or ${TEAM}`);
      }
    }
    const distinct = new Set(RATINGS.map((r) => job.lines[r]));
    assert.equal(distinct.size, RATINGS.length, `${job.id}: repeated line`);
  }
});

void test('team job lines mostly name the whole team', () => {
  for (const job of TEAM_JOBS) {
    const withTeam = WORKED.filter((r) => job.lines[r].includes(TEAM)).length;
    assert.ok(withTeam >= 3, `${job.id}: only ${withTeam} of 4 worked lines use ${TEAM}`);
  }
});

void test('no banned content', () => {
  const banned =
    /\b(reddit|subreddit|upvote|karma|beer|wine|pub|whisky|whiskey|cider|drunk|vodka|gin|cigarette|church|vicar|priest|chapel|god|jesus|election|damn|hell|crap|bloody|superheroe?s?)\b/i;
  const texts: string[] = [];
  for (const w of WORKERS) texts.push(w.name, w.role, w.bio, w.quirk.text);
  for (const job of JOBS) {
    texts.push(job.title, job.client, job.blurb, job.why, ...RATINGS.map((r) => job.lines[r]));
  }
  for (const text of texts) {
    assert.doesNotMatch(text, banned);
    // Plain typeable characters only, so every font and share text renders them.
    assert.match(text, /^[\x20-\x7E]+$/, `non-ASCII character in: ${text}`);
  }
});

// ------------------------------------------------------- v3 hidden needs
// SPEC rule 14: during play a job shows only its title, client and blurb, so
// title + blurb must carry every need and tag in plain words. The cue lists
// below are the plain words the content actually uses. A cue must point at
// one thing only: the negative tests check that no job carries a cue for a
// skill it does not need or a tag it does not have (no red herrings).

// brains is shown to players as Intelligence, so both names count.
const SKILL_WORDS =
  /\b(muscle|muscles|muscly|brains?|brainy|intelligence|intelligent|charm|charms|charming)\b/i;

const SKILL_CUES: Record<Skill, string[]> = {
  muscle: [
    'lift', 'carry', 'carried', 'heavy', 'haul', 'hauls',
    'push', 'pull', 'dig', 'weighs', 'tow', 'sweaty', 'holds it down',
  ],
  brains: [
    'work out', 'work it out', 'fix', 'fault', 'rewire', 'wiring', 'count',
    'counted', 'sort', 'sums', 'puzzle', 'riddles', 'decode', 'shorthand', 'plan', 'measure',
    'solve', 'settings', 'reprogram', 'check', 'sources', 'quiz', 'long division', 'rewrite',
    'score', 'rank', 'survey', 'know everything',
  ],
  charm: [
    'talk', 'chatting', 'calm', 'coax', 'kind words', 'gentle word', 'reason with',
    'reassuring', 'entertain', 'entertained', 'perform', 'speech', 'smile', 'smiling',
    'kindly', 'apology', 'apologise', 'patter', 'sell', 'cheerful', 'friendly', 'lovely',
    'win him round', 'persuasive', 'mediate', 'storytime', 'compere',
  ],
};

const TAG_CUES: Record<Tag, string[]> = {
  animals: [
    'cow', 'cat', 'fish', 'koi', 'parrot', 'hedgehog', 'hedgehogs', 'geese', 'goose',
    'donkey', 'hamster', 'sheep', 'pig', 'pets',
  ],
  water: ['water', 'lake', 'swim', 'river', 'pool', 'sea', 'tide', 'pond', 'diving'],
  heights: [
    'roof', 'high', 'climb', 'climbed', 'tower', 'tree', 'oak', 'lighthouse',
    'floors up',
  ],
  kids: [
    'children', 'child', 'toddlers', 'boy', 'class', 'school', 'homework', 'under-eights',
    'year-olds',
  ],
  tech: [
    'computer', 'cable', 'electronics', 'printer', 'internet', 'smart', 'electric', 'wiring',
    'rewire', 'tablet', 'video call', 'robot', 'speakers',
  ],
  food: [
    'pumpkin', 'soup', 'cheeses', 'trifle', 'gingerbread', 'shortbread', 'souffle', 'food',
    'turnips', 'leek', 'pie', 'recipe', 'cakes', 'tea',
  ],
  spooky: [
    'haunted', 'haunts', 'hauntings', 'ghost', 'ghosts', 'creepy', 'eerie', 'eerily',
    'skeleton', 'exorcism', 'spooky',
  ],
  crowds: ['crowd', 'crowds', 'crowded', 'queue', 'packed', 'public'],
};

/**
 * Crew jobs never state a team size; they show it by scale (an enormous
 * thing, a whole crowd, every last one). No job may use these phrases.
 */
const TEAM_SIZE_PHRASES = [
  'bring a friend', 'it takes two', 'takes a crew', 'a crew', 'two of you', 'all of you',
  'between you', 'together', 'one of you', 'double act', 'split up', 'bring a team',
  'judging panel', 'a pair', 'three of you', 'team of',
];

/** Scale words: every crew job carries at least one. */
const SCALE_CUES = [
  'enormous', 'giant', 'huge', 'whole', 'every', 'every last', 'the lot', 'a mile',
  'hundred', 'hundreds', 'thousand', 'forty', 'fifty', 'sixty', 'ninety', 'thirty',
  'eleven', 'very heavy',
];

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word, case-insensitive match of any cue (phrases allow any spacing). */
const cueRe = (cues: string[]): RegExp =>
  new RegExp(`\\b(?:${cues.map((c) => escapeRe(c).replace(/ /g, '\\s+')).join('|')})\\b`, 'i');

const scenario = (job: JobDef): string => `${job.title}. ${job.blurb}`;

void test('every job has a unique why line of at most 90 plain characters', () => {
  const seen = new Set<string>();
  for (const job of JOBS) {
    assert.ok(job.why.trim().length > 0, `${job.id}: empty why`);
    assert.equal(job.why, job.why.trim(), `${job.id}: stray whitespace in why`);
    assert.ok(job.why.length <= 90, `${job.id}: why is ${job.why.length} chars`);
    assert.match(job.why, /^[\x20-\x7E]+$/, `${job.id}: non-ASCII why`);
    assert.ok(!job.why.includes('{') && !job.why.includes('}'), `${job.id}: placeholder in why`);
    // No skill points: the reveal bars show the numbers.
    assert.doesNotMatch(job.why, /\d/, `${job.id}: digit in why`);
    assert.ok(!seen.has(job.why.toLowerCase()), `${job.id}: why repeats another job's`);
    seen.add(job.why.toLowerCase());
  }
});

void test('no title, blurb or why names a skill', () => {
  for (const job of JOBS) {
    for (const text of [job.title, job.blurb, job.why]) {
      assert.doesNotMatch(text, SKILL_WORDS, `${job.id}: names a skill in "${text}"`);
    }
  }
});

void test('no title or blurb contains a digit (needs are hidden)', () => {
  for (const job of JOBS) {
    assert.doesNotMatch(job.title, /\d/, `${job.id}: digit in title`);
    assert.doesNotMatch(job.blurb, /\d/, `${job.id}: digit in blurb`);
  }
});

void test('every needed skill is cued in the title or blurb, and no other skill is', () => {
  for (const job of JOBS) {
    const text = scenario(job);
    for (const skill of SKILLS) {
      const hit = cueRe(SKILL_CUES[skill]).exec(text);
      if (job.needs[skill] !== undefined) {
        assert.ok(hit, `${job.id}: needs ${skill} but has no ${skill} cue: "${text}"`);
      } else {
        assert.equal(hit, null, `${job.id}: "${hit?.[0] ?? ''}" cues ${skill}, which it does not need`);
      }
    }
  }
});

void test('every tag is cued in the title or blurb, and no other tag is', () => {
  for (const job of JOBS) {
    const text = scenario(job);
    for (const tag of TAGS) {
      const hit = cueRe(TAG_CUES[tag]).exec(text);
      if (job.tags.includes(tag)) {
        assert.ok(hit, `${job.id}: tagged ${tag} but has no ${tag} cue: "${text}"`);
      } else {
        assert.equal(hit, null, `${job.id}: "${hit?.[0] ?? ''}" cues ${tag}, which it is not tagged`);
      }
    }
  }
});

void test('no job states a team size', () => {
  const sized = cueRe(TEAM_SIZE_PHRASES);
  for (const job of JOBS) {
    const hit = sized.exec(scenario(job));
    assert.equal(hit, null, `${job.id}: states a team size with "${hit?.[0] ?? ''}"`);
  }
});

void test('crew jobs show their size by scale', () => {
  const scale = cueRe(SCALE_CUES);
  for (const job of JOBS) {
    if (job.teamMax > 1) assert.ok(scale.test(scenario(job)), `${job.id}: crew job with no scale cue`);
  }
});

void test('each cue is used by at least one job (no padding the lists)', () => {
  const lists = [...Object.values(SKILL_CUES), ...Object.values(TAG_CUES)];
  for (const cues of lists) {
    for (const cue of cues) {
      assert.ok(JOBS.some((j) => cueRe([cue]).test(scenario(j))), `cue "${cue}" is unused`);
    }
  }
});

// ---------------------------------------------------------------- balance
// The v1 spread tests below now apply to solo (teamMax 1) jobs only: team
// needs live on a different scale. Team jobs get their own spread tests.

void test('each skill is the main need in 28%-39% of solo jobs', () => {
  for (const skill of SKILLS) {
    const s = shareOf(SOLO, (j) => mainSkill(j) === skill);
    assert.ok(s >= 0.28 && s <= 0.39, `${skill} solo main share ${s.toFixed(3)}`);
  }
});

void test('35%-45% of solo jobs need two skills', () => {
  const s = shareOf(SOLO, (j) => needsOf(j).length === 2);
  assert.ok(s >= 0.35 && s <= 0.45, `solo two-skill share ${s.toFixed(3)}`);
});

void test('solo single-skill levels spread over 3-6, with 4-6 level-6 jobs', () => {
  const singles = SOLO.filter((j) => needsOf(j).length === 1);
  const at = (level: number): number => singles.filter((j) => needsOf(j)[0]?.level === level).length;
  for (const level of [3, 4, 5]) assert.ok(at(level) >= 6, `only ${at(level)} solo jobs at level ${level}`);
  assert.ok(at(6) >= 4 && at(6) <= 6, `${at(6)} level-6 solo jobs`);
});

void test('team jobs mix the main skill and need one or two skills', () => {
  for (const skill of SKILLS) {
    const s = shareOf(TEAM_JOBS, (j) => mainSkill(j) === skill);
    assert.ok(s >= 0.25 && s <= 0.42, `${skill} team main share ${s.toFixed(3)}`);
  }
  const two = shareOf(TEAM_JOBS, (j) => needsOf(j).length === 2);
  assert.ok(two >= 0.3 && two <= 0.6, `team two-skill share ${two.toFixed(3)}`);
});

void test('each tag appears on at least 8 jobs, and on at least 2 team jobs', () => {
  for (const tag of TAGS) {
    const n = JOBS.filter((j) => j.tags.includes(tag)).length;
    assert.ok(n >= 8, `tag ${tag} on only ${n} jobs`);
    const t = TEAM_JOBS.filter((j) => j.tags.includes(tag)).length;
    assert.ok(t >= 2, `tag ${tag} on only ${t} team jobs`);
  }
});

void test('every solo job can be done great by someone, and passably by at least 3', () => {
  for (const job of SOLO) {
    const falls = WORKERS.map((w) => shortfall(w, job));
    assert.ok(falls.some((f) => f === 0), `${job.id}: nobody can score great`);
    assert.ok(falls.filter((f) => f <= 2).length >= 3, `${job.id}: fewer than 3 workers within 2`);
    assert.ok(falls.some((f) => f >= 1), `${job.id}: everyone scores great, no decision`);
  }
});

// Scaled from v1 (8 and 5 out of 60 jobs) to the 45 or so solo jobs.
void test('every worker is the right solo pick somewhere and the wrong one somewhere', () => {
  for (const w of WORKERS) {
    const great = SOLO.filter((j) => shortfall(w, j) === 0).length;
    const bad = SOLO.filter((j) => shortfall(w, j) >= 3).length;
    assert.ok(great >= 6, `${w.id}: great on only ${great} solo jobs`);
    assert.ok(bad >= 4, `${w.id}: disaster on only ${bad} solo jobs`);
  }
});

void test('teams are necessary: no single worker does a team job great', () => {
  for (const job of TEAM_JOBS) {
    for (const w of WORKERS) {
      assert.ok(shortfall(w, job) > 0, `${job.id}: ${w.id} alone rates great`);
    }
  }
});

void test('teams are possible: every team job has at least 2 great teams of size <= teamMax', () => {
  for (const job of TEAM_JOBS) {
    const great = minimalGreatTeams(job);
    assert.ok(great.length >= 1, `${job.id}: no team can score great`);
    assert.ok(great.length >= 2, `${job.id}: only one team scores great`);
  }
});

void test('several full-size teams can do each team job at least ok', () => {
  for (const job of TEAM_JOBS) {
    const full = TEAMS_UP_TO[job.teamMax].filter((t) => t.length === job.teamMax);
    const ok = full.filter((t) => teamShortfall(t, job) <= 1).length;
    assert.ok(ok >= 3, `${job.id}: only ${ok} teams of ${job.teamMax} rate ok or better`);
    assert.ok(ok < full.length, `${job.id}: every team rates ok, no decision`);
  }
});

void test('teamMax 3 jobs: pairs that rate great are rare (at most 15% of pairs)', () => {
  for (const job of TEAM_JOBS.filter((j) => j.teamMax === 3)) {
    const greatPairs = PAIRS.filter((p) => teamShortfall(p, job) === 0).length;
    assert.ok(greatPairs / PAIRS.length <= 0.15, `${job.id}: ${greatPairs} of ${PAIRS.length} pairs rate great`);
  }
});

void test('every worker belongs to a lean great team on at least 8 team jobs', () => {
  for (const w of WORKERS) {
    const n = TEAM_JOBS.filter((j) => minimalGreatTeams(j).some((t) => t.includes(w))).length;
    assert.ok(n >= 8, `${w.id}: in a lean great team on only ${n} team jobs`);
  }
});
