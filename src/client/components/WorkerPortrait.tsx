import type { Age, Look } from '../../shared/types';
import { hashId } from '../lib/format';

/**
 * `name` picks the face, so a character looks the same every day. `age`
 * (from the character's stage in life) limits it: students and fresh
 * graduates never go bald, grey or moustached, and only a long career may
 * have grey hair. Absent on days stored before characters had one: mid.
 * `look` keeps hair and facial hair in line with the first name: a
 * feminine look never goes bald or grows a moustache, a masculine one
 * never wears a bun, a bob or earrings. Absent on older days: any.
 */
type WorkerPortraitProps = { name: string; age: Age | undefined; look?: Look | undefined; size: number };

const SKIN = ['#f6d7bd', '#eebf9a', '#d9a273', '#b97c50', '#8f5a36', '#6b4226'];
const HAIR = ['#1f1713', '#4a2f1d', '#8a4b22', '#c99a3e'];
/** A long career: grey and white join in, and come up half the time. */
const HAIR_OLDER = ['#8c8782', '#4a2f1d', '#e9e4da', '#1f1713', '#8c8782', '#8a4b22'];
const SHIRT = [
  '#0e6661',
  '#a5460c',
  '#3f4f7a',
  '#7a5a00',
  '#6d3b5e',
  '#3d6b3a',
];
const BACKDROP = ['#dbe5ff', '#e3ecf5', '#e6e3f1', '#d9ecef'];
const HAIR_STYLES = ['crop', 'bob', 'bun', 'curls', 'bald', 'swoop'];
const EXTRAS = ['none', 'glasses', 'cap', 'moustache', 'earrings'];
/** Hair styles and extras that suit a look; `bald` and `moustache` only past the young band. */
const LOOK_HAIR: Record<Look, string[]> = {
  feminine: ['bob', 'bun', 'curls', 'swoop', 'bob'],
  masculine: ['crop', 'curls', 'swoop', 'bald', 'crop'],
};
const LOOK_EXTRAS: Record<Look, string[]> = {
  feminine: ['none', 'glasses', 'cap', 'earrings', 'earrings'],
  masculine: ['none', 'glasses', 'cap', 'moustache', 'none'],
};
const notYoung = (option: string): boolean => option !== 'bald' && option !== 'moustache';
const HEAD_RX = [9, 9.8, 10.5];

const INK = '#1c1410';

const CROP =
  'M14.2 19.5C13.4 10.5 19.5 7.6 24 7.6s10.6 2.9 9.8 11.9C32.4 15.4 29 13.6 24 13.6s-8.4 1.8-9.8 5.9z';
const SWOOP =
  'M14.2 20C12.8 9.5 21.5 6.8 27 7.8c5 .8 8 4.6 6.8 12.2-1-4-2.6-5.9-5.6-6.5-4 2.6-10 2-14 6.5z';

type Picker = <T>(options: T[], fallback: T) => T;

/** Peels one choice at a time off the hash so features vary independently. */
const makePicker = (seed: number): Picker => {
  let h = seed;
  return (options, fallback) => {
    const n = options.length;
    if (n === 0) return fallback;
    const choice = options[h % n] ?? fallback;
    h = Math.floor(h / n);
    return choice;
  };
};

export const WorkerPortrait = ({ name, age, look, size }: WorkerPortraitProps) => {
  const pick = makePicker(hashId(name));
  const young = age === 'young';
  const styles = look !== undefined ? LOOK_HAIR[look] : HAIR_STYLES;
  const extras = look !== undefined ? LOOK_EXTRAS[look] : EXTRAS;
  const skin = pick(SKIN, '#d9a273');
  const hairStyle = pick(young ? styles.filter(notYoung) : styles, 'crop');
  const hair = pick(age === 'older' ? HAIR_OLDER : HAIR, '#4a2f1d');
  const extra = pick(young ? extras.filter(notYoung) : extras, 'none');
  const shirt = pick(SHIRT, '#0e6661');
  const backdrop = pick(BACKDROP, '#e3ecf5');
  const rx = pick(HEAD_RX, 9.8);
  const bigSmile = pick([true, false], true);

  const capped = extra === 'cap';
  const moustache = extra === 'moustache';
  const mouthY = moustache ? 28.6 : 27.2;

  return (
    <svg
      className="portrait block"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="6" fill={backdrop} />

      {/* hair that sits behind the head */}
      {hairStyle === 'bob' && (
        <rect x="11.6" y="8.4" width="24.8" height="24" rx="11" fill={hair} />
      )}
      {hairStyle === 'bun' && !capped && (
        <circle cx="24" cy="6.6" r="4.2" fill={hair} />
      )}

      {/* shirt and neck */}
      <path d="M5 48c0-10 8-13.2 19-13.2S43 38 43 48z" fill={shirt} />
      <path
        d="M19.6 35.2L24 40l4.4-4.8"
        fill="none"
        stroke="#fffdf6"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="20.4" y="27" width="7.2" height="9.4" rx="3.4" fill={skin} />
      <path d="M20.4 32.4q3.6 2 7.2 0" fill="none" stroke="rgb(0 0 0 / 0.18)" />

      {/* head */}
      <circle cx={24 - rx} cy="22.4" r="2.3" fill={skin} />
      <circle cx={24 + rx} cy="22.4" r="2.3" fill={skin} />
      <ellipse cx="24" cy="21" rx={rx} ry="11.2" fill={skin} />

      {/* hair in front */}
      {!capped &&
        (hairStyle === 'crop' ||
          hairStyle === 'bob' ||
          hairStyle === 'bun') && <path d={CROP} fill={hair} />}
      {!capped && hairStyle === 'swoop' && <path d={SWOOP} fill={hair} />}
      {!capped && hairStyle === 'curls' && (
        <g fill={hair}>
          <circle cx="16.6" cy="12.6" r="4.6" />
          <circle cx="21.6" cy="9.6" r="4.8" />
          <circle cx="27.4" cy="9.6" r="4.8" />
          <circle cx="32" cy="12.8" r="4.6" />
          <circle cx="14.4" cy="17.4" r="3.4" />
          <circle cx="33.8" cy="17.6" r="3.4" />
        </g>
      )}
      {(hairStyle === 'bald' || capped) && (
        <g fill={hair}>
          <circle cx={24 - rx + 0.6} cy="17.6" r="2.4" />
          <circle cx={24 + rx - 0.6} cy="17.6" r="2.4" />
        </g>
      )}
      {capped && (
        <g>
          <path
            d="M13.2 16C13.2 8.4 19 5.8 24 5.8S34.8 8.4 34.8 16z"
            fill={shirt}
          />
          <rect x="12" y="14.6" width="28" height="3.2" rx="1.6" fill={INK} />
          <circle cx="24" cy="6.2" r="1.3" fill={INK} />
        </g>
      )}

      {/* face */}
      <circle cx="20" cy="21.6" r="1.25" fill={INK} />
      <circle cx="28" cy="21.6" r="1.25" fill={INK} />
      <path
        d="M17.8 18.6q2.2-1.2 4.2-.2M26 18.4q2-1 4.2.2"
        fill="none"
        stroke={INK}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M24 22.6v2.6"
        stroke="rgb(0 0 0 / 0.28)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d={bigSmile ? `M20 ${mouthY}q4 3.6 8 0` : `M21 ${mouthY}q3 2 6 0`}
        fill="none"
        stroke={INK}
        strokeWidth="1.3"
        strokeLinecap="round"
      />

      {/* accessory */}
      {extra === 'glasses' && (
        <g fill="rgb(255 255 255 / 0.25)" stroke={INK} strokeWidth="1.1">
          <circle cx="20" cy="21.6" r="3.5" />
          <circle cx="28" cy="21.6" r="3.5" />
          <path d="M23.5 21.4h1" fill="none" />
        </g>
      )}
      {moustache && (
        <path
          d="M19 26.6q2.6-2.6 5-.6 2.4-2 5 .6-2.6 1.6-5 .4-2.4 1.2-5-.4z"
          fill={hair}
          stroke={INK}
          strokeWidth="0.4"
        />
      )}
      {extra === 'earrings' && (
        <g fill="#d3a93a" stroke={INK} strokeWidth="0.4">
          <circle cx={24 - rx - 0.4} cy="25.6" r="1.4" />
          <circle cx={24 + rx + 0.4} cy="25.6" r="1.4" />
        </g>
      )}
    </svg>
  );
};
