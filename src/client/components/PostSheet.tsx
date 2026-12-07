import { CHEMISTRY_ENABLED, ROLE_LABELS, TAG_LABELS } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { cardMoney, cardMoneyText, hired } from '../lib/feedback';
import {
  RATING_NOTE,
  backLabel,
  chemistryText,
  hourLabel,
  leftLabel,
  lengthLabel,
  needList,
  payLabel,
  slotsLabel,
  traitEffect,
} from '../lib/format';
import { type BoardItem, CLOSING_HOUR, backAt, hoursLeft, sendHint } from '../lib/shiftState';
import { ApplicantPick } from './ApplicantPick';
import { BottomSheet } from './BottomSheet';
import { CoachMark } from './CoachMarks';
import { PostNeeds } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type PostSheetProps = {
  item: BoardItem;
  hour: number;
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
  onCallBack: () => void;
  onClose: () => void;
};

const people = (applicants: ShiftWorker[], ids: readonly string[]): ShiftWorker[] =>
  ids.flatMap((id) => applicants.filter((w) => w.id === id));

/**
 * One job post in full: the blurb, role, tags, needs with numbers, openings,
 * interview length, pay and time left. An open post lists the lobby to pick
 * from and a Send button that says what is missing. A post with people on
 * it shows who went and when they are back. A closed post shows its report.
 */
export const PostSheet = ({
  item,
  hour,
  lobby,
  states,
  applicants,
  draftWorkerIds,
  canSend,
  coachStep,
  onCoachDismiss,
  onToggleWorker,
  onSend,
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
  const needed = needList(job.needs).map((n) => n.skill);

  const header = (
    <>
      <h2 className="m-0 font-sign text-[16px] leading-[20px] font-bold">{job.title}</h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-ink-soft">
        {job.client} · {ROLE_LABELS[job.role]}
      </p>
    </>
  );

  const footer =
    state === 'open' ? (
      <div className="relative px-3 pt-2 pb-3">
        {coachStep === 2 && <CoachMark step={2} onDismiss={onCoachDismiss} placement="above-send" />}
        <div className="flex items-center gap-2">
          <p className="m-0 min-w-0 flex-1 text-[13px] leading-[17px]" aria-live="polite">
            {draft.length > 0 && <strong>{teamLabel(draft.map((w) => w.name))}. </strong>}
            {hint.note}
          </p>
          <button type="button" className="btn-primary send-btn shrink-0" disabled={!canSend} onClick={onSend}>
            {hint.button}
          </button>
        </div>
      </div>
    ) : undefined;

  return (
    <BottomSheet
      title={`Job post: ${job.title}`}
      header={header}
      footer={footer}
      onClose={onClose}
      maxShare={0.86}
    >
      <div className="relative px-3 pb-3">
        {job.team && (
          <p className="team-note m-0 mb-2">
            <strong>Team post.</strong> Send exactly three. Their skills are added up and judged together: all
            hired or all rejected.
          </p>
        )}
        <p className="m-0 text-[14px] leading-[19px]">{job.blurb}</p>
        <div className="mt-2 flex flex-wrap gap-[5px]" aria-label="Tags">
          {job.tags.map((tag) => (
            <span key={tag} className="tag-chip paper-chip">
              {TAG_LABELS[tag]}
            </span>
          ))}
        </div>
        <div className="post-needs-box mt-2">
          <p className="label m-0 text-ink-soft">{job.team ? 'Needs, as a team total' : 'Needs, from each person'}</p>
          <PostNeeds needs={job.needs} team={job.team} />
        </div>
        <ul className="ticket-facts" aria-label="Post details">
          <li>{slotsLabel(job)}</li>
          <li>{lengthLabel(job)}</li>
          <li>{payLabel(job)}</li>
          {state === 'open' && <li data-last={left <= 1}>{leftLabel(left)}</li>}
        </ul>

        {state === 'open' && (
          <>
            {coachStep === 1 && <CoachMark step={1} onDismiss={onCoachDismiss} placement="above-picks" />}
            <p className="label m-0 mt-3 text-ink-soft">
              {job.team ? 'Pick three from the lobby' : job.slots === 1 ? 'Pick one from the lobby' : 'Pick one or two from the lobby'}
            </p>
            <div className="mt-[6px] flex flex-col gap-[6px]" role="group" aria-label="Lobby">
              {lobby.map((w) => {
                const s = states.get(w.id);
                if (s === undefined) return null;
                return (
                  <ApplicantPick
                    key={w.id}
                    worker={w}
                    state={s}
                    picked={draftWorkerIds.includes(w.id)}
                    needed={needed}
                    onTap={() => onToggleWorker(w.id)}
                  />
                );
              })}
            </div>
          </>
        )}

        {(state === 'sent' || state === 'out') && assignment !== null && (
          <div className="mt-3">
            <div className="flex items-center gap-3">
              <span className="flex shrink-0 -space-x-[6px]" aria-hidden="true">
                {sent.map((w) => (
                  <span key={w.id} className="mini-portrait">
                    <WorkerPortrait workerId={w.id} size={30} />
                  </span>
                ))}
              </span>
              <p className="m-0 min-w-0 flex-1 text-[14px] leading-[20px]">
                <strong>{teamLabel(sent.map((w) => w.name))}</strong>: at interview,{' '}
                {backLabel(backAt(job, assignment), CLOSING_HOUR)}.
              </p>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <p className="m-0 min-w-0 flex-1 text-[13px] leading-[18px] text-ink-soft">
                You hear back when the interview ends.
              </p>
              {state === 'sent' && (
                <button type="button" className="btn-quiet shrink-0" onClick={onCallBack}>
                  Call back
                </button>
              )}
            </div>
          </div>
        )}

        {state === 'done' && result !== null && (
          <div className="mt-3">
            <p className="label m-0 text-ink-soft">
              Report{item.doneAt !== null ? ` · ${hourLabel(Math.min(item.doneAt, CLOSING_HOUR))}` : ''}
            </p>
            {result.outcomes.length === 0 && (
              <div className="post-outcome">
                <div className="flex items-center gap-2">
                  <RatingStamp rating="missed" variant="chip" />
                  <span className="text-[13px] leading-[17px] text-ink-soft">{RATING_NOTE.missed}</span>
                </div>
                <p className="m-0 mt-1 text-[14px] leading-[19px]">{result.line}</p>
              </div>
            )}
            {job.team && result.outcomes.length > 0 && (
              <div className="post-outcome">
                <div className="flex items-center gap-2">
                  <RatingStamp rating={result.outcomes[0]?.rating ?? 'rejected'} variant="chip" />
                  <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">
                    {teamLabel(sent.map((w) => w.name))}
                  </strong>
                  <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                    {cardMoneyText(
                      cardMoney(
                        result.outcomes.reduce((sum, o) => sum + o.earned, 0),
                        job.pay,
                        result.outcomes[0]?.rating ?? 'rejected'
                      )
                    )}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[14px] leading-[19px]">{result.line}</p>
                {!hired(result.outcomes[0]?.rating ?? 'rejected') &&
                  sent.map((w) => (
                    <p key={w.id} className="trait-line m-0 mt-1">
                      {w.name}, trait revealed: {w.quirk.text} ({traitEffect(w.quirk.tag, w.quirk.mod)})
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
                      <RatingStamp rating={o.rating} variant="chip" />
                      <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">{w?.name ?? 'Applicant'}</strong>
                      <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                        {cardMoneyText(cardMoney(o.earned, job.pay, o.rating))}
                      </span>
                    </div>
                    <p className="m-0 mt-1 text-[14px] leading-[19px]">{o.line}</p>
                    {!hired(o.rating) && w !== undefined && (
                      <p className="trait-line m-0 mt-1">
                        Trait revealed: {w.quirk.text} ({traitEffect(w.quirk.tag, w.quirk.mod)})
                      </p>
                    )}
                  </div>
                );
              })}
            {result.outcomes.length > 0 && result.missedSlots > 0 && (
              <p className="m-0 mt-2 text-[13px] leading-[18px] text-ink-soft">
                {result.missedSlots === 1 ? '1 opening was' : `${result.missedSlots} openings were`} left empty.
              </p>
            )}
            {CHEMISTRY_ENABLED &&
              result.chemistry.map((hit) => (
                <p key={hit.ruleId + hit.workerIds.join('+')} className="chem-line m-0 mt-2">
                  {chemistryText(hit, (id) => applicants.find((w) => w.id === id)?.name)}
                </p>
              ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
