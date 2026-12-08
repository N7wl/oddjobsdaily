// The vocabulary of "What they want" on a job post.
//
// A post never shows what it needs before the interview. It shows two or
// three lines of corporate speak instead, and every line is a clue to exactly
// one needed skill and how demanding the post is about it. The words below
// are that code: content.test.ts holds every post to it, so a player who
// learns it over a few shifts can read any post.
//
// Which skill a line is about:
//   Code  = building, shipping, fixing ("ships on day one", "hotfix")
//   Logic = numbers, puzzles, debugging, analysis ("data-driven", "detail")
//   Nepo  = who you know ("relationships", "a referral", "knows your dad")
// How demanding:
//   light = "some", "basic", "a plus", "helps", "nice to have"
//   solid = "strong", "proven", "solid", "comfortable", "experienced"
//   heavy = "rockstar", "ninja", "10x", "world-class", "must", "only"
import type { Skill } from '../types.ts';

/** How demanding a post is about one skill, as its wording says it. */
export type Strength = 'light' | 'solid' | 'heavy';

/**
 * The strength of a need. For one person (skills run 1 to 5): up to 3 is
 * light (an average applicant covers it), 4 is solid (a strong one), 5 and up
 * is heavy (the best in the lobby, or a trait that helps). The team post's
 * number is a total for three people judged together, so its bands are
 * wider: up to 9 (3 each), 10 or 11, 12 and up.
 */
export const needStrength = (need: number, team: boolean): Strength => {
  const [light, solid] = team ? [9, 11] : [3, 4];
  if (need <= light) return 'light';
  return need <= solid ? 'solid' : 'heavy';
};

/** The words that say which skill a line is about. */
export const SKILL_JARGON: Record<Skill, RegExp> = {
  muscle:
    /\b(build(s|ing|ers?)?|built|ship(s|ping|ped)?|fix(es|ing|ed|er)?|cod(e|ing|er)|deploy(s|ing)?|hands-on|keyboard|commits?|patch(es)?|hotfix(es)?|typing)\b/i,
  brains:
    /\b(data(-driven)?|numbers?|puzzles?|debug(s|ging)?|analysis|analytical|spreadsheets?|logic(al)?|details?|riddles?|patterns?|charts?)\b/i,
  charm:
    /\b(relationships?|connections?|network(s|ing)?|referrals?|friends?|knows|dad|uncle|cousin|golf|vouch(ed|es)?|first-name terms)\b/i,
};

/** The words that say how demanding a line is. */
export const STRENGTH_JARGON: Record<Strength, RegExp> = {
  light: /\b(some|basic|a plus|helps|nice to have|a bonus|welcome|preferred|now and then|a little|ideally)\b/i,
  solid: /\b(strong|proven|solid|comfortable|experienced|confident|track record|reliable)\b/i,
  heavy:
    /\b(rockstars?|ninja|10x|world-class|obsessed|only|day one|non-negotiable|guru|wizard|legend|elite|must|live and breathe|in your sleep)\b|top 1%/i,
};

const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];
const STRENGTHS: Strength[] = ['light', 'solid', 'heavy'];

/** What one "What they want" line says: the skills and strengths its words point at. */
export const readWant = (line: string): { skills: Skill[]; strengths: Strength[] } => ({
  skills: SKILLS.filter((skill) => SKILL_JARGON[skill].test(line)),
  strengths: STRENGTHS.filter((strength) => STRENGTH_JARGON[strength].test(line)),
});
