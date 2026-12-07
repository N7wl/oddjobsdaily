// PLACEHOLDER content (phase B1). The content agent replaces this file.
// Normal posts (team false, slots 1 or 2, each applicant judged alone):
// >= 45, across the 5 roles, respecting the role need shapes in
// docs/RECRUITER_SPEC.md. Needs: one skill at 3-6, or two at 2-4 each
// (intern: 2-3). Pay 20-60 in steps of 10 (intern 20-30). Duration 1-2.
import type { JobDef, Role, Skill, Tag } from '../types.ts';

type Needs = Partial<Record<Skill, number>>;

const ROLE_ORDER: Role[] = ['frontend', 'backend', 'data', 'qa', 'intern'];

const TAGS: Tag[] = ['startup', 'legacy', 'meetings', 'office', 'remote', 'ai', 'oncall', 'clients'];

const SHAPES: Record<Role, Needs[]> = {
  frontend: [
    { muscle: 4 }, { charm: 4 }, { muscle: 3, charm: 3 }, { muscle: 5 }, { charm: 5 },
    { muscle: 2, charm: 4 }, { muscle: 4, charm: 2 }, { muscle: 6 }, { charm: 3 }, { muscle: 3, charm: 4 },
  ],
  backend: [
    { muscle: 4 }, { brains: 4 }, { muscle: 3, brains: 3 }, { muscle: 5 }, { brains: 5 },
    { muscle: 2, brains: 4 }, { muscle: 4, brains: 2 }, { brains: 6 }, { muscle: 3 }, { muscle: 4, brains: 3 },
  ],
  data: [
    { brains: 4 }, { brains: 5 }, { brains: 3, muscle: 3 }, { brains: 3 }, { brains: 6 },
    { brains: 4, muscle: 2 }, { brains: 2, muscle: 4 }, { brains: 5 }, { brains: 4, muscle: 3 }, { brains: 3, muscle: 2 },
  ],
  qa: [
    { brains: 4 }, { charm: 4 }, { brains: 3, charm: 3 }, { charm: 5 }, { brains: 5 },
    { brains: 2, charm: 4 }, { brains: 4, charm: 2 }, { charm: 6 }, { brains: 3 }, { brains: 3, charm: 4 },
  ],
  intern: [
    { muscle: 3 }, { brains: 3 }, { charm: 3 }, { muscle: 2, brains: 2 }, { brains: 2, charm: 3 },
    { muscle: 3, charm: 2 }, { muscle: 2, charm: 2 }, { brains: 3, muscle: 3 }, { charm: 3 }, { brains: 2, charm: 2 },
  ],
};

const total = (needs: Needs): number => (needs.muscle ?? 0) + (needs.brains ?? 0) + (needs.charm ?? 0);

const payFor = (role: Role, needs: Needs, duration: 1 | 2): number => {
  const keys = Object.keys(needs).length;
  const base = keys === 1 ? 10 * (total(needs) - 1) : 10 * (total(needs) - 3);
  const raw = Math.min(60, Math.max(20, base + (duration === 2 ? 10 : 0)));
  return role === 'intern' ? Math.min(30, raw) : raw;
};

const post = (role: Role, i: number, needs: Needs): JobDef => {
  const n = String(i + 1).padStart(2, '0');
  const duration: 1 | 2 = i % 3 === 2 ? 2 : 1;
  const slots: 1 | 2 = i === 1 || i === 4 || i === 7 ? 2 : 1;
  const r = ROLE_ORDER.indexOf(role);
  const first = TAGS[(i + r * 3) % TAGS.length] ?? 'startup';
  const second = TAGS[(i + r * 3 + 3) % TAGS.length] ?? 'remote';
  return {
    id: `${role}-${n}`,
    title: `PLACEHOLDER ${role} post ${n}`,
    client: `Client ${role} ${n}`,
    blurb: `PLACEHOLDER blurb for the ${role} post ${n}.`,
    role,
    tags: i % 2 === 0 ? [first] : [first, second],
    needs,
    slots,
    team: false,
    duration,
    pay: payFor(role, needs, duration),
    lines: {
      great: 'PLACEHOLDER: {worker} got the job.',
      ok: 'PLACEHOLDER: {worker} scraped in.',
      missed: 'PLACEHOLDER: nobody applied in time.',
    },
  };
};

export const POSTS: JobDef[] = ROLE_ORDER.flatMap((role) =>
  SHAPES[role].map((needs, i) => post(role, i, needs))
);
