// Text in a fixed-size box never gets cut off. Each element matched by
// FIT_SELECTOR keeps its CSS font size while the text fits. When it does
// not (a long name, a wide fallback font before the bundled fonts arrive),
// the font shrinks just enough, down to MIN_FIT of its CSS size. If even
// that is too wide, the element gets data-fit="wrap": its text may wrap
// and its box grows (see index.css).

/** Smallest scale a fitted text may shrink to before it wraps instead. */
export const MIN_FIT = 0.72;

/**
 * Every one-line text in a box whose size does not follow its text: post
 * slip pay, facts and time left, stamps and rating chips, tag chips, lobby
 * badge names, skills and state lines, pick ribbons, the names and bands on
 * applicant cards, the header clock, hour,
 * game name, shift number, EARNED and pace label, report card money, need
 * labels and counts, the Send button, and the sign on the splash.
 */
export const FIT_SELECTOR = [
  '.post-pay',
  '.post-facts',
  '.post-left',
  '.post-need-label',
  '.tag-chip',
  '.stamp',
  '.rate-chip',
  '.pick-ribbon',
  '.badge-name',
  '.badge-skills',
  '.badge-line',
  '.tcard-name',
  '.tcard-band',
  '.cvcard-name',
  '.cvcard-stats small',
  '.clock-card',
  '.clock-hour',
  '.game-name',
  '.shift-no',
  '.earned-count',
  '.pace-label',
  '.report-money',
  '.need-count',
  '.skill-label',
  '.send-btn',
  '.sign-title',
  '.sign-banner',
].join(',');

export type Fit = { scale: number; wrap: boolean };

/**
 * The font scale that makes `natural` px of text fit in `available` px,
 * rounded down to a hundredth so it always fits. `fixed` px of the box
 * (padding, borders, an icon) do not shrink with the font.
 */
export const fitScale = (
  available: number,
  natural: number,
  fixed = 0
): Fit => {
  if (natural <= available + 0.5) return { scale: 1, wrap: false };
  const room = available - fixed;
  const text = natural - fixed;
  const scale =
    text > 0 && room > 0 ? Math.floor((room / text) * 100) / 100 : 0;
  return scale >= MIN_FIT
    ? { scale, wrap: false }
    : { scale: MIN_FIT, wrap: true };
};

/**
 * One-line text overflows when it is wider than its box. Text that wraps
 * (the line-clamped names) overflows when it needs another line: glyphs
 * poke out of a tight line box by a few px, so allow half a line.
 */
const overflows = (el: HTMLElement, wraps: boolean, line: number): boolean =>
  el.scrollWidth > el.clientWidth + 0.5 ||
  (wraps && el.scrollHeight > el.clientHeight + line / 2);

/**
 * Fits every matched element under `root`. Reads and writes are batched so
 * the whole pass costs a few layouts, not a few per element.
 */
export const fitAll = (root: ParentNode = document): void => {
  const els = [...root.querySelectorAll<HTMLElement>(FIT_SELECTOR)];
  // 1. back to the CSS size
  for (const el of els) {
    el.style.removeProperty('font-size');
    delete el.dataset.fit;
  }
  // 2. measure
  type Todo = {
    el: HTMLElement;
    base: number;
    wraps: boolean;
    line: number;
    fit: Fit;
  };
  const todo: Todo[] = [];
  for (const el of els) {
    if (el.clientWidth === 0) continue;
    const cs = getComputedStyle(el);
    const wraps = cs.whiteSpace !== 'nowrap';
    const base = parseFloat(cs.fontSize);
    const line = parseFloat(cs.lineHeight) || base * 1.2;
    if (!overflows(el, wraps, line)) continue;
    // clientWidth and scrollWidth both hold the padding, not the border
    const fixed = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const byWidth = fitScale(el.clientWidth, el.scrollWidth, fixed);
    // a line-clamped name that needs another line: shrink by the height ratio
    const byHeight = wraps
      ? fitScale(el.clientHeight, el.scrollHeight)
      : byWidth;
    const fit = byHeight.scale < byWidth.scale ? byHeight : byWidth;
    todo.push({ el, base, wraps, line, fit });
  }
  // 3. shrink
  for (const t of todo) t.el.style.fontSize = `${t.base * t.fit.scale}px`;
  // 4. letter spacing and rounding can leave a sliver: step down until it
  // fits or reaches MIN_FIT and wraps (at most 8 steps of 0.04 from 1)
  for (let pass = 0; pass < 8; pass++) {
    const still = todo.filter(
      (t) => !t.fit.wrap && overflows(t.el, t.wraps, t.line)
    );
    if (still.length === 0) break;
    for (const t of still) {
      const scale = Math.round((t.fit.scale - 0.04) * 100) / 100;
      t.fit =
        scale >= MIN_FIT
          ? { scale, wrap: false }
          : { scale: MIN_FIT, wrap: true };
      t.el.style.fontSize = `${t.base * t.fit.scale}px`;
    }
  }
  for (const t of todo) if (t.fit.wrap) t.el.dataset.fit = 'wrap';
};

/**
 * Keeps text fitted for the life of the page: after any change to the DOM's
 * text (one pass per frame, before it is painted), when the window resizes
 * and when web fonts finish loading. Returns a stop function.
 */
export const startFitText = (): (() => void) => {
  let queued = 0;
  const queue = () => {
    if (queued !== 0) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      fitAll();
    });
  };
  const observer = new MutationObserver(queue);
  // class changes too (a state that changes a box's size); the fitter itself
  // only writes style and data-fit, so it never wakes itself up.
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  window.addEventListener('resize', queue);
  document.fonts.addEventListener('loadingdone', queue);
  void document.fonts.ready.then(queue);
  queue();
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', queue);
    document.fonts.removeEventListener('loadingdone', queue);
    cancelAnimationFrame(queued);
  };
};
