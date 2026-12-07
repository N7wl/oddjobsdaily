// PLACEHOLDER content (phase B1). The content agent replaces this file.
// Hidden traits: >= 15, about half +2 and half -2, covering all 8 tags.
// Each has >= 2 feedback lines using {worker}.
import type { Tag, TraitDef } from '../types.ts';

const trait = (id: string, tag: Tag, mod: 2 | -2, text: string): TraitDef => ({
  id,
  text,
  tag,
  mod,
  feedback: [
    `PLACEHOLDER: {worker} came back. Trait ${id} showed.`,
    `PLACEHOLDER: the client says {worker} and ${tag} did not mix.`,
  ],
});

export const TRAITS: TraitDef[] = [
  trait('startup-plus', 'startup', 2, 'PLACEHOLDER: loves a fast startup.'),
  trait('startup-minus', 'startup', -2, 'PLACEHOLDER: hates a fast startup.'),
  trait('legacy-plus', 'legacy', 2, 'PLACEHOLDER: loves legacy code.'),
  trait('legacy-minus', 'legacy', -2, 'PLACEHOLDER: hates legacy code.'),
  trait('meetings-plus', 'meetings', 2, 'PLACEHOLDER: loves meetings.'),
  trait('meetings-minus', 'meetings', -2, 'PLACEHOLDER: hates meetings.'),
  trait('office-plus', 'office', 2, 'PLACEHOLDER: loves the office.'),
  trait('office-minus', 'office', -2, 'PLACEHOLDER: hates the office.'),
  trait('remote-plus', 'remote', 2, 'PLACEHOLDER: loves remote work.'),
  trait('remote-minus', 'remote', -2, 'PLACEHOLDER: hates remote work.'),
  trait('ai-plus', 'ai', 2, 'PLACEHOLDER: loves AI tools.'),
  trait('ai-minus', 'ai', -2, 'PLACEHOLDER: hates AI tools.'),
  trait('oncall-plus', 'oncall', 2, 'PLACEHOLDER: loves being on call.'),
  trait('oncall-minus', 'oncall', -2, 'PLACEHOLDER: hates being on call.'),
  trait('clients-plus', 'clients', 2, 'PLACEHOLDER: loves clients.'),
  trait('clients-minus', 'clients', -2, 'PLACEHOLDER: hates clients.'),
];
