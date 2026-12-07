import type {
  Assignment,
  Rating,
  ShiftJob,
  ShiftWorker,
} from '../../shared/types';
import { hourLabel } from '../lib/format';
import { hoursLeft } from '../lib/shiftState';
import { JobTicket } from './JobTicket';

/**
 * The cork board of open job tickets. Display only: every decision is made by
 * PlayScreen and comes in through props, so a town map can replace this
 * component without touching the game logic.
 */
type JobBoardProps = {
  /** Tickets to pin up: open jobs plus jobs sent this hour. */
  jobs: ShiftJob[];
  /** Every assignment made so far this shift. */
  assignments: Assignment[];
  hour: number;
  selectedJobId: string | null;
  workers: ShiftWorker[];
  /** Predicted rating of each job sent this hour, by job id. */
  sentRatings: Record<string, Rating>;
  /** Jobs that expired unassigned when the clock last moved. */
  expiredCount: number;
  onSelectJob: (jobId: string) => void;
  onUndoJob: (jobId: string) => void;
};

export const JobBoard = ({
  jobs,
  assignments,
  hour,
  selectedJobId,
  workers,
  sentRatings,
  expiredCount,
  onSelectJob,
  onUndoJob,
}: JobBoardProps) => (
  <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[10px] pt-[14px] pb-3">
    {expiredCount > 0 && (
      <p
        role="status"
        className="label mx-auto mt-0 mb-3 w-fit bg-ink px-2 py-[3px] text-paper"
      >
        {expiredCount} {expiredCount === 1 ? 'job' : 'jobs'} expired at{' '}
        {hourLabel(hour)}
      </p>
    )}
    {jobs.length === 0 ? (
      <p className="paper mx-auto mt-6 max-w-[260px] rounded-[3px] px-4 py-3 text-center text-[13px] leading-[20px]">
        Nothing on the board. Quiet hour.
      </p>
    ) : (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-[10px] gap-y-[14px]">
        {jobs.map((job) => {
          const a = assignments.find((x) => x.jobId === job.id);
          const rating = sentRatings[job.id];
          const team = a
            ? a.workerIds.flatMap((id) => workers.filter((w) => w.id === id))
            : [];
          const sent =
            a && a.hour === hour && rating !== undefined
              ? { team, rating }
              : null;
          return (
            <JobTicket
              key={job.id}
              job={job}
              hoursLeft={hoursLeft(job, hour)}
              selected={job.id === selectedJobId}
              sent={sent}
              onTap={() => (sent ? onUndoJob(job.id) : onSelectJob(job.id))}
            />
          );
        })}
      </div>
    )}
  </div>
);
