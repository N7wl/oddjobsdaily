import type { ShiftJob } from '../../shared/types';
import { hourLabel, money, needsText } from '../lib/format';

type PreviewStripProps = {
  /** The hour the previewed jobs arrive at. */
  hour: number;
  jobs: ShiftJob[];
};

/** Next hour's arrivals: readable, but clearly not on the board yet. */
export const PreviewStrip = ({ hour, jobs }: PreviewStripProps) => (
  <section
    aria-label={`Coming at ${hourLabel(hour)}, not available yet`}
    className="preview-band shrink-0 px-2 pt-[3px] pb-[5px]"
  >
    <h2 className="label m-0 mb-[2px] text-ink">Coming at {hourLabel(hour)}</h2>
    <ul className="m-0 no-scrollbar flex list-none gap-2 overflow-x-auto p-0">
      {jobs.map((job) => (
        <li key={job.id} className="preview-slip">
          {job.title} · {job.teamMax > 1 ? `crew ${job.teamMax} · ` : ''}
          {needsText(job.needs)} · {money(job.pay)}
        </li>
      ))}
    </ul>
  </section>
);
