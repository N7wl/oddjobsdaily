// PLACEHOLDER content (phase B1). The content agent replaces this file.
// CV lines: >= 40; about 30 hint at a trait (traitId), about 10 are neutral.
import type { CvLineDef } from '../types.ts';
import { TRAITS } from './traits.ts';

const hinted: CvLineDef[] = TRAITS.flatMap((t) => [
  { id: `cv-${t.id}-1`, text: `PLACEHOLDER CV line hinting at ${t.id} (one).`, traitId: t.id },
  { id: `cv-${t.id}-2`, text: `PLACEHOLDER CV line hinting at ${t.id} (two).`, traitId: t.id },
]);

const neutral: CvLineDef[] = Array.from({ length: 10 }, (_, i) => ({
  id: `cv-neutral-${String(i + 1).padStart(2, '0')}`,
  text: `PLACEHOLDER neutral CV line number ${i + 1}.`,
  traitId: null,
}));

export const CV_LINES: CvLineDef[] = [...hinted, ...neutral];
