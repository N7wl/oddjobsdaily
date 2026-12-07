// PLACEHOLDER content (phase B1). The content agent replaces this file.
// Exactly 3 regulars: in the 9am lobby every day, CV line rotates by day.
import type { RegularDef } from '../types.ts';

export const REGULARS: RegularDef[] = [
  {
    id: 'ada',
    name: 'Ada',
    role: 'PLACEHOLDER regular coder',
    skills: { muscle: 5, brains: 2, charm: 2 },
    traitId: 'meetings-minus',
    bios: ['PLACEHOLDER Ada CV line one.', 'PLACEHOLDER Ada CV line two.', 'PLACEHOLDER Ada CV line three.'],
  },
  {
    id: 'bao',
    name: 'Bao',
    role: 'PLACEHOLDER regular thinker',
    skills: { muscle: 2, brains: 5, charm: 2 },
    traitId: 'ai-plus',
    bios: ['PLACEHOLDER Bao CV line one.', 'PLACEHOLDER Bao CV line two.', 'PLACEHOLDER Bao CV line three.'],
  },
  {
    id: 'cy',
    name: 'Cy',
    role: 'PLACEHOLDER regular talker',
    skills: { muscle: 2, brains: 2, charm: 5 },
    traitId: 'clients-plus',
    bios: ['PLACEHOLDER Cy CV line one.', 'PLACEHOLDER Cy CV line two.', 'PLACEHOLDER Cy CV line three.'],
  },
];
