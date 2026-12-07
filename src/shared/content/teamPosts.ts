// PLACEHOLDER content (phase B1). The content agent replaces this file.
// Team posts (team true, slots 3, judged on the three applicants' COMBINED
// skill): >= 6. Needs one or two skills at 9-13. Pay 80-120. Duration 2-3.
import type { JobDef, Role, Skill, Tag } from '../types.ts';

const team = (
  id: string,
  role: Role,
  needs: Partial<Record<Skill, number>>,
  duration: 2 | 3,
  pay: number,
  tags: Tag[]
): JobDef => ({
  id,
  title: `PLACEHOLDER team post ${id.slice(-2)}`,
  client: `Team Client ${id.slice(-2)}`,
  blurb: `PLACEHOLDER blurb for the team post ${id}.`,
  role,
  tags,
  needs,
  slots: 3,
  team: true,
  duration,
  pay,
  lines: {
    great: 'PLACEHOLDER: {team} all got hired.',
    ok: 'PLACEHOLDER: {team} just about got hired, led by {worker}.',
    missed: 'PLACEHOLDER: the client hired nobody.',
  },
});

export const TEAM_POSTS: JobDef[] = [
  team('team-01', 'backend', { muscle: 10 }, 2, 90, ['startup']),
  team('team-02', 'backend', { brains: 10, muscle: 9 }, 3, 110, ['legacy']),
  team('team-03', 'qa', { charm: 10, brains: 9 }, 2, 100, ['clients']),
  team('team-04', 'frontend', { muscle: 12 }, 3, 110, ['remote', 'ai']),
  team('team-05', 'data', { brains: 11 }, 2, 100, ['ai']),
  team('team-06', 'frontend', { charm: 11, muscle: 9 }, 3, 120, ['meetings', 'office']),
];
