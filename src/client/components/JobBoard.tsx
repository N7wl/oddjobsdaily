import type { Assignment, ShiftJob, ShiftWorker } from '../../shared/types';
import { hourLabel } from '../lib/format';
import {
  type AwayJob,
  type ReturnedJob,
  backAt,
  hoursLeft,
} from '../lib/shiftState';
import { AwaySlip, ReportSlip } from './BoardSlips';
import { JobTicket } from './JobTicket';

/**
 * The cork board. Display only: every decision is made by PlayScreen and
 * comes in through props, so a town map can replace this component without
 * touching the game logic.
 *
 * Top to bottom: reports from teams back this hour, the open tickets, teams
 * still out, then earlier reports. Nothing about a team's outcome shows
 * until it is back (rule 15).
 */
type JobBoardProps = {
  /** Tickets to pin up: open jobs plus jobs sent this hour. */
  jobs: ShiftJob[];
  /** Every assignment made so far this shift. */
  assignments: Assignment[];
  hour: number;
  /** Hour index at which the shift closes. */
  closingHour: number;
  selectedJobId: string | null;
  workers: ShiftWorker[];
  /** Teams sent in an earlier hour and still out. */
  away: AwayJob[];
  /** Teams that are back, newest first, with the engine's results. */
  returned: ReturnedJob[];
  /** Jobs that expired unassigned when the clock last moved. */
  expiredCount: number;
  onSelectJob: (jobId: string) => void;
  onUndoJob: (jobId: string) => void;
};

const teamOf = (workers: ShiftWorker[], ids: string[]): ShiftWorker[] =>
  ids.flatMap((id) => workers.filter((w) => w.id === id));

export const JobBoard = ({
  jobs,
  assignments,
  hour,
  closingHour,
  selectedJobId,
  workers,
  away,
  returned,
  expiredCount,
  onSelectJob,
  onUndoJob,
}: JobBoardProps) => {
  const fresh = returned.filter((r) => r.backAt === hour);
  const earlier = returned.filter((r) => r.backAt !== hour);

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[10px] pt-[14px] pb-3">
      {expiredCount > 0 && (
        <p
          role="status"
          className="board-heading mx-auto mt-0 mb-3 w-fit"
        >
          {expiredCount} {expiredCount === 1 ? 'job' : 'jobs'} expired at{' '}
          {hourLabel(hour)}
        </p>
      )}

      {fresh.length > 0 && (
        <section aria-label="Back from the job" className="mb-[14px]">
          <h2 className="board-heading m-0 mb-2 w-fit">
            Back at {hourLabel(hour)}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {fresh.map((r) => (
              <ReportSlip
                key={r.job.id}
                job={r.job}
                result={r.result}
                team={teamOf(workers, r.result.workerIds)}
                fresh
              />
            ))}
          </ul>
        </section>
      )}

      {jobs.length === 0 ? (
        <p className="paper mx-auto mt-2 mb-[14px] max-w-[260px] rounded-[3px] px-4 py-3 text-center text-[13px] leading-[20px]">
          Nothing on the board. Quiet hour.
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-[10px] gap-y-[14px]">
          {jobs.map((job) => {
            const a = assignments.find((x) => x.jobId === job.id);
            const sent =
              a && a.hour === hour
                ? { team: teamOf(workers, a.workerIds), backAt: backAt(job, a) }
                : null;
            return (
              <JobTicket
                key={job.id}
                job={job}
                hoursLeft={hoursLeft(job, hour)}
                selected={job.id === selectedJobId}
                sent={sent}
                closingHour={closingHour}
                onTap={() => (sent ? onUndoJob(job.id) : onSelectJob(job.id))}
              />
            );
          })}
        </div>
      )}

      {away.length > 0 && (
        <section aria-label="Out on jobs" className="mt-[16px]">
          <h2 className="board-heading m-0 mb-2 w-fit">Out on jobs</h2>
          <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
            {away.map(({ job, assignment }) => (
              <AwaySlip
                key={job.id}
                job={job}
                team={teamOf(workers, assignment.workerIds)}
                backAt={backAt(job, assignment)}
                closingHour={closingHour}
              />
            ))}
          </ul>
        </section>
      )}

      {earlier.length > 0 && (
        <section aria-label="Done earlier today" className="mt-[16px]">
          <h2 className="board-heading m-0 mb-2 w-fit">Done earlier</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {earlier.map((r) => (
              <ReportSlip
                key={r.job.id}
                job={r.job}
                result={r.result}
                team={teamOf(workers, r.result.workerIds)}
                fresh={false}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
