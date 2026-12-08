// The content pack that daily generation draws from. Each part lives in its
// own file. The import from the engine is type-only, so there is no runtime
// cycle.
import type { ContentPack } from '../engine.ts';
import { BIG_TECH, BIG_TECH_POSTS } from './bigTech.ts';
import { CHARACTERS } from './characters.ts';
import { CHEMISTRY } from './chemistry.ts';
import { CV_LINES } from './cvLines.ts';
import { POSTS } from './posts.ts';
import { REGULARS } from './regulars.ts';
import { TEAM_POSTS } from './teamPosts.ts';
import { TRAITS } from './traits.ts';

export {
  BIG_TECH,
  BIG_TECH_POSTS,
  CHARACTERS,
  CHEMISTRY,
  CV_LINES,
  POSTS,
  REGULARS,
  TEAM_POSTS,
  TRAITS,
};

export const CONTENT: ContentPack = {
  characters: CHARACTERS,
  traits: TRAITS,
  cvLines: CV_LINES,
  regulars: REGULARS,
  posts: POSTS,
  teamPosts: TEAM_POSTS,
  bigPosts: BIG_TECH_POSTS,
  chemistry: CHEMISTRY,
};
