// The content pack generation draws from. Each part lives in its own file.
// Type-only import from the engine: no runtime cycle.
import type { ContentPack } from '../engine.ts';
import { CHEMISTRY } from './chemistry.ts';
import { CV_LINES } from './cvLines.ts';
import { NAMES } from './names.ts';
import { POSTS } from './posts.ts';
import { REGULARS } from './regulars.ts';
import { ROLES } from './roles.ts';
import { TEAM_POSTS } from './teamPosts.ts';
import { TRAITS } from './traits.ts';

export { CHEMISTRY, CV_LINES, NAMES, POSTS, REGULARS, ROLES, TEAM_POSTS, TRAITS };

export const CONTENT: ContentPack = {
  names: NAMES,
  traits: TRAITS,
  cvLines: CV_LINES,
  roles: ROLES,
  regulars: REGULARS,
  posts: POSTS,
  teamPosts: TEAM_POSTS,
  chemistry: CHEMISTRY,
};
