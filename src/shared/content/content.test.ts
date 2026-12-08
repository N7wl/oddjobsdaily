// CONTENT VALIDATOR for v4 "Now Hiring" (docs/RECRUITER_SPEC.md, "Content
// shapes and ranges"). The content agent's files must pass every test here.
// Imports only the content files, ../types.ts and ../config.ts, so it runs
// without the engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SKILL_LABELS, TAG_LABELS } from '../config.ts';
import type { Age, JobDef, Role, Skill, Tag } from '../types.ts';
import { BIG_TECH, BIG_TECH_POSTS } from './bigTech.ts';
import { CHARACTERS } from './characters.ts';
import { CHEMISTRY } from './chemistry.ts';
import { CONTENT } from './index.ts';
import { type Strength, needStrength, readWant } from './jargon.ts';
import { POSTS } from './posts.ts';
import { OPENING_PROMPTS, REVIEW_LINES, TEASERS } from './voice.ts';
import { REGULARS } from './regulars.ts';
import { TEAM_POSTS } from './teamPosts.ts';
import { TRAITS } from './traits.ts';

const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];
const TAGS: Tag[] = ['startup', 'legacy', 'meetings', 'office', 'remote', 'ai', 'oncall', 'clients'];
const ROLE_LIST: Role[] = ['frontend', 'backend', 'data', 'qa', 'intern'];
const AGES: Age[] = ['young', 'mid', 'older'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Ids the engine gives generated applicants (a01..a12): regulars must not look like them. */
const GENERATED_ID = /^a\d\d$/;

const LIMITS = {
  title: 34,
  blurb: 140,
  /** One "What they want" line: two lines of a post's sheet on a 360px phone. */
  want: 64,
  client: 26,
  cvLine: 80,
  traitText: 40,
  feedback: 110,
  chemistryLine: 110,
  hireLine: 110,
  /** A first name: short enough for the small card and the email subject. */
  name: 8,
  /** A type: the small lanyard tag beside the name. */
  type: 14,
  roleText: 34,
  stage: 24,
  about: 120,
  bigTeam: 26,
  personality: 110,
};

/** Real companies, products and job sites. Word boundary, any case. */
const DENYLIST = [
  'Google', 'Alphabet', 'Meta', 'Facebook', 'Instagram', 'WhatsApp', 'Amazon', 'AWS', 'Apple',
  'iPhone', 'Microsoft', 'Windows', 'Azure', 'OpenAI', 'ChatGPT', 'Anthropic', 'Claude', 'Gemini',
  'Copilot', 'Netflix', 'Tesla', 'SpaceX', 'Twitter', 'LinkedIn', 'Indeed', 'Glassdoor', 'Workday',
  'Reddit', 'Slack', 'Zoom', 'GitHub', 'GitLab', 'Jira', 'Atlassian', 'Salesforce', 'Oracle', 'IBM',
  'Intel', 'Nvidia', 'AMD', 'Adobe', 'Uber', 'Airbnb', 'Spotify', 'Stripe', 'Shopify', 'TikTok',
  'Snapchat', 'Samsung', 'Sony', 'Nintendo', 'PayPal', 'Dropbox', 'Figma', 'Notion', 'Discord',
  'YouTube', 'Fiverr', 'Upwork', 'ZipRecruiter', 'Monster',
];
const DENY_RE = new RegExp(`\\b(${DENYLIST.join('|')})\\b`, 'i');
/** Internal skill names must never reach the screen. */
const SKILL_WORD_RE = /\b(muscles?|brains|charm)\b/i;
const PLACEHOLDER_RE = /\{([a-z]+)\}/g;

const placeholders = (text: string): string[] => [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[1] ?? '');

const ALL_POSTS: JobDef[] = [...POSTS, ...TEAM_POSTS, ...BIG_TECH_POSTS];
/** Every character a generated applicant can be. */
const CAST = SKILLS.flatMap((s) => CHARACTERS[s]);

const needsOf = (job: JobDef): [Skill, number][] => {
  const out: [Skill, number][] = [];
  for (const key of Object.keys(job.needs)) {
    const skill = SKILLS.find((s) => s === key);
    assert.ok(skill, `${job.id}: unknown skill "${key}"`);
    const level = job.needs[skill];
    assert.ok(level !== undefined, `${job.id}: need ${skill} is undefined`);
    out.push([skill, level]);
  }
  return out;
};

/** Every player-facing string, labelled for error messages. */
const playerText = (): [string, string][] => {
  const out: [string, string][] = [];
  for (const c of CAST) {
    out.push(
      [`character ${c.name} name`, c.name],
      [`character ${c.name} type`, c.type],
      [`character ${c.name} role`, c.role],
      [`character ${c.name} about`, c.about]
    );
    c.bios.forEach((b, i) => out.push([`character ${c.name} bio ${i}`, b]));
  }
  for (const t of TRAITS) {
    out.push([`trait ${t.id} text`, t.text]);
    t.feedback.forEach((f, i) => out.push([`trait ${t.id} feedback ${i}`, f]));
  }
  for (const r of REGULARS) {
    out.push(
      [`regular ${r.id} name`, r.name],
      [`regular ${r.id} type`, r.type],
      [`regular ${r.id} role`, r.role],
      [`regular ${r.id} about`, r.about]
    );
    r.bios.forEach((b, i) => out.push([`regular ${r.id} bio ${i}`, b]));
  }
  for (const p of ALL_POSTS) {
    out.push(
      [`post ${p.id} title`, p.title],
      [`post ${p.id} client`, p.client],
      [`post ${p.id} blurb`, p.blurb],
      [`post ${p.id} great`, p.lines.great],
      [`post ${p.id} ok`, p.lines.ok],
      [`post ${p.id} missed`, p.lines.missed]
    );
  }
  for (const p of ALL_POSTS) (p.wants ?? []).forEach((w, i) => out.push([`post ${p.id} want ${i}`, w]));
  CHEMISTRY.forEach((c) => out.push([`chemistry ${c.id}`, c.line]));
  for (const b of BIG_TECH) {
    out.push([`big tech ${b.id} name`, b.name], [`big tech ${b.id} team`, b.team], [`big tech ${b.id} personality`, b.personality]);
  }
  for (const [g, lines] of Object.entries(REVIEW_LINES)) lines.forEach((l, i) => out.push([`review ${g} ${i}`, l]));
  OPENING_PROMPTS.forEach((l, i) => out.push([`opening prompt ${i}`, l]));
  TEASERS.forEach((l, i) => out.push([`teaser ${i}`, l]));
  return out;
};

// ---------------------------------------------------------------------------
// Pack
// ---------------------------------------------------------------------------

void test('CONTENT bundles the seven exports', () => {
  assert.equal(CONTENT.characters, CHARACTERS);
  assert.equal(CONTENT.traits, TRAITS);
  assert.equal(CONTENT.regulars, REGULARS);
  assert.equal(CONTENT.posts, POSTS);
  assert.equal(CONTENT.teamPosts, TEAM_POSTS);
  assert.equal(CONTENT.bigPosts, BIG_TECH_POSTS);
  assert.equal(CONTENT.chemistry, CHEMISTRY);
});

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

void test('characters: at least 12 per top skill, unique one-word names, role and about within limits', () => {
  for (const skill of SKILLS) {
    // 12 generated applicants could all share a top skill: no name may repeat in a day.
    assert.ok(CHARACTERS[skill].length >= 12, `${skill}: ${CHARACTERS[skill].length} characters`);
  }
  assert.equal(new Set(CAST.map((c) => c.name)).size, CAST.length, 'a character name repeats');
  assert.equal(new Set(CAST.map((c) => c.role)).size, CAST.length, 'a character role repeats');
  assert.equal(new Set(CAST.map((c) => c.about)).size, CAST.length, 'a character about line repeats');
  const regularNames = new Set(REGULARS.map((r) => r.name));
  for (const c of CAST) {
    assert.ok(c.name.length >= 2 && c.name.length <= LIMITS.name, `name "${c.name}" length`);
    assert.ok(/^[A-Z][A-Za-z]*$/.test(c.name), `name "${c.name}" should be one capitalised word`);
    assert.ok(!regularNames.has(c.name), `name "${c.name}" belongs to a regular`);
    assert.ok(c.role.length > 0 && c.role.length <= LIMITS.roleText, `${c.name}: role length ${c.role.length}`);
    assert.ok(c.about.length > 0 && c.about.length <= LIMITS.about, `${c.name}: about length ${c.about.length}`);
    assert.deepEqual(placeholders(c.role + c.about), [], `${c.name}: placeholder`);
  }
});

void test('names: everyone has a unique first name of 8 letters at most, a type and a look', () => {
  const everyone = [...CAST, ...REGULARS];
  assert.equal(new Set(everyone.map((c) => c.name)).size, everyone.length, 'a first name repeats');
  assert.equal(new Set(everyone.map((c) => c.type)).size, everyone.length, 'a type repeats');
  const names = new Set(everyone.map((c) => c.name));
  for (const c of everyone) {
    assert.ok(/^[A-Z][a-z]{1,7}$/.test(c.name), `name "${c.name}" should be one capitalised word of 8 letters at most`);
    assert.ok(c.type.length > 0, `${c.name}: every character has a type`);
    assert.ok(c.type.length <= LIMITS.type, `${c.name}: type "${c.type}" length`);
    assert.ok(/^[A-Z][A-Za-z]*$/.test(c.type), `${c.name}: type "${c.type}" should be one capitalised word`);
    assert.notEqual(c.name, c.type, `${c.name}: the name is the type`);
    assert.ok(!names.has(c.type), `${c.name}: type "${c.type}" is also somebody's name`);
    assert.ok(c.look === 'feminine' || c.look === 'masculine', `${c.name}: look "${String(c.look)}"`);
  }
  // The regulars the players know by name.
  assert.deepEqual(
    REGULARS.map((r) => `${r.name} (${r.type})`),
    ['Eddie (OpenToWork)', 'Zed (Vibecoder)', 'Marisol (Larper)']
  );
});

void test("no text uses a type as somebody's name", () => {
  const types = [...CAST, ...REGULARS].map((c) => c.type);
  const texts = [...CAST, ...REGULARS].flatMap((c) => [c.role, c.about, ...c.bios]);
  for (const text of texts) {
    for (const type of types) {
      // "Cracked" and "Intern" are also plain words; a type standing in for
      // a person reads "So does X", "according to X" or "X included".
      const asName = new RegExp(`(does|according to|person:) ${type}\\b|\\b${type} included`);
      assert.ok(!asName.test(text), `"${text}" uses ${type} as a name`);
    }
  }
});

void test('characters: fixed skills 1-5 summing to 9, top skill is the group, every build on 2 or 3 characters', () => {
  const uses = new Map<string, number>();
  for (const group of SKILLS) {
    for (const c of CHARACTERS[group]) {
      let sum = 0;
      for (const skill of SKILLS) {
        const v = c.skills[skill];
        assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, `${c.name}: ${skill} ${v}`);
        sum += v;
      }
      assert.equal(sum, 9, `${c.name}: skills sum to ${sum}`);
      const top = Math.max(...SKILLS.map((skill) => c.skills[skill]));
      assert.equal(c.skills[group], top, `${c.name}: listed under ${group} but that is not a top skill`);
      const key = SKILLS.map((skill) => c.skills[skill]).join('-');
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  }
  // The builds the engine used to deal at random (1-5 each, sum 9): the cast
  // spreads over all of them, so a day's lobby is as mixed as random dealing.
  let builds = 0;
  for (let muscle = 1; muscle <= 5; muscle++) {
    for (let brains = 1; brains <= 5; brains++) {
      const charm = 9 - muscle - brains;
      if (charm < 1 || charm > 5) continue;
      builds++;
      const n = uses.get(`${muscle}-${brains}-${charm}`) ?? 0;
      assert.ok(n >= 2 && n <= 3, `build ${muscle}-${brains}-${charm} is on ${n} characters`);
    }
  }
  assert.equal(uses.size, builds);
  const skillsOf = (type: string) => CAST.find((c) => c.type === type)?.skills;
  assert.deepEqual(skillsOf('Mogger'), { muscle: 2, brains: 2, charm: 5 });
  assert.deepEqual(skillsOf('Leetcoder'), { muscle: 5, brains: 3, charm: 1 });
  assert.equal(skillsOf('Overthinker')?.brains, 5);
});

void test('stages: every character and regular has one within 24 characters and an age band that fits it', () => {
  const everyone = [...CAST, ...REGULARS];
  for (const c of everyone) {
    assert.ok(c.stage.length > 0 && c.stage.length <= LIMITS.stage, `${c.name}: stage length ${c.stage.length}`);
    assert.deepEqual(placeholders(c.stage), [], `${c.name}: placeholder`);
    assert.ok(AGES.includes(c.age), `${c.name}: age "${c.age}"`);
    // Students and fresh graduates look young; only a long career looks older.
    if (/student|Fresh|\d(st|nd|rd) year|Final year/.test(c.stage)) {
      assert.equal(c.age, 'young', `${c.name}: "${c.stage}" should be young`);
    }
    const years = Number(/(\d+) years in/.exec(c.stage)?.[1] ?? 0);
    assert.equal(c.age === 'older', years >= 8, `${c.name}: "${c.stage}" and age "${c.age}" disagree`);
    if (years > 0 && years < 8) assert.equal(c.age, 'mid', `${c.name}: "${c.stage}" should be mid`);
  }
  const count = (re: RegExp): number => everyone.filter((c) => re.test(c.stage)).length;
  // A real mix of where people are in life.
  assert.ok(count(/student|\d(st|nd|rd) year|Final year/) >= 10, 'too few students');
  for (const year of ['1st year', '2nd year', '3rd year', 'Final year']) {
    assert.ok(count(new RegExp(year)) >= 1, `nobody in ${year}`);
  }
  assert.ok(count(/Fresh/) >= 4, 'too few fresh graduates');
  assert.equal(count(/Master's student/), 1);
  assert.equal(count(/PhD dropout/), 1);
  assert.ok(count(/Bootcamp grad/) >= 2, 'too few bootcamp graduates');
  assert.ok(count(/Self-taught/) >= 2, 'too few self-taught');
  assert.ok(count(/switching|Bootcamp grad, ex-/) >= 3, 'too few career switchers');
  assert.ok(count(/laid off/) >= 5, 'too few laid off');
  assert.equal(count(/Serial intern/), 1);
  assert.ok(count(/^/) - everyone.filter((c) => c.age === 'young').length >= 12, 'too few people past uni');
  // The stage agrees with the role and about lines.
  const stageOf = (type: string): string => everyone.find((c) => c.type === type)?.stage ?? '';
  assert.match(stageOf('Bootcamper'), /Bootcamp grad/);
  assert.match(stageOf('Postgrad'), /Master's student/);
  assert.match(stageOf('Dropout'), /1st year/);
  assert.match(stageOf('Intern'), /Serial intern/);
  assert.equal(stageOf('OpenToWork'), 'Fresh CS grad');
  assert.match(stageOf('Larper'), /ex-intern/);
});

// ---------------------------------------------------------------------------
// Traits, and who holds them
// ---------------------------------------------------------------------------

void test('traits: at least 15, unique kebab ids, all 8 tags, about half +2 and half -2', () => {
  assert.ok(TRAITS.length >= 15, `${TRAITS.length} traits`);
  const ids = TRAITS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'a trait id repeats');
  for (const t of TRAITS) {
    assert.ok(KEBAB.test(t.id), `trait id "${t.id}" is not kebab-case`);
    assert.ok(TAGS.includes(t.tag), `${t.id}: unknown tag ${t.tag}`);
    assert.ok(t.mod === 2 || t.mod === -2, `${t.id}: mod ${t.mod}`);
    assert.ok(t.text.length > 0 && t.text.length <= LIMITS.traitText, `${t.id}: text length ${t.text.length}`);
  }
  for (const tag of TAGS) assert.ok(TRAITS.some((t) => t.tag === tag), `no trait for tag ${tag}`);
  const plus = TRAITS.filter((t) => t.mod === 2).length;
  const minus = TRAITS.length - plus;
  assert.ok(Math.abs(plus - minus) <= 3, `${plus} traits +2 against ${minus} -2`);
});

void test('every trait has 2+ feedback lines that use {worker} and nothing else', () => {
  for (const t of TRAITS) {
    assert.ok(t.feedback.length >= 2, `${t.id}: ${t.feedback.length} feedback lines`);
    assert.equal(new Set(t.feedback).size, t.feedback.length, `${t.id}: a feedback line repeats`);
    for (const line of t.feedback) {
      assert.ok(line.includes('{worker}'), `${t.id}: feedback without {worker}: "${line}"`);
      assert.deepEqual(
        placeholders(line).filter((p) => p !== 'worker'),
        [],
        `${t.id}: feedback may only use {worker}: "${line}"`
      );
      assert.ok(line.length <= LIMITS.feedback, `${t.id}: feedback length ${line.length}`);
    }
  }
});

/** The words a tag is shown with: a CV line hints at the trait, it does not name it. */
const TAG_WORDS: Record<Tag, RegExp> = {
  startup: /startup/i,
  legacy: /legacy/i,
  meetings: /meeting/i,
  office: /\boffice/i,
  remote: /\bremote/i,
  ai: /\bAI\b/,
  oncall: /on-?call/i,
  clients: /\bclients?\b/i,
};

void test('every character has a real trait and three unique CV lines of their own, within the limits', () => {
  const traitIds = new Set(TRAITS.map((t) => t.id));
  const seen = new Map<string, string>();
  for (const r of REGULARS) for (const b of r.bios) seen.set(b, r.name);
  for (const c of CAST) {
    assert.ok(traitIds.has(c.traitId), `${c.name}: unknown trait "${c.traitId}"`);
    assert.equal(c.bios.length, 3, `${c.name}: ${c.bios.length} CV lines`);
    for (const b of c.bios) {
      assert.ok(b.length > 0 && b.length <= LIMITS.cvLine, `${c.name}: CV line length ${b.length}: "${b}"`);
      assert.deepEqual(placeholders(b), [], `${c.name}: CV lines use no placeholders`);
      // Unique across the whole cast and the regulars, not only within the character.
      assert.equal(seen.get(b), undefined, `${c.name}: CV line also belongs to ${seen.get(b) ?? ''}: "${b}"`);
      seen.set(b, c.name);
    }
  }
});

void test('all 16 traits are used, each by 2 to 4 of the 45 characters, with +2 and -2 balanced', () => {
  const everyone = [...CAST, ...REGULARS];
  assert.equal(everyone.length, 45);
  for (const t of TRAITS) {
    const holders = everyone.filter((c) => c.traitId === t.id).map((c) => c.name);
    assert.ok(holders.length >= 2 && holders.length <= 4, `${t.id} is held by ${holders.length}: ${holders.join(', ')}`);
    // A regular is in the lobby every day: one more holder of their trait is enough.
    if (REGULARS.some((r) => r.traitId === t.id)) assert.equal(holders.length, 2, `${t.id}: a regular's trait`);
  }
  const modOf = (id: string): number => TRAITS.find((t) => t.id === id)?.mod ?? 0;
  const plus = everyone.filter((c) => modOf(c.traitId) === 2).length;
  const minus = everyone.filter((c) => modOf(c.traitId) === -2).length;
  assert.equal(plus + minus, everyone.length);
  assert.ok(Math.abs(plus - minus) <= 1, `${plus} people with a +2 trait against ${minus} with a -2`);
  // The 12 dealt in a day can all differ: the cast alone holds at least 12 traits.
  assert.ok(new Set(CAST.map((c) => c.traitId)).size >= 12);
});

void test('a CV line hints at the trait without naming it: no trait text, no tag word', () => {
  for (const c of [...CAST, ...REGULARS]) {
    const trait = TRAITS.find((t) => t.id === c.traitId);
    assert.ok(trait, `${c.name}: trait`);
    for (const b of c.bios) {
      assert.ok(!b.toLowerCase().includes(trait.text.toLowerCase()), `${c.name}: CV line gives the trait text: "${b}"`);
      assert.ok(!TAG_WORDS[trait.tag].test(b), `${c.name}: CV line names the tag ${trait.tag}: "${b}"`);
      assert.ok(!b.includes(c.name), `${c.name}: a CV line is in the first person, not about "${c.name}"`);
    }
  }
});

void test('rejection lines read naturally for whoever holds the trait: no line names a character', () => {
  const names = [...CAST, ...REGULARS].flatMap((c) => [c.name, c.type]);
  for (const t of TRAITS) {
    for (const line of t.feedback) {
      for (const name of names) {
        assert.ok(!new RegExp(`\\b${name}\\b`, 'i').test(line), `${t.id}: feedback says "${name}": "${line}"`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Regulars
// ---------------------------------------------------------------------------

void test('regulars: exactly 3, unique ids and names, skills 1-5 summing to 9, real traits, 3+ CV lines', () => {
  assert.equal(REGULARS.length, 3);
  assert.equal(new Set(REGULARS.map((r) => r.id)).size, 3, 'a regular id repeats');
  assert.equal(new Set(REGULARS.map((r) => r.name)).size, 3, 'a regular name repeats');
  assert.equal(new Set(REGULARS.map((r) => r.traitId)).size, 3, 'two regulars share a trait');
  const traitIds = new Set(TRAITS.map((t) => t.id));
  for (const r of REGULARS) {
    assert.ok(KEBAB.test(r.id) && !GENERATED_ID.test(r.id), `regular id "${r.id}"`);
    assert.ok(r.name.length > 0 && r.name.length <= LIMITS.name, `${r.id}: name length`);
    assert.ok(r.role.length > 0 && r.role.length <= LIMITS.roleText, `${r.id}: role length`);
    assert.ok(r.about.length > 0 && r.about.length <= LIMITS.about, `${r.id}: about length ${r.about.length}`);
    let sum = 0;
    for (const skill of SKILLS) {
      const v = r.skills[skill];
      assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, `${r.id}: ${skill} ${v}`);
      sum += v;
    }
    assert.equal(sum, 9, `${r.id}: skills sum to ${sum}`);
    assert.ok(traitIds.has(r.traitId), `${r.id}: unknown trait "${r.traitId}"`);
    assert.ok(r.bios.length >= 3, `${r.id}: ${r.bios.length} CV lines`);
    assert.equal(new Set(r.bios).size, r.bios.length, `${r.id}: a CV line repeats`);
    for (const b of r.bios) assert.ok(b.length > 0 && b.length <= LIMITS.cvLine, `${r.id}: CV line length`);
  }
  const tops = REGULARS.map((r) => SKILLS.reduce((a, b) => (r.skills[b] > r.skills[a] ? b : a)));
  assert.equal(new Set(tops).size, 3, 'the 3 regulars should each lead a different skill');
  // Skills fit the character: the graduate codes, the vibecoder does not, the poster talks.
  const skillsOf = (id: string) => REGULARS.find((r) => r.id === id)?.skills;
  assert.deepEqual(skillsOf('opentowork'), { muscle: 5, brains: 3, charm: 1 });
  assert.deepEqual(skillsOf('vibecoder'), { muscle: 2, brains: 4, charm: 3 });
  assert.deepEqual(skillsOf('larper'), { muscle: 1, brains: 3, charm: 5 });
});

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

void test('post ids are unique kebab-case across normal, team and Big Tech posts; titles unique', () => {
  const ids = ALL_POSTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'a post id repeats');
  for (const id of ids) assert.ok(KEBAB.test(id), `post id "${id}" is not kebab-case`);
  const titles = ALL_POSTS.map((p) => p.title.toLowerCase());
  assert.equal(new Set(titles).size, titles.length, 'a post title repeats');
});

void test('post counts: >= 45 normal posts (>= 5 per role), >= 6 team posts', () => {
  assert.ok(POSTS.length >= 45, `${POSTS.length} normal posts`);
  for (const role of ROLE_LIST) {
    const n = POSTS.filter((p) => p.role === role).length;
    assert.ok(n >= 5, `${role}: ${n} normal posts`);
  }
  assert.ok(TEAM_POSTS.length >= 6, `${TEAM_POSTS.length} team posts`);
});

void test('post text fields respect their limits', () => {
  for (const p of ALL_POSTS) {
    assert.ok(p.title.length > 0 && p.title.length <= LIMITS.title, `${p.id}: title length ${p.title.length}`);
    assert.ok(p.client.length > 0 && p.client.length <= LIMITS.client, `${p.id}: client length ${p.client.length}`);
    assert.ok(p.blurb.length > 0 && p.blurb.length <= LIMITS.blurb, `${p.id}: blurb length ${p.blurb.length}`);
    for (const key of ['great', 'ok', 'missed'] as const) {
      const line = p.lines[key];
      assert.ok(line.length > 0 && line.length <= LIMITS.hireLine, `${p.id}: ${key} line length ${line.length}`);
    }
  }
});

void test('tags: 1 or 2 distinct known tags per post; every tag used on 4+ normal posts', () => {
  for (const p of ALL_POSTS) {
    assert.ok(p.tags.length >= 1 && p.tags.length <= 2, `${p.id}: ${p.tags.length} tags`);
    assert.equal(new Set(p.tags).size, p.tags.length, `${p.id}: a tag repeats`);
    for (const tag of p.tags) assert.ok(TAGS.includes(tag), `${p.id}: unknown tag ${tag}`);
  }
  for (const tag of TAGS) {
    const n = POSTS.filter((p) => p.tags.includes(tag)).length;
    assert.ok(n >= 4, `tag ${tag} is on only ${n} normal posts`);
  }
});

void test('normal posts: team false, slots 1-2 (about 30% slots 2), duration 1-2, pay 20-60 in tens', () => {
  for (const p of POSTS) {
    assert.equal(p.team, false, `${p.id}: team`);
    assert.ok(p.slots === 1 || p.slots === 2, `${p.id}: slots ${p.slots}`);
    assert.ok(p.duration === 1 || p.duration === 2, `${p.id}: duration ${p.duration}`);
    assert.ok(p.pay >= 20 && p.pay <= 60 && p.pay % 10 === 0, `${p.id}: pay ${p.pay}`);
    assert.ok(ROLE_LIST.includes(p.role), `${p.id}: role ${p.role}`);
  }
  const doubles = POSTS.filter((p) => p.slots === 2).length / POSTS.length;
  assert.ok(doubles >= 0.2 && doubles <= 0.4, `${(doubles * 100).toFixed(0)}% of normal posts take 2`);
});

void test('normal post needs: one skill at 3-6, or two skills at 2-4 each; intern needs 2-3 and pay 20-30', () => {
  for (const p of POSTS) {
    const needs = needsOf(p);
    assert.ok(needs.length === 1 || needs.length === 2, `${p.id}: ${needs.length} needs`);
    for (const [skill, level] of needs) {
      assert.ok(Number.isInteger(level), `${p.id}: ${skill} ${level}`);
      if (needs.length === 1) assert.ok(level >= 3 && level <= 6, `${p.id}: ${skill} ${level}`);
      else assert.ok(level >= 2 && level <= 4, `${p.id}: ${skill} ${level}`);
      if (p.role === 'intern') assert.ok(level >= 2 && level <= 3, `${p.id}: intern ${skill} ${level}`);
    }
    if (p.role === 'intern') assert.ok(p.pay <= 30, `${p.id}: intern pay ${p.pay}`);
  }
});

/** Skills each role may need: frontend Code+People, backend Code+Logic, data Logic (+Code), qa Logic+People. */
const ROLE_SHAPES: Record<Exclude<Role, 'intern'>, { allowed: Skill[]; required: Skill[] }> = {
  frontend: { allowed: ['muscle', 'charm'], required: [] },
  backend: { allowed: ['muscle', 'brains'], required: [] },
  data: { allowed: ['brains', 'muscle'], required: ['brains'] },
  qa: { allowed: ['brains', 'charm'], required: [] },
};

void test('role need shapes hold on normal and team posts', () => {
  for (const p of ALL_POSTS) {
    if (p.role === 'intern') {
      assert.ok(!p.team, `${p.id}: the team post cannot be an intern post`);
      continue;
    }
    const shape = ROLE_SHAPES[p.role];
    const skills = needsOf(p).map(([s]) => s);
    for (const s of skills) assert.ok(shape.allowed.includes(s), `${p.id} (${p.role}) needs ${s}`);
    for (const s of shape.required) assert.ok(skills.includes(s), `${p.id} (${p.role}) must need ${s}`);
  }
});

void test('each role mixes single-skill and two-skill posts', () => {
  for (const role of ROLE_LIST) {
    const list = POSTS.filter((p) => p.role === role);
    assert.ok(list.some((p) => needsOf(p).length === 1), `${role}: no single-skill post`);
    assert.ok(list.some((p) => needsOf(p).length === 2), `${role}: no two-skill post`);
  }
});

void test('team posts: team true, slots 3, one or two skills at 9-13, pay 80-120 in tens, duration 2-3', () => {
  for (const p of TEAM_POSTS) {
    assert.equal(p.team, true, `${p.id}: team`);
    assert.equal(p.slots, 3, `${p.id}: slots`);
    assert.ok(p.duration === 2 || p.duration === 3, `${p.id}: duration ${p.duration}`);
    assert.ok(p.pay >= 80 && p.pay <= 120 && p.pay % 10 === 0, `${p.id}: pay ${p.pay}`);
    const needs = needsOf(p);
    assert.ok(needs.length === 1 || needs.length === 2, `${p.id}: ${needs.length} needs`);
    for (const [skill, level] of needs) {
      assert.ok(Number.isInteger(level) && level >= 9 && level <= 13, `${p.id}: ${skill} ${level}`);
    }
  }
});

void test('every normal post can be done great by some possible applicant (skill 5, trait +2)', () => {
  // A generated applicant has skills 1-5 summing to 9; a +2 trait on a tag
  // the post carries lifts every needed skill.
  for (const p of POSTS) {
    const needs = needsOf(p);
    const plus = TRAITS.some((t) => t.mod === 2 && p.tags.includes(t.tag)) ? 2 : 0;
    const base = needs.reduce((sum, [, level]) => sum + Math.max(1, level - plus), 0);
    const ok = needs.every(([, level]) => level - plus <= 5) && base <= 9 - (3 - needs.length);
    assert.ok(ok, `${p.id}: no applicant could ever do it great`);
  }
});

// ---------------------------------------------------------------------------
// "What they want": the only clue to a post's needs before the interview
// ---------------------------------------------------------------------------

void test('every post has 2 or 3 "What they want" lines, short, distinct, without placeholders or digits of its needs', () => {
  const all = ALL_POSTS.flatMap((p) => p.wants ?? []);
  assert.equal(new Set(all).size, all.length, 'a "What they want" line repeats across posts');
  for (const p of ALL_POSTS) {
    const wants = p.wants ?? [];
    assert.ok(wants.length === 2 || wants.length === 3, `${p.id}: ${wants.length} lines`);
    for (const line of wants) {
      assert.ok(line.length >= 12 && line.length <= LIMITS.want, `${p.id}: line length ${line.length}: "${line}"`);
      assert.deepEqual(placeholders(line), [], `${p.id}: placeholder in "${line}"`);
      assert.ok(!/[.!]$/.test(line), `${p.id}: a bullet does not end in a full stop: "${line}"`);
      // The screen names of the skills would give the game away.
      for (const skill of SKILLS) {
        assert.ok(!new RegExp(`\b${SKILL_LABELS[skill]}\b`).test(line), `${p.id}: "${line}" names ${SKILL_LABELS[skill]}`);
      }
    }
  }
});

void test('each "What they want" line hints at exactly one skill the post needs, at the strength it needs it', () => {
  for (const p of ALL_POSTS) {
    const needs = needsOf(p);
    const hinted = new Set<Skill>();
    for (const line of p.wants ?? []) {
      const { skills, strengths } = readWant(line);
      assert.equal(skills.length, 1, `${p.id}: "${line}" hints at ${skills.length === 0 ? 'no skill' : skills.join(' and ')}`);
      assert.equal(strengths.length, 1, `${p.id}: "${line}" reads as ${strengths.length === 0 ? 'no strength' : strengths.join(' and ')}`);
      const skill = skills[0];
      const need = needs.find(([s]) => s === skill);
      assert.ok(skill !== undefined && need !== undefined, `${p.id}: "${line}" hints at ${skill}, which the post does not need`);
      const want: Strength = needStrength(need[1], p.team);
      assert.equal(strengths[0], want, `${p.id}: "${line}" reads ${strengths[0]} but ${skill} ${need[1]} is ${want}`);
      hinted.add(skill);
    }
    // Never silent about a skill the post needs.
    for (const [skill] of needs) assert.ok(hinted.has(skill), `${p.id}: no line hints at ${skill}`);
  }
});

void test('the strength bands: light up to 3, solid 4, heavy 5 and up; a team of three 9, 10-11, 12 and up', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 9].map((n) => needStrength(n, false)), ['light', 'light', 'solid', 'heavy', 'heavy', 'heavy']);
  assert.deepEqual([9, 10, 11, 12, 13].map((n) => needStrength(n, true)), ['light', 'solid', 'solid', 'heavy', 'heavy']);
  // The three examples the tips and the docs teach.
  assert.deepEqual(readWant('Rockstar who ships on day one'), { skills: ['muscle'], strengths: ['heavy'] });
  assert.deepEqual(readWant('Data-driven self-starter. Top 1% only'), { skills: ['brains'], strengths: ['heavy'] });
  assert.deepEqual(readWant('Strong internal relationships'), { skills: ['charm'], strengths: ['solid'] });
  assert.deepEqual(readWant('Only if the CEO knows your dad'), { skills: ['charm'], strengths: ['heavy'] });
  assert.deepEqual(readWant('A referral is a plus'), { skills: ['charm'], strengths: ['light'] });
});

void test('every strength of every skill is taught by several posts', () => {
  const seen = new Map<string, number>();
  for (const p of ALL_POSTS) {
    for (const line of p.wants ?? []) {
      const { skills, strengths } = readWant(line);
      const key = `${skills[0] ?? ''} ${strengths[0] ?? ''}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  for (const skill of SKILLS) {
    for (const strength of ['light', 'solid', 'heavy'] as const) {
      assert.ok((seen.get(`${skill} ${strength}`) ?? 0) >= 4, `only ${seen.get(`${skill} ${strength}`) ?? 0} lines are ${strength} ${skill}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Lines and placeholders
// ---------------------------------------------------------------------------

void test('hire lines use only {worker} and {team}; missed lines use neither', () => {
  for (const p of ALL_POSTS) {
    for (const key of ['great', 'ok'] as const) {
      const bad = placeholders(p.lines[key]).filter((x) => x !== 'worker' && x !== 'team');
      assert.deepEqual(bad, [], `${p.id}: ${key} line uses ${bad.join(', ')}`);
    }
    assert.deepEqual(placeholders(p.lines.missed), [], `${p.id}: missed line uses a placeholder`);
  }
});

void test('no stray placeholders in titles, blurbs, clients, names, roles or trait text', () => {
  for (const p of ALL_POSTS) {
    for (const text of [p.title, p.blurb, p.client]) assert.deepEqual(placeholders(text), [], `${p.id}: "${text}"`);
  }
  for (const t of TRAITS) assert.deepEqual(placeholders(t.text), [], `${t.id}: trait text`);
  for (const r of REGULARS) {
    for (const text of [r.name, r.role, ...r.bios]) assert.deepEqual(placeholders(text), [], `${r.id}: "${text}"`);
  }
});

// ---------------------------------------------------------------------------
// Chemistry
// ---------------------------------------------------------------------------

void test('chemistry: at most 6 rules, unique ids, two different real traits, bonus 20 / 10 / -10, line with {a} and {b} within 110 chars', () => {
  assert.ok(CHEMISTRY.length <= 6, `${CHEMISTRY.length} chemistry rules`);
  assert.equal(new Set(CHEMISTRY.map((c) => c.id)).size, CHEMISTRY.length, 'a chemistry id repeats');
  const traitIds = new Set(TRAITS.map((t) => t.id));
  const pairs = new Set<string>();
  for (const c of CHEMISTRY) {
    assert.ok(KEBAB.test(c.id), `chemistry id "${c.id}"`);
    assert.ok(traitIds.has(c.a), `${c.id}: unknown trait "${c.a}"`);
    assert.ok(traitIds.has(c.b), `${c.id}: unknown trait "${c.b}"`);
    assert.notEqual(c.a, c.b, `${c.id}: a and b are the same trait`);
    const pair = [c.a, c.b].sort().join('+');
    assert.ok(!pairs.has(pair), `${c.id}: trait pair used twice`);
    pairs.add(pair);
    assert.ok([20, 10, -10].includes(c.bonus), `${c.id}: bonus ${c.bonus} (must be 20, 10 or -10)`);
    assert.ok(c.line.length > 0 && c.line.length <= LIMITS.chemistryLine, `${c.id}: line length`);
    const used = placeholders(c.line);
    assert.ok(used.includes('a') && used.includes('b'), `${c.id}: line must use {a} and {b}`);
    assert.deepEqual(used.filter((x) => x !== 'a' && x !== 'b'), [], `${c.id}: line uses other placeholders`);
  }
});

// ---------------------------------------------------------------------------
// Safety and wording
// ---------------------------------------------------------------------------

void test('no real company, product or job-site names anywhere (word boundary, any case)', () => {
  for (const [where, text] of playerText()) {
    const hit = DENY_RE.exec(text);
    assert.equal(hit, null, `${where}: "${hit?.[0] ?? ''}" in "${text}"`);
  }
});

void test('no internal skill words ("muscle", "brains", "charm") in player-facing text', () => {
  for (const [where, text] of playerText()) {
    const hit = SKILL_WORD_RE.exec(text);
    assert.equal(hit, null, `${where}: "${hit?.[0] ?? ''}" in "${text}"`);
  }
});

void test('no emoji or control characters in player-facing text', () => {
  for (const [where, text] of playerText()) {
    assert.ok(!/[\p{Extended_Pictographic}\p{Cc}]/u.test(text), `${where}: emoji or control character`);
    assert.equal(text, text.trim(), `${where}: leading or trailing space`);
  }
});

void test('config labels exist for every skill and tag used', () => {
  for (const skill of SKILLS) assert.ok(SKILL_LABELS[skill].length > 0);
  for (const tag of TAGS) assert.ok(TAG_LABELS[tag].length > 0);
});

// ---------------------------------------------------------------------------
// Big Tech
// ---------------------------------------------------------------------------

void test('every normal and team post is tier normal; every Big Tech post is tier big', () => {
  for (const p of [...POSTS, ...TEAM_POSTS]) assert.equal(p.tier, 'normal', `${p.id}: tier`);
  for (const p of BIG_TECH_POSTS) assert.equal(p.tier, 'big', `${p.id}: tier`);
});

void test('Big Tech companies: exactly 5 parodies, each with a codename team and a one-line personality', () => {
  assert.equal(BIG_TECH.length, 5);
  assert.equal(new Set(BIG_TECH.map((b) => b.id)).size, 5, 'a company id repeats');
  assert.equal(new Set(BIG_TECH.map((b) => b.name)).size, 5, 'a company name repeats');
  assert.equal(new Set(BIG_TECH.map((b) => b.team)).size, 5, 'a team codename repeats');
  const otherClients = new Set([...POSTS, ...TEAM_POSTS].map((p) => p.client));
  for (const b of BIG_TECH) {
    assert.ok(KEBAB.test(b.id), `company id "${b.id}"`);
    assert.ok(/^[A-Z][a-z]+$/.test(b.name), `${b.id}: name "${b.name}" should be one capitalised word`);
    assert.ok(b.name.length <= LIMITS.client, `${b.id}: name length`);
    assert.ok(!otherClients.has(b.name), `${b.id}: a normal post already uses "${b.name}"`);
    // Codename style: "Project Something" or "Team Something".
    assert.ok(/^(Project|Team) [A-Z]/.test(b.team) && b.team.length <= LIMITS.bigTeam, `${b.id}: team "${b.team}"`);
    assert.ok(b.personality.length > 0 && b.personality.length <= LIMITS.personality, `${b.id}: personality length ${b.personality.length}`);
    assert.ok(!b.personality.includes('\n'), `${b.id}: the personality is one line`);
    assert.deepEqual(placeholders(b.name + b.team + b.personality), [], `${b.id}: placeholder`);
  }
});

void test('Big Tech posts: 10, two per company and two per role, one opening, judged alone, 2 hr interview', () => {
  assert.equal(BIG_TECH_POSTS.length, 10);
  for (const b of BIG_TECH) {
    assert.equal(BIG_TECH_POSTS.filter((p) => p.client === b.name).length, 2, `${b.name}: posts`);
  }
  for (const role of ROLE_LIST) {
    assert.equal(BIG_TECH_POSTS.filter((p) => p.role === role).length, 2, `${role}: Big Tech posts`);
  }
  for (const p of BIG_TECH_POSTS) {
    assert.ok(p.id.startsWith('big-'), `${p.id}: id`);
    assert.ok(BIG_TECH.some((b) => b.name === p.client), `${p.id}: client "${p.client}" is not a Big Tech company`);
    assert.equal(p.team, false, `${p.id}: team`);
    assert.equal(p.slots, 1, `${p.id}: slots`);
    assert.equal(p.duration, 2, `${p.id}: duration`);
  }
  // Every tag turns up, so every trait can matter on some Big Tech day.
  for (const tag of TAGS) assert.ok(BIG_TECH_POSTS.some((p) => p.tags.includes(tag)), `no Big Tech post is tagged ${tag}`);
});

void test('Big Tech posts pay 2.5 to 3 times a normal post and need much more than any normal post', () => {
  const normalPay = POSTS.reduce((sum, p) => sum + p.pay, 0) / POSTS.length;
  const hardestNormal = Math.max(...POSTS.map((p) => needsOf(p).reduce((sum, [, level]) => sum + level, 0)));
  for (const p of BIG_TECH_POSTS) {
    assert.ok(p.pay % 10 === 0, `${p.id}: pay ${p.pay}`);
    const times = p.pay / normalPay;
    assert.ok(times >= 2.5 && times <= 3, `${p.id}: pay ${p.pay} is ${times.toFixed(2)} times a normal post (${normalPay.toFixed(0)})`);
    // Fit % rule: one skill at 9-10 or two skills at 6-9 adding up to 15-16, so
    // the best applicant of a typical day (skills 1-5, a trait worth 2) fits 45-70%.
    const needs = needsOf(p);
    const total = needs.reduce((sum, [, level]) => sum + level, 0);
    assert.ok(needs.length === 1 || needs.length === 2, `${p.id}: ${needs.length} needs`);
    for (const [skill, level] of needs) {
      assert.ok(Number.isInteger(level), `${p.id}: ${skill} ${level}`);
      if (needs.length === 1) assert.ok(level >= 9 && level <= 10, `${p.id}: ${skill} ${level}`);
      else assert.ok(level >= 6 && level <= 9, `${p.id}: ${skill} ${level}`);
    }
    if (needs.length === 2) assert.ok(total >= 15 && total <= 16, `${p.id}: needs add up to ${total}`);
    assert.ok(total >= hardestNormal + 1, `${p.id}: needs ${total} against the hardest normal post's ${hardestNormal}`);
    // The best skills a card can show (5, or 8 over two skills) fit 45-60%; with a +2 trait at most 80%.
    const shown = Math.min(total, needs.length === 1 ? 5 : 8);
    assert.ok((100 * shown) / total >= 45 && (100 * shown) / total <= 60, `${p.id}: best visible fit`);
  }
});

void test('Big Tech house style: 7 interview rounds, six-figure badge numbers, free snacks, layoffs by email, a family of 180,000', () => {
  const text = (p: JobDef): string => [p.blurb, p.lines.great, p.lines.ok, p.lines.missed].join(' ');
  const count = (re: RegExp): number => BIG_TECH_POSTS.filter((p) => re.test(text(p))).length;
  assert.ok(count(/\b7 (interview )?rounds\b|\ball 7 rounds\b|\bround 7\b/i) >= 7, 'too few posts mention the 7 rounds');
  assert.ok(count(/badge numbers? (passed )?[1-9]\d\d,\d{3}/i) >= 4, 'too few six-figure badge numbers');
  assert.ok(count(/free snacks?|snacks are still free/i) >= 4, 'too few free snacks');
  assert.ok(count(/layoff email/i) >= 1, 'no layoffs by email');
  assert.ok(count(/family of 180,000/i) >= 2, 'nobody is a family of 180,000');
});
