// PLACEHOLDER content (phase B1). The content agent replaces this file.
// Chemistry rules (<= 6), applied from phase B2 when CHEMISTRY_ENABLED.
import type { ChemistryRule } from '../types.ts';

export const CHEMISTRY: ChemistryRule[] = [
  { id: 'chem-1', a: 'meetings-plus', b: 'meetings-minus', bonus: -10, line: 'PLACEHOLDER: {a} and {b} argued.' },
  { id: 'chem-2', a: 'ai-plus', b: 'legacy-plus', bonus: 10, line: 'PLACEHOLDER: {a} and {b} clicked.' },
  { id: 'chem-3', a: 'remote-plus', b: 'office-plus', bonus: -10, line: 'PLACEHOLDER: {a} and {b} never met.' },
  { id: 'chem-4', a: 'oncall-plus', b: 'startup-plus', bonus: 10, line: 'PLACEHOLDER: {a} and {b} never slept.' },
];
