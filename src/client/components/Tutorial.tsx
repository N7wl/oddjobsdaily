import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SKILL_LABELS } from '../../shared/config';
import { SKILL_KEY, STAMP_KEY } from '../lib/tutorial';
import { BottomSheet } from './BottomSheet';
import { SoundSetting } from './SoundToggle';

/**
 * One thing the spotlight may point at. The spotlight takes a list of these
 * and shows the first whose target is on screen, so the tutorial follows
 * whatever the player opened.
 */
export type Spot = {
  id: string;
  /** Something that must be on screen for this spot to count (a selector). */
  needs?: string;
  /** The thing to light up and point the bubble at (a selector). */
  target: string;
  /** A second thing to light up; the bubble stays with the first. */
  also?: string;
  text: string;
  /** Shown under the text (the skills key). */
  extra?: ReactNode;
  /** A "Next" button on the bubble, for the one step with nothing to tap. */
  onNext?: () => void;
  /** The side of the target the bubble takes when both have room (default: under it). */
  prefer?: 'above' | 'below';
  /** Something the bubble should not sit on if the other side is free (a selector). */
  avoid?: string;
  /** A lighter dim, for the steps where the player reads what is around the target (the post, a CV). */
  soft?: boolean;
};

type SpotlightProps = {
  spots: Spot[];
  /** Dim the rest of the screen (the tutorial); the later tips do not. */
  dim: boolean;
  /** Shows the "Skip" link. */
  onSkip?: () => void;
};

type Box = { x: number; y: number; w: number; h: number };
type Found = { index: number; boxes: Box[]; avoid: Box | null; width: number; height: number };

/** Room kept between the lit area and its target, the bubble and the target, and the bubble and the screen's edge. */
const HALO = 4;
const GAP = 11;
const EDGE = 8;
/** The bubble may come this close to the top and bottom of the screen. */
const EDGE_Y = 4;
const BUBBLE_MAX = 320;
const RADIUS = 10;

/** The part of `el` inside the screen, relative to it (null: not on screen). */
const boxOf = (el: Element, base: DOMRect): Box | null => {
  const r = el.getBoundingClientRect();
  const left = Math.max(r.left - HALO, base.left);
  const top = Math.max(r.top - HALO, base.top);
  const right = Math.min(r.right + HALO, base.right);
  const bottom = Math.min(r.bottom + HALO, base.bottom);
  if (r.width < 2 || r.height < 2 || right - left < 8 || bottom - top < 8) return null;
  return {
    x: Math.round(left - base.left),
    y: Math.round(top - base.top),
    w: Math.round(right - left),
    h: Math.round(bottom - top),
  };
};

const find = (root: Element, spots: readonly Spot[]): Found | null => {
  const base = root.getBoundingClientRect();
  for (const [index, spot] of spots.entries()) {
    if (spot.needs !== undefined && root.querySelector(spot.needs) === null) continue;
    const el = root.querySelector(spot.target);
    const box = el === null ? null : boxOf(el, base);
    if (box === null) continue;
    const second = spot.also === undefined ? null : root.querySelector(spot.also);
    const more = second === null ? null : boxOf(second, base);
    const kept = spot.avoid === undefined ? null : root.querySelector(spot.avoid);
    return {
      index,
      avoid: kept === null ? null : boxOf(kept, base),
      boxes: more === null ? [box] : [box, more],
      width: Math.round(base.width),
      height: Math.round(base.height),
    };
  }
  return null;
};

const same = (a: Found | null, b: Found | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A rounded rectangle as an SVG path: a hole in the dimmed layer. */
const hole = ({ x, y, w, h }: Box): string => {
  const r = Math.min(RADIUS, w / 2, h / 2);
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * The spotlight: the screen dims, the one thing to tap stays bright inside a
 * soft pulsing ring, and a short speech bubble sits next to it with a small
 * arrow. The whole layer lets every tap through (only the bubble's own
 * "Skip" and "Next" take one), so the game under it plays as usual and the
 * tutorial can never trap anyone. The bubble goes under its target when
 * there is room, otherwise over it, and stays on screen.
 */
export const Spotlight = ({ spots, dim, onSkip }: SpotlightProps) => {
  const layer = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [tall, setTall] = useState(0);
  const latest = useRef(spots);
  useLayoutEffect(() => {
    latest.current = spots;
  });

  // The target moves (a sheet slides up, a row scrolls, the window is
  // resized) and comes and goes as the player taps around: keep looking.
  useLayoutEffect(() => {
    const look = () => {
      const root = layer.current?.parentElement;
      if (!root) return;
      const next = find(root, latest.current);
      setFound((was) => (same(was, next) ? was : next));
    };
    look();
    const id = window.setInterval(look, 100);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', look);
    };
  }, []);

  const spot = found === null ? undefined : spots[found.index];
  const spotId = spot?.id ?? null;

  // The bubble's own height decides where it fits.
  useLayoutEffect(() => {
    const el = bubble.current;
    if (el === null) return;
    const measure = () => setTall(el.offsetHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [spotId]);

  // A target that scrolled out of view inside its sheet comes back.
  useEffect(() => {
    if (spot === undefined) return;
    const el = layer.current?.parentElement?.querySelector(spot.target);
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // Only when the step changes: the player may scroll freely after that.
  }, [spotId]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = found?.boxes[0];
  let place: { left: number; top: number; width: number; arrow: number; side: 'below' | 'above' } | null = null;
  if (found !== null && first !== undefined) {
    const width = Math.min(BUBBLE_MAX, found.width - 2 * EDGE);
    const centre = first.x + first.w / 2;
    const left = clamp(centre - width / 2, EDGE, found.width - EDGE - width);
    const under = first.y + first.h + GAP;
    const over = first.y - GAP - tall;
    const fitsUnder = under + tall <= found.height - EDGE_Y;
    const fitsOver = over >= EDGE_Y;
    const roomUnder = found.height - under;
    // With room on both sides: off the thing to keep clear of, else the preferred side.
    const keep = found.avoid;
    const hits = (top: number): boolean => keep !== null && top < keep.y + keep.h && top + tall > keep.y;
    const wish = spot?.prefer ?? 'below';
    const other = wish === 'below' ? 'above' : 'below';
    const side =
      fitsUnder && fitsOver
        ? hits(wish === 'below' ? under : over) && !hits(wish === 'below' ? over : under)
          ? other
          : wish
        : fitsUnder || (!fitsOver && roomUnder >= first.y)
          ? 'below'
          : 'above';
    place = {
      left,
      width,
      side,
      top: clamp(side === 'below' ? under : over, EDGE_Y, found.height - EDGE_Y - tall),
      arrow: clamp(centre - left, 20, width - 20),
    };
  }

  return (
    <div ref={layer} className="tut" data-dim={dim} data-soft={spot?.soft === true}>
      {found !== null && dim && (
        <svg className="tut-dim" width={found.width} height={found.height} aria-hidden="true">
          <path fillRule="evenodd" d={`M0 0h${found.width}v${found.height}h${-found.width}z${found.boxes.map(hole).join('')}`} />
        </svg>
      )}
      {found?.boxes.map((b, i) => (
        <span
          key={i}
          className="tut-ring"
          aria-hidden="true"
          style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
        />
      ))}
      {spot !== undefined && place !== null && (
        <div
          ref={bubble}
          className="tut-bubble"
          role="status"
          data-side={place.side}
          data-ready={tall > 0}
          style={{ left: place.left, top: place.top, width: place.width }}
        >
          {/* "Skip" sits beside the text, so the bubble stays two or three lines tall. */}
          <div className="tut-head">
            <p className="tut-text m-0">{spot.text}</p>
            {onSkip !== undefined && (
              <button type="button" className="tut-skip" onClick={onSkip}>
                Skip
              </button>
            )}
          </div>
          {spot.extra}
          {spot.onNext !== undefined && (
            <div className="tut-foot">
              <button type="button" className="tut-next" onClick={spot.onNext}>
                Next
              </button>
            </div>
          )}
          <span className="tut-arrow" aria-hidden="true" style={{ left: place.arrow }} />
        </div>
      )}
    </div>
  );
};

/** The three skills, each with the letter the cards use and one real phrase a post uses for it. */
export const SkillKey = ({ tone }: { tone: 'dark' | 'light' }) => (
  <ul className="skill-key" data-tone={tone} aria-label="The three skills">
    {SKILL_KEY.map(({ skill, means, example }) => (
      <li key={skill}>
        <span className="skill-key-letter" aria-hidden="true">
          {SKILL_LABELS[skill].charAt(0)}
        </span>
        <span className="min-w-0">
          <strong>{SKILL_LABELS[skill]}</strong>
          <span className="skill-key-means"> ({means})</span>
          <span className="skill-key-example">&ldquo;{example}&rdquo;</span>
        </span>
      </li>
    ))}
  </ul>
);

type HowToSheetProps = {
  onReplay: () => void;
  onClose: () => void;
};

/** The "?" button's sheet: the skills key, the four stamps and a way to see the tutorial again. */
export const HowToSheet = ({ onReplay, onClose }: HowToSheetProps) => (
  <BottomSheet
    title="How to play"
    header={<h2 className="m-0 font-display text-[16px] leading-[20px] font-bold">How to play</h2>}
    maxShare={0.92}
    onClose={onClose}
  >
    <div className="howto">
      <p className="m-0">
        Read the post, decode what they want, send the applicant who fits best. A hire pays the fee.
      </p>
      <h3 className="post-part">The three skills</h3>
      <SkillKey tone="light" />
      <h3 className="post-part">The four stamps</h3>
      <ul className="stamp-key">
        {STAMP_KEY.map(({ label, tone, means }) => (
          <li key={label}>
            <span className={`rate-chip rate-${tone}`}>{label}</span>
            <span className="min-w-0">{means}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-quiet howto-replay" onClick={onReplay}>
        Replay the tutorial
      </button>
      <SoundSetting />
    </div>
  </BottomSheet>
);
