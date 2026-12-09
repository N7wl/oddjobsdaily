import { showToast } from '@devvit/web/client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { GAME_NAME } from '../../shared/config';
import { allApplicants, canAssign, resultsUpTo } from '../../shared/engine';
import type { Assignment, Puzzle, ShiftWorker } from '../../shared/types';
import { useHourClock } from '../hooks/useHourClock';
import { useCountUp, useReducedMotion } from '../hooks/useMotion';
import {
  type ReportCard,
  cardMoney,
  cardMoneyText,
  cardsBefore,
  cardsFor,
  minusPace,
  paceOf,
  reportsOf,
  toneFor,
  withheld,
} from '../lib/feedback';
import { cityItems } from '../lib/cityLayout';
import { HOUR_SECONDS, applicantCount, hasPopped, secondsLeft } from '../lib/liveHour';
import { GHOSTED_LABEL, RATING_LABEL, fillLine, hourLabel } from '../lib/format';
import {
  type BoardItem,
  type SavedProgress,
  LAST_HOUR,
  arrivalsAt,
  backAt,
  draftAssignment,
  initialPlayState,
  isFree,
  lobbySeats,
  makePlayReducer,
  statesAt,
  unfilledExpiring,
} from '../lib/shiftState';
import { AFTER_STAMP_MS, play, playLater, preloadSounds } from '../lib/sound';
import { markSeen, saveProgress, wasSeen } from '../lib/storage';
import { CLOCK_STEP_MS, TIP_TEXT, TOUR_TEXT, pickMoreText } from '../lib/tutorial';
import { EmptySeat } from './ApplicantBadge';
import { SmallCard } from './ApplicantCard';
import { ApplicantSheet } from './ApplicantSheet';
import { CityMap } from './CityMap';
import { EarnChip, EarnedCounter, PaceMeter } from './Earnings';
import { PostSheet } from './PostSheet';
import { PunchClock } from './PunchClock';
import { ReportCards } from './ReportCards';
import { SoundButton } from './SoundToggle';
import { HowToSheet, SkillKey, type Spot, Spotlight } from './Tutorial';

type PlayScreenProps = {
  puzzle: Puzzle;
  saved: SavedProgress | null;
  submitting: boolean;
  /** An old day's post (labelled "Archive"). */
  archive: boolean;
  onFinish: (assignments: Assignment[]) => void;
  /**
   * Whether report cards move on by themselves. By default they do, unless
   * the player asked for reduced motion. The dev preview turns it on for
   * its still screenshots, which fake reduced motion.
   */
  timedCards?: boolean;
  /**
   * The &still preview: the hour's clock never moves and all of the hour's
   * posts show at once.
   */
  frozenClock?: boolean;
};

/** The one sheet that may be open. */
type Sheet = { kind: 'post'; jobId: string } | { kind: 'applicant'; workerId: string } | { kind: 'help' };

/**
 * The guided first hire, while it runs. `read`: the player has been through
 * "What they want". `sent`: the first send is made, the clock is live and the
 * last step is up. Which step shows follows from these and from what is open.
 */
type Tour = { read: boolean; sent: boolean };

/** This hour's report cards and the one on show. */
type Cards = { hour: number; list: ReportCard[]; index: number };

/** Where the two later tips point: the first of these on screen. */
const TIP_SPOTS: Record<'reply' | 'ghost', Spot[]> = {
  reply: [
    // The numbers strip (fit, had and needed): the bubble sits over it, clear of the buttons.
    { id: 'reply', target: '.report-numbers', text: TIP_TEXT.reply, prefer: 'above' },
    { id: 'reply-card', target: '.report-card', text: TIP_TEXT.reply },
  ],
  ghost: [
    { id: 'ghost', target: '.mail-stamp[data-face="ghosted"]', text: TIP_TEXT.ghost },
    { id: 'ghost-card', target: '.report-card', text: TIP_TEXT.ghost },
  ],
};

/** How long the EARNED total takes to count up to a new report. */
const COUNT_MS = 600;

export const PlayScreen = ({ puzzle, saved, submitting, archive, onFinish, timedCards, frozenClock = false }: PlayScreenProps) => {
  const reducer = useMemo(() => makePlayReducer(puzzle), [puzzle]);
  const [state, dispatch] = useReducer(reducer, saved, initialPlayState);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [tour, setTour] = useState<Tour | null>(() => (wasSeen('tour') ? null : { read: false, sent: false }));
  // The two later tips: null until shown, then the card they showed on ('seen': an earlier visit).
  const [tipsShown, setTipsShown] = useState<{ reply: string | null; ghost: string | null }>(() => ({
    reply: wasSeen('reply') ? 'seen' : null,
    ghost: wasSeen('ghost') ? 'seen' : null,
  }));
  const { hour, assignments, selectedJobId, draftWorkerIds, armed } = state;
  const reduced = useReducedMotion();
  const [cards, setCards] = useState<Cards | null>(null);
  // The card whose stamp has come down (its key), so the header's money
  // and the chip wait for the stamp like the card itself does.
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  // Live hours: the clock runs through each hour and stops for a result
  // email, the tutorial until its first send, the "How to play" sheet, the
  // closing of the office and a hidden tab.
  const held = tour !== null && !tour.sent;
  const paused = held || sheet?.kind === 'help' || submitting || (cards !== null && sheet === null);
  const share = useHourClock({ hour, paused, frozen: frozenClock });
  // The posts of this hour that have popped up. A reload starts the hour's
  // clock again but keeps the posts that had popped (`restored`); those never
  // pop in again. The clock only moves forward within an hour, so the rest
  // follows from it.
  const [restored] = useState(() => ({ hour: saved?.hour ?? 0, ids: new Set(saved?.popped ?? []) }));
  const restoredIds = useMemo(
    () => (restored.hour === hour ? restored.ids : new Set<string>()),
    [restored, hour]
  );
  // "Next hour" pressed before every post of the hour had popped: the rest
  // show at once (`shownAll` is that hour) and the button asks to confirm
  // (`confirmNew`, valid while the hour and the sends stay the same).
  const [shownAll, setShownAll] = useState<number | null>(null);
  const [confirmNew, setConfirmNew] = useState<{ hour: number; sends: number; count: number } | null>(null);
  // A note over the map, such as a post closing under an open sheet.
  const [note, setNote] = useState<string | null>(null);

  // Everything on screen comes from the engine: who is where, what is on
  // the board, and the results it has released so far.
  const applicants = useMemo(() => allApplicants(puzzle), [puzzle]);
  const states = useMemo(() => statesAt(puzzle, assignments, hour), [puzzle, assignments, hour]);
  const seats = useMemo(() => lobbySeats(puzzle, assignments, hour), [puzzle, assignments, hour]);
  const arrivals = useMemo(() => arrivalsAt(puzzle, assignments, hour), [puzzle, assignments, hour]);
  const allItems = useMemo(() => cityItems(puzzle, hour, assignments), [puzzle, hour, assignments]);
  // The tutorial holds the clock at the top of the hour, before any post has
  // popped: the hour's first post shows at once ("A job just opened"), and
  // stays up when the clock starts.
  const firstNewId = puzzle.jobs.find((j) => j.arrives === hour)?.id ?? null;
  const [early, setEarly] = useState<string | null>(null);
  if (held && firstNewId !== null && early !== firstNewId) setEarly(firstNewId);
  // An open post of this hour shows once its moment has come.
  const items = allItems.filter(
    (i) =>
      frozenClock ||
      shownAll === hour ||
      i.state !== 'open' ||
      i.job.id === early ||
      hasPopped(puzzle.jobs, i.job, hour, share, restoredIds)
  );
  // Open posts of this hour the player has not been shown yet.
  const unseen = allItems.filter((i) => i.state === 'open' && !items.includes(i)).length;
  const poppedKey = puzzle.jobs
    .filter(
      (j) =>
        j.arrives === hour &&
        (shownAll === hour || j.id === early || restoredIds.has(j.id) || hasPopped(puzzle.jobs, j, hour, share))
    )
    .map((j) => j.id)
    .join(',');
  const popping = useMemo(
    () =>
      new Set(
        frozenClock ? [] : allItems.filter((i) => i.job.arrives === hour && !restoredIds.has(i.job.id)).map((i) => i.job.id)
      ),
    [allItems, hour, restoredIds, frozenClock]
  );
  const counts = new Map(
    items.filter((i) => i.state === 'open').map((i) => [i.job.id, applicantCount(puzzle.jobs, i.job, hour, share)])
  );

  useEffect(() => {
    saveProgress(puzzle.day, { hour, assignments, popped: poppedKey === '' ? [] : poppedKey.split(',') });
  }, [puzzle.day, hour, assignments, poppedKey]);
  const reports = useMemo(
    () => reportsOf(puzzle.jobs, resultsUpTo(puzzle, assignments, hour)),
    [puzzle, assignments, hour]
  );
  const lobby = seats.flatMap((id): ShiftWorker[] => applicants.filter((w) => w.id === id));
  const freeCount = lobby.filter((w) => isFree(states, w.id)).length;
  const atRisk = unfilledExpiring(puzzle, hour, assignments).length;
  const lastHour = hour >= LAST_HOUR;

  // Each report's money joins the total when its card comes up, so the
  // counter and the pace meter move with the cards.
  const card = cards?.list[cards.index] ?? null;
  const cardKey = cards && card ? `${cards.hour}-${card.key}` : null;
  // A post nobody was sent to has no roll; reduced motion shows the stamp already down.
  const settled = card !== null && (reduced || card.kind === 'missed' || card.ghosted || settledKey === cardKey);
  const pace = minusPace(
    paceOf(reports),
    cards ? withheld(cards.list, settled ? cards.index : cards.index - 1) : { earned: 0, possible: 0 }
  );
  const shownEarned = useCountUp(pace.earned, COUNT_MS, !reduced);
  const flash = card && settled ? toneFor(card.rating) : null;
  const settle = useCallback(() => setSettledKey(cardKey), [cardKey]);

  // Sound: the takes load now and play from the first tap on.
  useEffect(() => preloadSounds(), []);
  // A result stamp lands on a reply email: the stamp, then the coin or the
  // crumple. A ghosting plays nothing (the silence is the joke), nor a post
  // nobody was sent to. Once per card.
  const stampedKey = useRef<string | null>(null);
  const stampRating = card !== null && settled && sheet === null && !card.ghosted && card.kind !== 'missed' ? card.rating : null;
  useEffect(() => {
    if (stampRating === null || stampRating === 'missed' || cardKey === null || stampedKey.current === cardKey) return;
    stampedKey.current = cardKey;
    play('stamp');
    playLater(stampRating === 'rejected' ? 'crumple' : 'coin', AFTER_STAMP_MS);
  }, [stampRating, cardKey]);

  // A tap, "Next report" or the card's own countdown moves on.
  const nextCard = useCallback(() => {
    setCards((c) => (c && c.index + 1 < c.list.length ? { ...c, index: c.index + 1 } : null));
  }, []);

  // The tutorial's "What they want" step is behind the player: "Next", or they went on by themselves.
  const tourRead = useCallback(() => setTour((t) => (t !== null && !t.read ? { ...t, read: true } : t)), []);
  // The first send ends the lesson: the clock goes live and the last step shows.
  const tourSent = () => {
    if (tour === null || tour.sent) return;
    markSeen('tour');
    setTour({ read: true, sent: true });
  };
  const skipTour = () => {
    markSeen('tour');
    markSeen('reply');
    markSeen('ghost');
    setTipsShown({ reply: 'seen', ghost: 'seen' });
    setTour(null);
  };
  const replayTour = () => {
    setCards(null);
    setSheet(null);
    dispatch({ type: 'closeJob' });
    setTour({ read: false, sent: false });
  };

  const closeSheet = useCallback(() => {
    setSheet(null);
    dispatch({ type: 'closeJob' });
  }, []);

  const tapPost = (item: BoardItem) => {
    if (submitting) return;
    setCards(null);
    if (item.state === 'open') {
      if (selectedJobId !== item.job.id) dispatch({ type: 'selectJob', jobId: item.job.id });
    } else {
      dispatch({ type: 'closeJob' });
    }
    if (sheet?.kind !== 'post' || sheet.jobId !== item.job.id) play('paper');
    setSheet({ kind: 'post', jobId: item.job.id });
  };

  const sheetItem = sheet?.kind === 'post' ? (items.find((i) => i.job.id === sheet.jobId) ?? null) : null;
  const sheetWorker =
    sheet?.kind === 'applicant' ? (applicants.find((w) => w.id === sheet.workerId) ?? null) : null;
  const sheetWorkerState = sheetWorker ? (states.get(sheetWorker.id) ?? null) : null;

  const toggleWorker = (workerId: string) => {
    if (submitting || sheetItem === null) return;
    if (!draftWorkerIds.includes(workerId)) {
      if (!isFree(states, workerId)) {
        showToast('Still at an interview.');
        return;
      }
      const { slots } = sheetItem.job;
      if (slots > 1 && draftWorkerIds.length >= slots) {
        showToast(`This post takes ${slots} people. Take someone off first.`);
        return;
      }
      tourRead();
    }
    dispatch({ type: 'toggleWorker', workerId });
  };

  // Legal or not is the engine's call; fit is never checked here.
  const draft = draftAssignment(state);
  const canSend = draft !== null && canAssign(puzzle, assignments, draft);

  const send = () => {
    if (submitting || draft === null) return;
    if (!canSend) {
      showToast('Those people cannot be sent to this post right now.');
      return;
    }
    tourSent();
    dispatch({ type: 'send' });
    play('punch');
    setSheet(null);
  };

  // Phones: "Send Eddie" on a one-opening post's CV layer picks and sends in one go.
  const sendOne = (workerId: string) => {
    if (submitting || sheetItem === null) return;
    const next = { jobId: sheetItem.job.id, workerIds: [workerId], hour };
    if (!isFree(states, workerId) || !canAssign(puzzle, assignments, next)) {
      showToast('They cannot be sent to this post right now.');
      return;
    }
    if (!(draftWorkerIds.length === 1 && draftWorkerIds[0] === workerId)) dispatch({ type: 'toggleWorker', workerId });
    tourSent();
    dispatch({ type: 'send' });
    play('punch');
    setSheet(null);
  };

  const callBack = (jobId: string) => {
    if (submitting) return;
    dispatch({ type: 'undoJob', jobId });
    closeSheet();
  };

  /**
   * Moves the clock on to the next hour (or closes the office after the last).
   * `auto`: the hour's clock ran out. No second tap is asked for, and an open
   * sheet stays if its post is still there; an open post's sheet whose post
   * just closed goes, with a note.
   */
  const newPending = confirmNew !== null && confirmNew.hour === hour && confirmNew.sends === assignments.length;

  const advance = (auto: boolean) => {
    if (submitting) return;
    // Never move on past a post the player has not seen: show it, then ask.
    if (!auto && unseen > 0) {
      setShownAll(hour);
      setConfirmNew({ hour, sends: assignments.length, count: unseen });
      return;
    }
    // One confirmation is enough: the new openings one counts for closing posts too.
    if (!auto && atRisk > 0 && !armed && !newPending) {
      dispatch({ type: 'arm' });
      return;
    }
    if (lastHour) {
      play('bell');
      setCards(null);
      onFinish(assignments);
      return;
    }
    // Report cards for whatever is heard back as the clock moves on.
    const next = hour + 1;
    const fresh = cardsFor(
      reportsOf(puzzle.jobs, resultsUpTo(puzzle, assignments, next)),
      next,
      arrivalsAt(puzzle, assignments, next).map((w) => w.id)
    );
    const openJob = auto && sheetItem?.state === 'open' ? sheetItem.job : null;
    const expired = openJob !== null && next >= openJob.arrives + openJob.patience;
    const keep = auto && sheet !== null && !expired;
    dispatch({ type: 'nextHour', keep });
    play('bell');
    if (!keep) setSheet(null);
    if (expired) setNote(`${openJob.title} closed. The crowd got it.`);
    setCards(fresh.length > 0 ? { hour: next, list: fresh, index: 0 } : null);
  };

  const pressNext = () => advance(false);

  // The hour's clock ran out: on to the next one, as "Next hour" does.
  const advanceRef = useRef(advance);
  useLayoutEffect(() => {
    advanceRef.current = advance;
  });
  const timeUp = !frozenClock && share >= 1;
  useEffect(() => {
    if (timeUp) advanceRef.current(true);
  }, [timeUp, hour]);

  useEffect(() => {
    if (note === null) return;
    const id = window.setTimeout(() => setNote(null), 2800);
    return () => window.clearTimeout(id);
  }, [note]);

  const nextLabel = submitting
    ? 'Closing the office...'
    : newPending && confirmNew
      ? `${confirmNew.count} new ${confirmNew.count === 1 ? 'opening' : 'openings'} came in. Move on?`
      : armed && atRisk > 0
      ? `${atRisk} ${atRisk === 1 ? 'post' : 'posts'} will close. Tap again`
      : lastHour
        ? 'End shift'
        : `Next hour · ${hourLabel(hour + 1)}`;

  const awayOn = (workerId: string) =>
    puzzle.jobs.find((j) => {
      const a = assignments.find((x) => x.jobId === j.id);
      return a !== undefined && a.workerIds.includes(workerId) && a.hour <= hour && backAt(j, a) > hour;
    }) ?? null;

  // The line a rejected applicant came back with: their latest rejection.
  const feedbackOf = (worker: ShiftWorker): string => {
    const workerId = worker.id;
    const lines = reports.flatMap((r) =>
      r.result.outcomes
        .filter((o) => o.workerId === workerId && o.rating === 'rejected')
        .map((o) => ({ at: r.at, line: o.line }))
    );
    return (
      lines.sort((a, b) => b.at - a.at)[0]?.line ??
      fillLine(worker.quirk.feedback, { worker: worker.name, team: worker.name })
    );
  };

  // The two one-time tips, on the first reply email and the first ghosting.
  // Nothing pauses for them; each stays for the card it came up on.
  const tipFor = card === null || !settled || sheet !== null || card.kind === 'missed' ? null : card.ghosted ? 'ghost' : 'reply';
  const tip = tipFor !== null && cardKey !== null && (tipsShown[tipFor] === null || tipsShown[tipFor] === cardKey) ? tipFor : null;
  if (tip !== null && tour === null && tipsShown[tip] === null) setTipsShown({ ...tipsShown, [tip]: cardKey });
  useEffect(() => {
    if (tip !== null && tour === null) markSeen(tip);
  }, [tip, tour]);

  // The last step of the tutorial goes by itself after a few seconds, or on any tap.
  const tourDone = tour !== null && tour.sent;
  useEffect(() => {
    if (!tourDone) return;
    const end = () => setTour(null);
    const id = frozenClock ? null : window.setTimeout(end, CLOCK_STEP_MS);
    window.addEventListener('pointerdown', end);
    return () => {
      if (id !== null) window.clearTimeout(id);
      window.removeEventListener('pointerdown', end);
    };
  }, [tourDone, frozenClock]);

  /**
   * What the tutorial points at right now, in order of preference: the first
   * one on screen wins. It follows the player: a post's sheet, the hand, an
   * opened CV, the Send button; back on the map it points at an open post.
   */
  const tourSpots = (): Spot[] => {
    if (tour === null) return [];
    if (tour.sent) return [{ id: 'clock', target: '.lift', also: 'footer .btn-primary', text: TOUR_TEXT.clock }];
    if (sheetItem !== null && sheetItem.state === 'open') {
      if (!tour.read) {
        const read = { text: TOUR_TEXT.read, extra: <SkillKey tone="dark" />, onNext: tourRead };
        return [
          { id: 'read', target: '.post-wants-box', ...read },
          { id: 'read-post', target: '.post-strip, .post-listing', ...read },
        ];
      }
      const { job } = sheetItem;
      const picked = draftWorkerIds.length;
      const missing = job.team ? job.slots - picked : picked === 0 ? 1 : 0;
      // From here on the player reads the post and the CVs: the dim is light.
      const spots: Spot[] = [
        {
          id: 'cv-go',
          target: '.cv-layer .cv-primary.btn-primary:not(:disabled)',
          text: !job.team && job.slots === 1 ? TOUR_TEXT.send : TOUR_TEXT.pick,
        },
        { id: 'cv-send', needs: '.cv-layer', target: '.send-btn:not(:disabled)', text: TOUR_TEXT.send },
        { id: 'cv-away', needs: '.cv-layer .cv-primary:disabled', target: '.cv-layer-back', text: TOUR_TEXT.away },
        { id: 'cv-more', needs: '.cv-layer', target: '.cv-layer-back', text: pickMoreText(missing) },
        { id: 'send', target: '.send-btn:not(:disabled)', text: TOUR_TEXT.send },
        {
          id: 'hand',
          target: '.hand-row, .desk-hand',
          text: picked > 0 && missing > 0 ? pickMoreText(missing) : TOUR_TEXT.hand,
        },
      ];
      return spots.map((s) => ({ ...s, soft: true }));
    }
    if (sheet !== null) return [{ id: 'back', target: '.sheet-close', text: TOUR_TEXT.back }];
    return [
      { id: 'find', target: '.map-slip[data-state="open"]', text: TOUR_TEXT.find, avoid: '.city-count' },
      { id: 'none', target: 'footer .btn-primary', text: TOUR_TEXT.none },
    ];
  };

  const cardNames = card
    ? card.workerIds.flatMap((id) => applicants.filter((w) => w.id === id).map((w) => w.name)).join(', ')
    : '';

  return (
    <div className="screen office overflow-hidden" data-hour={hour}>
      <main className="shell relative mx-auto flex h-full w-full max-w-[640px] flex-col">
        <header className="topbar on-dark relative z-10 flex h-[48px] shrink-0 items-center gap-[8px] pr-0 pl-2">
          <PunchClock hour={hour} share={share} />
          <div className="min-w-0 flex-1">
            <h1 className="game-name m-0">{GAME_NAME}</h1>
            <p className="shift-no label m-0">
              {archive ? 'Archive' : 'Shift'} #{puzzle.shiftNumber}
            </p>
          </div>
          <EarnedCounter
            shown={shownEarned}
            target={pace.earned}
            flash={reduced ? null : flash}
            flashKey={cardKey !== null && settled ? cardKey : 'idle'}
            counterRef={counterRef}
          />
          <div className="flex shrink-0 items-center">
            <SoundButton />
            <button
              type="button"
              className="flex h-[44px] w-[36px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0"
              aria-label="How to play"
              onClick={() => {
                if (submitting) return;
                setCards(null);
                dispatch({ type: 'closeJob' });
                setSheet({ kind: 'help' });
              }}
            >
              <span
                aria-hidden="true"
                className="help-btn flex h-[28px] w-[28px] items-center justify-center text-[15px] leading-none"
              >
                ?
              </span>
            </button>
          </div>
        </header>
        <div
          className="hour-progress"
          role="progressbar"
          aria-label="Time left this hour"
          aria-valuemin={0}
          aria-valuemax={HOUR_SECONDS}
          aria-valuenow={Math.round(share * HOUR_SECONDS)}
          data-paused={paused}
        >
          <span style={{ transform: `scaleX(${share})` }} />
        </div>
        <PaceMeter pace={pace} />

        <div className="relative flex min-h-0 flex-1 flex-col">
          <CityMap
            items={items}
            hour={hour}
            applicants={applicants}
            selectedJobId={sheet?.kind === 'post' ? sheet.jobId : null}
            counts={counts}
            popping={popping}
            covered={cards !== null && sheet === null}
            onTapPost={tapPost}
          />
          {note !== null && (
            <p className="map-note anim-drop" role="status">
              {note}
            </p>
          )}
        </div>

        <section aria-label="Lobby" className="lobby shrink-0">
          <div className="lobby-head">
            <h2 className="lobby-title m-0">Lobby</h2>
            <p className="lobby-count m-0">
              {freeCount} free{lobby.length > freeCount ? ` · ${lobby.length - freeCount} at interview` : ''}
            </p>
          </div>
          <div className="lobby-seats">
            {seats.map((id, i) => {
              const w = id === null ? undefined : applicants.find((x) => x.id === id);
              const s = w ? states.get(w.id) : undefined;
              if (!w || !s) return <EmptySeat key={`seat-${i}`} />;
              return (
                <SmallCard
                  key={w.id}
                  worker={w}
                  state={s}
                  use="open"
                  arriving={!reduced && arrivals.some((a) => a.id === w.id)}
                  onTap={() => {
                    if (submitting) return;
                    setCards(null);
                    dispatch({ type: 'closeJob' });
                    play('paper');
                    setSheet({ kind: 'applicant', workerId: w.id });
                  }}
                />
              );
            })}
          </div>
        </section>

        <footer className="relative shrink-0 bg-tower px-2 pt-[5px] pb-[8px]">
          <button
            type="button"
            className="btn-primary on-dark w-full"
            data-armed={newPending || (armed && atRisk > 0)}
            disabled={submitting}
            onClick={pressNext}
          >
            {nextLabel}
          </button>
        </footer>

        {/* Over the board, the lobby and Next hour: the email needs the room,
            and all three already show how it ends. */}
        {cards && sheet === null && (
          <ReportCards
            cards={cards.list}
            index={cards.index}
            shownBefore={cardsBefore(reports, cards.hour)}
            puzzle={puzzle}
            applicants={applicants}
            timed={timedCards ?? !reduced}
            settled={settled}
            onSettled={settle}
            onNext={nextCard}
            onSkip={() => setCards(null)}
          />
        )}

        {sheetItem && (
          <PostSheet
            key={sheetItem.job.id}
            item={sheetItem}
            hour={hour}
            live={
              sheetItem.state === 'open'
                ? {
                    secondsLeft: secondsLeft(sheetItem.job, hour, share),
                    applicants: counts.get(sheetItem.job.id) ?? applicantCount(puzzle.jobs, sheetItem.job, hour, share),
                  }
                : null
            }
            lobby={lobby}
            states={states}
            applicants={applicants}
            draftWorkerIds={draftWorkerIds}
            canSend={canSend}
            onOpenCv={() => {
              play('paper');
              tourRead();
            }}
            onToggleWorker={toggleWorker}
            onSend={send}
            onSendOne={sendOne}
            onCallBack={() => callBack(sheetItem.job.id)}
            onClose={closeSheet}
          />
        )}
        {sheetWorker && sheetWorkerState && (
          <ApplicantSheet
            worker={sheetWorker}
            state={sheetWorkerState}
            awayOn={awayOn(sheetWorker.id)}
            feedback={sheetWorkerState.traitKnown ? feedbackOf(sheetWorker) : null}
            onClose={closeSheet}
          />
        )}

        {sheet?.kind === 'help' && <HowToSheet onReplay={replayTour} onClose={closeSheet} />}

        {tour !== null && !submitting && !(cards !== null && sheet === null) && (
          <Spotlight spots={tourSpots()} dim onSkip={skipTour} />
        )}
        {tip !== null && tour === null && <Spotlight spots={TIP_SPOTS[tip]} dim={false} />}

        {cards && card && settled && !reduced && sheet === null && (
          <EarnChip
            key={`${cards.hour}-${card.key}`}
            amount={card.earned}
            tone={toneFor(card.rating)}
            counterRef={counterRef}
          />
        )}
        <p className="sr-only" aria-live="polite">
          {card && settled
            ? `Report: ${card.job.title}. ${cardNames === '' ? '' : `${cardNames}: `}${(card.ghosted ? GHOSTED_LABEL : RATING_LABEL[card.rating]).toLowerCase()}, ${cardMoneyText(cardMoney(card.shown, card.fee, card.rating))}. ${card.line}`
            : ''}
        </p>

        {submitting && (
          <div
            role="status"
            className="absolute inset-0 z-30 flex items-center justify-center bg-[rgb(16_24_40_/_0.55)]"
          >
            <p className="panel anim-thunk m-0 px-6 py-4 font-display text-[20px] font-bold">
              Closing the office...
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
