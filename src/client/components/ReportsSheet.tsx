import { useEffect, useRef } from 'react';
import { teamLabel } from '../../shared/engine';
import type { ShiftWorker } from '../../shared/types';
import { hourLabel, money } from '../lib/format';
import type { ReturnedJob } from '../lib/shiftState';
import { BottomSheet } from './BottomSheet';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type ReportsSheetProps = {
  reports: ReturnedJob[];
  workers: ShiftWorker[];
  /** Report to scroll to and mark, e.g. after tapping a stamped slip. */
  focusJobId: string | null;
  onClose: () => void;
};

const teamOf = (workers: ShiftWorker[], ids: string[]): ShiftWorker[] =>
  ids.flatMap((id) => workers.filter((w) => w.id === id));

/** Finished jobs, newest first, each with its stamp and outcome line. */
export const ReportsSheet = ({ reports, workers, focusJobId, onClose }: ReportsSheetProps) => {
  const focusRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const earned = reports.reduce((sum, r) => sum + r.result.earned, 0);
  const header = (
    <>
      <h2 className="m-0 font-sign text-[18px] leading-[22px] font-bold">Reports</h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-ink-soft">
        {reports.length === 0
          ? 'Nothing back yet'
          : `${reports.length} ${reports.length === 1 ? 'job' : 'jobs'} done · ${money(earned)} earned`}
      </p>
    </>
  );

  return (
    <BottomSheet title="Reports" header={header} onClose={onClose}>
      {reports.length === 0 ? (
        <p className="m-0 px-3 pb-4 text-[14px] leading-[20px]">
          Teams report back when their job is done. Their stamp and story land here.
        </p>
      ) : (
        <ul className="m-0 list-none px-3 pb-3">
          {reports.map((r, i) => {
            const team = teamOf(workers, r.result.workerIds);
            const focused = r.job.id === focusJobId;
            return (
              <li
                key={r.job.id}
                ref={focused ? focusRef : undefined}
                className={`report-row ${i > 0 ? 'sheet-row' : ''}`}
                data-focus={focused}
              >
                <div className="flex items-center gap-2">
                  <RatingStamp rating={r.result.rating} variant="chip" move={r.result.move} />
                  <h3 className="m-0 min-w-0 flex-1 text-[14px] leading-[18px] font-bold">
                    {r.job.title}
                  </h3>
                  <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                    +{money(r.result.earned)}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[13px] leading-[19px]">{r.result.line}</p>
                <div className="mt-1 flex items-center gap-2">
                  {team.length > 0 && (
                    <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
                      {team.map((w) => (
                        <span key={w.id} className="mini-portrait">
                          <WorkerPortrait workerId={w.id} size={20} />
                        </span>
                      ))}
                    </span>
                  )}
                  <p className="label m-0 text-ink-soft">
                    {team.length > 0
                      ? `${teamLabel(team.map((w) => w.name))} · back at ${hourLabel(r.backAt)}`
                      : `Left at ${hourLabel(r.backAt)} with no team`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
};
