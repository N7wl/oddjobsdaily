import { hashId } from '../lib/format';

type WorkerPortraitProps = { workerId: string; size: number };

const SKIN = ['#f6d7bd', '#eebf9a', '#d9a273', '#b97c50', '#8f5a36', '#6b4226'];
const HAIR = ['#1f1713', '#4a2f1d', '#8a4b22', '#c99a3e', '#8c8782', '#e9e4da'];
const SHIRT = [
  '#0e6661',
  '#a5460c',
  '#3f4f7a',
  '#7a5a00',
  '#6d3b5e',
  '#3d6b3a',
];
const BACKDROP = ['#e4efe9', '#f3e2c0', '#e6e3f1', '#f1dcd2'];
const HAIR_STYLES = ['crop', 'bob', 'bun', 'curls', 'bald', 'swoop'];
const EXTRAS = ['none', 'glasses', 'cap', 'moustache', 'earrings'];
const HEAD_RX = [9, 9.8, 10.5];

const INK = '#1c1410';

const CROP =
  'M14.2 19.5C13.4 10.5 19.5 7.6 24 7.6s10.6 2.9 9.8 11.9C32.4 15.4 29 13.6 24 13.6s-8.4 1.8-9.8 5.9z';
const SWOOP =
  'M14.2 20C12.8 9.5 21.5 6.8 27 7.8c5 .8 8 4.6 6.8 12.2-1-4-2.6-5.9-5.6-6.5-4 2.6-10 2-14 6.5z';

/**
 * The wildcards are drawn, not rolled: the same parts as everyone else,
 * picked by hand, plus one prop each. Mogger: slicked hair, a tank top and
 * a sweatband. Open To Work: glasses, a hoodie and a green ring round the
 * photo. Larper: a neat crop, a vest over a shirt and an event lanyard.
 */
type Look = {
  skin: string;
  hairStyle: string;
  hair: string;
  extra: string;
  shirt: string;
  backdrop: string;
  rx: number;
  bigSmile: boolean;
  prop: 'gym' | 'ring' | 'lanyard' | null;
};

const DRAWN: Record<string, Look> = {
  mogger: {
    skin: '#d9a273',
    hairStyle: 'swoop',
    hair: '#1f1713',
    extra: 'none',
    shirt: '#a5460c',
    backdrop: '#f3e2c0',
    rx: 10.5,
    bigSmile: false,
    prop: 'gym',
  },
  opentowork: {
    skin: '#eebf9a',
    hairStyle: 'curls',
    hair: '#4a2f1d',
    extra: 'glasses',
    shirt: '#5e6470',
    backdrop: '#e4efe9',
    rx: 9,
    bigSmile: false,
    prop: 'ring',
  },
  larper: {
    skin: '#f6d7bd',
    hairStyle: 'crop',
    hair: '#c99a3e',
    extra: 'none',
    shirt: '#3f4f7a',
    backdrop: '#e6e3f1',
    rx: 9.8,
    bigSmile: true,
    prop: 'lanyard',
  },
};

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

const rolled = (workerId: string): Look => {
  const pick = makePicker(hashId(workerId));
  return {
    skin: pick(SKIN, '#d9a273'),
    hairStyle: pick(HAIR_STYLES, 'crop'),
    hair: pick(HAIR, '#4a2f1d'),
    extra: pick(EXTRAS, 'none'),
    shirt: pick(SHIRT, '#0e6661'),
    backdrop: pick(BACKDROP, '#e4efe9'),
    rx: pick(HEAD_RX, 9.8),
    bigSmile: pick([true, false], true),
    prop: null,
  };
};

export const WorkerPortrait = ({ workerId, size }: WorkerPortraitProps) => {
  const { skin, hairStyle, hair, extra, shirt, backdrop, rx, bigSmile, prop } =
    DRAWN[workerId] ?? rolled(workerId);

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
      {prop === 'gym' ? (
        <g>
          {/* broad bare shoulders and a tank top */}
          <path d="M3 48c0-11 8.4-14.4 21-14.4S45 37 45 48z" fill={skin} />
          <path d="M14 48V37.4q3-1.4 4.6-1.6 1.4 6 5.4 6t5.4-6q1.6.2 4.6 1.6V48z" fill={shirt} />
          <path d="M12.6 41.4q1.4 2.6 1.4 6.6M35.4 41.4q-1.4 2.6-1.4 6.6" fill="none" stroke="rgb(0 0 0 / 0.18)" />
        </g>
      ) : (
        <path d="M5 48c0-10 8-13.2 19-13.2S43 38 43 48z" fill={shirt} />
      )}
      {prop === 'ring' && (
        <g>
          {/* hoodie strings */}
          <path d="M21.4 37.6v6.4M26.6 37.6v6.4" stroke="#fffdf6" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {prop === 'lanyard' && (
        <g>
          {/* a white shirt collar under the vest */}
          <path d="M17 36.2 24 44l7-7.8q-3.2-1.4-7-1.4t-7 1.4z" fill="#fffdf6" />
        </g>
      )}
      {prop === null && (
        <path
          d="M19.6 35.2L24 40l4.4-4.8"
          fill="none"
          stroke="#fffdf6"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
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
      {prop === 'gym' && (
        <g>
          {/* sweatband */}
          <rect x={24 - rx + 0.4} y="12.4" width={2 * rx - 0.8} height="3" rx="1.4" fill="#fffdf6" stroke={INK} strokeWidth="0.5" />
          <path d={`M${24 - rx + 2} 13.9h${2 * rx - 4}`} stroke="#c0392b" strokeWidth="0.9" />
        </g>
      )}
      {prop === 'lanyard' && (
        <g>
          {/* event lanyard and badge */}
          <path d="M19.4 35.4 23 45M28.6 35.4 25 45" fill="none" stroke="#c0392b" strokeWidth="1.3" />
          <rect x="20.6" y="42.4" width="6.8" height="5.6" rx="0.8" fill="#fffdf6" stroke={INK} strokeWidth="0.5" />
          <path d="M22 44.6h4M22 46.2h2.6" stroke={INK} strokeWidth="0.6" />
        </g>
      )}
      {prop === 'ring' && (
        // the job hunter's green frame, along the photo's lower left edge
        <path
          d="M2 18V40q0 6 6 6h22"
          fill="none"
          stroke="#2f8f46"
          strokeWidth="3.6"
          strokeLinecap="round"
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
