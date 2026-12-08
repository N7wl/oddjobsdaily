import { useLayoutEffect, useRef, useState } from 'react';
import { ROLE_LABELS, TAG_LABELS } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { BIG_TECH_TAG, companyOf, isBigTech } from '../lib/bigTech';
import { cardMoney, cardMoneyText, hired } from '../lib/feedback';
import {
  RATING_NOTE,
  backLabel,
  chemistryText,
  hourLabel,
  leftLabel,
  lengthLabel,
  money,
  payLabel,
  slotsLabel,
  traitEffect,
} from '../lib/format';
import {
  type BoardItem,
  CLOSING_HOUR,
  backAt,
  hoursLeft,
  sendHint,
} from '../lib/shiftState';
import { countLabel, crowdLine, timeLeftLabel } from '../lib/liveHour';
import { BottomSheet } from './BottomSheet';
import { CardDesk } from './CardDesk';
import { CoachMark } from './CoachMarks';
import { CvLayer } from './CvLayer';
import { HandRow } from './HandRow';
import { useCompact } from '../hooks/useCompact';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type PostSheetProps = {
  item: BoardItem;
  hour: number;
  /** The live clock for an open post: time left and applicants so far (null: hours only). */
  live: { secondsLeft: number; applicants: number } | null;
  /** Everyone in the lobby's seats, left to right (interviews included). */
  lobby: ShiftWorker[];
  states: Map<string, ApplicantState>;
  /** Every applicant of the day, to name who was sent. */
  applicants: ShiftWorker[];
  /** The applicants picked so far, in tap order. */
  draftWorkerIds: string[];
  /** Engine canAssign for the picked applicants. */
  canSend: boolean;
  /** Tip to show inside the sheet: 1 above the applicants, 2 above Send. */
  coachStep: number | null;
  onCoachDismiss: () => void;
  onToggleWorker: (workerId: string) => void;
  onSend: () => void;
  /** Phones, one-opening post: send this applicant at once (from their CV layer). */
  onSendOne: (workerId: string) => void;
  onCallBack: () => void;
  onClose: () => void;
};

const people = (
  applicants: ShiftWorker[],
  ids: readonly string[]
): ShiftWorker[] => ids.flatMap((id) => applicants.filter((w) => w.id === id));

/**
 * One job post in full, laid out like a real listing: "The job" (the joke
 * blurb) and "What they want" (two or three lines of corporate speak to
 * decode: the only clue to what the post needs, which is never shown before
 * the interview), then the tags, openings, interview length, pay and time
 * left. An open post has the desk (the lobby as a hand of cards to pick
 * from) and a Send button that says what is missing. A post with people on it shows who went and when
 * they are back. A closed post shows its report.
 */
export const PostSheet = ({
  item,
  hour,
  live,
  lobby,
  states,
  applicants,
  draftWorkerIds,
  canSend,
  coachStep,
  onCoachDismiss,
  onToggleWorker,
  onSend,
  onSendOne,
  onCallBack,
  onClose,
}: PostSheetProps) => {
  const { job, state, assignment, result } = item;
  const left = hoursLeft(job, hour);
  const sent = people(applicants, assignment?.workerIds ?? []);
  const draft = people(applicants, draftWorkerIds);
  const hint = sendHint(
    job,
    draft.map((w) => w.name)
  );
  const wants = job.wants ?? [];

  // While picking, the listing never gets shorter than "What they want": the desk gives way first.
  const wantsRef = useRef<HTMLDivElement>(null);
  const [floor, setFloor] = useState(0);
  const [jobOpen, setJobOpen] = useState(false);
  useLayoutEffect(() => {
    const box = wantsRef.current;
    if (state !== 'open' || box === null) return;
    // Room for the clues and the listing's bottom padding; what is above them scrolls.
    const measure = () => setFloor(box.offsetHeight + 12);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [state]);

  const big = isBigTech(job);
  const company = companyOf(job);
  // Phones: the roomy pick flow (full height, one row of cards, the CV as its own layer).
  const compact = useCompact();
  const roomy = compact && state === 'open';
  const [cvId, setCvId] = useState<string | null>(null);

  const header = big ? (
    <>
      <p className="big-head m-0">
        <span className="big-tag">{BIG_TECH_TAG}</span>
        <span className="big-company">{job.client}</span>
      </p>
      <h2 className="m-0 mt-[3px] font-display text-[16px] leading-[20px] font-bold">
        {job.title}
      </h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-steel">
        {company !== null ? `${company.team} · ` : ''}
        {ROLE_LABELS[job.role]}
      </p>
    </>
  ) : (
    <>
      <h2 className="m-0 font-display text-[16px] leading-[20px] font-bold">
        {job.title}
      </h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-steel">
        {job.client} · {ROLE_LABELS[job.role]}
      </p>
    </>
  );

  const footer =
    state === 'open' ? (
      <div className="relative px-3 pt-2 pb-3">
        {coachStep === 2 && (
          <CoachMark
            step={2}
            onDismiss={onCoachDismiss}
            placement="above-send"
          />
        )}
        <div className="flex items-center gap-2">
          <p
            className="m-0 min-w-0 flex-1 text-[13px] leading-[17px]"
            aria-live="polite"
          >
            {draft.length > 0 && (
              <strong>{teamLabel(draft.map((w) => w.name))}. </strong>
            )}
            {roomy && draft.length === 0
              ? 'Open a CV to pick someone.'
              : hint.note}
          </p>
          <button
            type="button"
            className="btn-primary send-btn shrink-0"
            disabled={!canSend}
            onClick={onSend}
          >
            {hint.button}
          </button>
        </div>
      </div>
    ) : undefined;

  return (
    <BottomSheet
      full={roomy}
      overlay={
        roomy && cvId !== null ? (
          <CvLayer
            lobby={lobby}
            states={states}
            workerId={cvId}
            draftWorkerIds={draftWorkerIds}
            sendsAtOnce={!job.team && job.slots === 1}
            onPick={onToggleWorker}
            onSendOne={onSendOne}
            onShow={setCvId}
            onClose={() => setCvId(null)}
          />
        ) : undefined
      }
      title={
        big
          ? `${BIG_TECH_TAG} post at ${job.client}: ${job.title}`
          : `Job post: ${job.title}`
      }
      header={header}
      footer={footer}
      onClose={onClose}
      maxShare={0.9}
    >
      {roomy ? (
        <div className="post-roomy">
          <div className="post-strip">
            {job.team && (
              <p className="team-note m-0">
                <strong>Team post.</strong> Send exactly three, judged together.
              </p>
            )}
            <div className="post-job-row" data-open={jobOpen}>
              <p className="post-job">
                <span className="post-part-inline">The job </span>
                {job.blurb}
              </p>
              <button
                type="button"
                className="post-more"
                aria-expanded={jobOpen}
                onClick={() => setJobOpen((was) => !was)}
              >
                {jobOpen ? 'less' : 'more'}
              </button>
            </div>
            {jobOpen && big && (
              <div className="big-note">
                {company !== null && (
                  <p className="m-0 italic">{company.personality}</p>
                )}
                <p className="m-0 mt-[3px]">
                  <strong>Big Tech pays {money(job.pay)}</strong>, but the bar
                  is far above a normal post.
                </p>
              </div>
            )}
            {wants.length > 0 && (
              <div className="post-wants-box">
                <h3 className="post-part">
                  What they want
                  {job.team
                    ? ', from the three together'
                    : job.slots > 1
                      ? ', from each person'
                      : ''}
                </h3>
                <ul className="post-wants">
                  {wants.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="chip-line" aria-label="Post details">
              {job.tags.map((tag) => (
                <li key={tag} className="tag-chip flat-chip">
                  {TAG_LABELS[tag]}
                </li>
              ))}
              <li>{slotsLabel(job)}</li>
              <li>{lengthLabel(job)}</li>
              <li>{payLabel(job)}</li>
              <li data-last={left <= 1} className="ticket-clock">
                {live === null
                  ? leftLabel(left)
                  : timeLeftLabel(live.secondsLeft)}
              </li>
              {live !== null && <li>{countLabel(live.applicants)} applied</li>}
            </ul>
          </div>
          <div className="post-hand relative">
            {coachStep === 1 && (
              <CoachMark
                step={1}
                onDismiss={onCoachDismiss}
                placement="above-picks"
              />
            )}
            <HandRow
              lobby={lobby}
              states={states}
              draftWorkerIds={draftWorkerIds}
              onOpen={setCvId}
            />
          </div>
        </div>
      ) : (
        <div className={state === 'open' ? 'post-split' : 'relative px-3 pb-3'}>
          {/* While picking, the listing scrolls on its own above the desk, "What they want" pinned in view. */}
          <div
            className={state === 'open' ? 'post-listing' : undefined}
            style={
              state === 'open' && floor > 0 ? { minHeight: floor } : undefined
            }
          >
            {job.team && (
              <p className="team-note m-0 mb-2">
                <strong>Team post.</strong> Send exactly three. Their skills are
                added up and judged together: all hired or all rejected.
              </p>
            )}
            {big && (
              <div className="big-note mb-2">
                {company !== null && (
                  <p className="m-0 italic">{company.personality}</p>
                )}
                <p className="m-0 mt-[3px]">
                  <strong>Big Tech pays {money(job.pay)}</strong>, but the bar
                  is far above a normal post. Even your best person is a long
                  shot.
                </p>
              </div>
            )}
            <h3 className="post-part">The job</h3>
            {state === 'open' ? (
              // While picking, the blurb is one line until "more" opens it.
              <div className="post-job-row" data-open={jobOpen}>
                <p className="post-job">{job.blurb}</p>
                <button
                  type="button"
                  className="post-more"
                  aria-expanded={jobOpen}
                  onClick={() => setJobOpen((was) => !was)}
                >
                  {jobOpen ? 'less' : 'more'}
                </button>
              </div>
            ) : (
              <p className="post-job">{job.blurb}</p>
            )}
            {wants.length > 0 && (
              <div ref={wantsRef} className="post-wants-box">
                <h3 className="post-part pt-2">
                  What they want
                  {job.team
                    ? ', from the three together'
                    : job.slots > 1
                      ? ', from each person'
                      : ''}
                </h3>
                <ul className="post-wants">
                  {wants.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-[5px]" aria-label="Tags">
              {job.tags.map((tag) => (
                <span key={tag} className="tag-chip flat-chip">
                  {TAG_LABELS[tag]}
                </span>
              ))}
            </div>
            <ul className="ticket-facts" aria-label="Post details">
              <li>{slotsLabel(job)}</li>
              <li>{lengthLabel(job)}</li>
              <li>{payLabel(job)}</li>
              {state === 'open' && (
                <li data-last={left <= 1} className="ticket-clock">
                  {live === null
                    ? leftLabel(left)
                    : timeLeftLabel(live.secondsLeft)}
                </li>
              )}
              {state === 'open' && live !== null && (
                <li>{countLabel(live.applicants)} applied</li>
              )}
            </ul>
          </div>

          {state === 'open' && (
            <div className="post-desk">
              {coachStep === 1 && (
                <CoachMark
                  step={1}
                  onDismiss={onCoachDismiss}
                  placement="above-picks"
                />
              )}
              <CardDesk
                job={job}
                lobby={lobby}
                states={states}
                draftWorkerIds={draftWorkerIds}
                onToggleWorker={onToggleWorker}
              />
            </div>
          )}

          {(state === 'sent' || state === 'out') && assignment !== null && (
            <div className="mt-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex shrink-0 -space-x-[6px]"
                  aria-hidden="true"
                >
                  {sent.map((w) => (
                    <span key={w.id} className="mini-portrait">
                      <WorkerPortrait
                        name={w.name}
                        age={w.age}
                        look={w.look}
                        size={30}
                      />
                    </span>
                  ))}
                </span>
                <p className="m-0 min-w-0 flex-1 text-[14px] leading-[20px]">
                  <strong>{teamLabel(sent.map((w) => w.name))}</strong>: at
                  interview, {backLabel(backAt(job, assignment), CLOSING_HOUR)}.
                </p>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <p className="m-0 min-w-0 flex-1 text-[13px] leading-[18px] text-steel">
                  You hear back when the interview ends.
                </p>
                {state === 'sent' && (
                  <button
                    type="button"
                    className="btn-quiet shrink-0"
                    onClick={onCallBack}
                  >
                    Call back
                  </button>
                )}
              </div>
            </div>
          )}

          {state === 'done' && result !== null && (
            <div className="mt-3">
              <p className="label m-0 text-steel">
                Report
                {item.doneAt !== null
                  ? ` · ${hourLabel(Math.min(item.doneAt, CLOSING_HOUR))}`
                  : ''}
              </p>
              {result.outcomes.length === 0 && (
                <div className="post-outcome">
                  <div className="flex items-center gap-2">
                    <RatingStamp rating="missed" variant="chip" />
                    <span className="text-[13px] leading-[17px] text-steel">
                      {RATING_NOTE.missed}
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-[14px] leading-[19px]">
                    {crowdLine(job)}
                  </p>
                </div>
              )}
              {job.team && result.outcomes.length > 0 && (
                <div className="post-outcome">
                  <div className="flex items-center gap-2">
                    <RatingStamp
                      rating={result.outcomes[0]?.rating ?? 'rejected'}
                      variant="chip"
                      ghosted={result.outcomes[0]?.ghosted === true}
                    />
                    <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">
                      {teamLabel(sent.map((w) => w.name))}
                    </strong>
                    <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                      {cardMoneyText(
                        cardMoney(
                          result.earned,
                          job.pay,
                          result.outcomes[0]?.rating ?? 'rejected'
                        )
                      )}
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-[14px] leading-[19px]">
                    {result.line}
                  </p>
                  {!hired(result.outcomes[0]?.rating ?? 'rejected') &&
                    result.outcomes[0]?.ghosted !== true &&
                    sent.map((w) => (
                      <p key={w.id} className="trait-line m-0 mt-1">
                        {w.name}, trait revealed: {w.quirk.text} (
                        {traitEffect(w.quirk.tag, w.quirk.mod)})
                      </p>
                    ))}
                </div>
              )}
              {!job.team &&
                result.outcomes.map((o) => {
                  const w = applicants.find((x) => x.id === o.workerId);
                  return (
                    <div key={o.workerId} className="post-outcome">
                      <div className="flex items-center gap-2">
                        <RatingStamp
                          rating={o.rating}
                          variant="chip"
                          ghosted={o.ghosted}
                        />
                        <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">
                          {w?.name ?? 'Applicant'}
                        </strong>
                        <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                          {cardMoneyText(
                            cardMoney(o.earned, job.pay, o.rating)
                          )}
                        </span>
                      </div>
                      <p className="m-0 mt-1 text-[14px] leading-[19px]">
                        {o.line}
                      </p>
                      {!hired(o.rating) && !o.ghosted && w !== undefined && (
                        <p className="trait-line m-0 mt-1">
                          Trait revealed: {w.quirk.text} (
                          {traitEffect(w.quirk.tag, w.quirk.mod)})
                        </p>
                      )}
                    </div>
                  );
                })}
              {result.outcomes.length > 0 && result.missedSlots > 0 && (
                <p className="m-0 mt-2 text-[13px] leading-[18px] text-steel">
                  {result.missedSlots === 1
                    ? '1 opening was'
                    : `${result.missedSlots} openings were`}{' '}
                  left empty.
                </p>
              )}
              {result.chemistry.map((hit) => (
                <p
                  key={hit.ruleId + hit.workerIds.join('+')}
                  className="chem-line m-0 mt-2"
                >
                  {chemistryText(
                    hit,
                    (id) => applicants.find((w) => w.id === id)?.name
                  )}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};
