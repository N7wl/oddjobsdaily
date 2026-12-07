import { teamLabel } from '../../shared/engine';
import type { JobResult, ShiftJob, ShiftWorker } from '../../shared/types';
import { backLabel, money } from '../lib/format';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

const Portraits = ({ team, size }: { team: ShiftWorker[]; size: number }) => (
  <span className="flex shrink-0 -space-x-[6px]" aria-hidden="true">
    {team.map((w) => (
      <span key={w.id} className="mini-portrait">
        <WorkerPortrait workerId={w.id} size={size} />
      </span>
    ))}
  </span>
);

const names = (team: ShiftWorker[]): string =>
  teamLabel(team.map((w) => w.name));

type ReportSlipProps = {
  job: ShiftJob;
  result: JobResult;
  team: ShiftWorker[];
  /** Came back this hour: inked with a big stamp and pinned at the top. */
  fresh: boolean;
};

/** A job report clipped to the board once the team is back (rule 15). */
export const ReportSlip = ({ job, result, team, fresh }: ReportSlipProps) => (
  <li className={`report ${fresh ? 'anim-pin-in' : ''}`} data-fresh={fresh}>
    <div className="flex items-center gap-2">
      <Portraits team={team} size={20} />
      <h3 className="m-0 min-w-0 flex-1 truncate text-[12px] leading-[15px] font-bold">
        {job.title}
        <span className="sr-only">, sent {names(team)}:</span>
      </h3>
      <RatingStamp rating={result.rating} variant={fresh ? 'stamp' : 'chip'} />
      <span className="w-[40px] shrink-0 text-right text-[12px] leading-[15px] font-bold">
        +{money(result.earned)}
      </span>
    </div>
    <p className="m-0 mt-[3px] text-[11px] leading-[15px]">{result.line}</p>
  </li>
);

type AwaySlipProps = {
  job: ShiftJob;
  team: ShiftWorker[];
  backAt: number;
  closingHour: number;
};

/** A team still out on a job sent in an earlier hour. No hint of how it goes. */
export const AwaySlip = ({ job, team, backAt, closingHour }: AwaySlipProps) => (
  <li className="away-slip">
    <Portraits team={team} size={18} />
    <span className="min-w-0 flex-1 truncate">
      {job.title}
      <span className="sr-only">, {names(team)} out on the job,</span>
    </span>
    <span className="label shrink-0 whitespace-nowrap">
      {backLabel(backAt, closingHour)}
    </span>
  </li>
);
