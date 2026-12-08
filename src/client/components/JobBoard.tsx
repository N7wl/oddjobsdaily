import type { ShiftWorker } from '../../shared/types';
import { hourLabel } from '../lib/format';
import type { BoardItem } from '../lib/shiftState';
import { PostSlip } from './PostSlip';

type JobBoardProps = {
  items: BoardItem[];
  hour: number;
  /** Every applicant of the day, to name who was sent. */
  applicants: ShiftWorker[];
  /** The post whose sheet is open. */
  selectedJobId: string | null;
  onTapPost: (item: BoardItem) => void;
};

const sentTo = (applicants: ShiftWorker[], item: BoardItem): ShiftWorker[] =>
  (item.assignment?.workerIds ?? []).flatMap((id) => applicants.filter((w) => w.id === id));

/**
 * The job board: listings on the glass wall. Display only; every decision is
 * made by PlayScreen. Top to bottom: posts taking people now (and this
 * hour's sends, which can still be called back), interviews running, next
 * hour's arrivals by title, then closed posts. Only this list scrolls.
 */
export const JobBoard = ({ items, hour, applicants, selectedJobId, onTapPost }: JobBoardProps) => {
  const now = items.filter((i) => i.state === 'open' || i.state === 'sent');
  const out = items.filter((i) => i.state === 'out');
  const next = items.filter((i) => i.state === 'preview');
  const done = items
    .filter((i) => i.state === 'done')
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  const open = now.filter((i) => i.state === 'open').length;

  const slip = (item: BoardItem) => (
    <li key={item.job.id}>
      <PostSlip
        item={item}
        hour={hour}
        sent={sentTo(applicants, item)}
        selected={item.job.id === selectedJobId}
        onTap={() => onTapPost(item)}
      />
    </li>
  );

  return (
    <section aria-label="Job board" className="board flex min-h-0 flex-1 flex-col">
      <div className="board-head">
        <h2 className="board-title m-0">Job board</h2>
        <p className="board-count m-0" aria-live="polite">
          {open === 0 ? 'no open posts' : `${open} open ${open === 1 ? 'post' : 'posts'}`}
        </p>
      </div>
      <div className="board-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        {now.length === 0 ? (
          <p className="board-empty panel">Nothing to fill right now. Quiet hour.</p>
        ) : (
          <ul className="board-grid">{now.map(slip)}</ul>
        )}

        {out.length > 0 && (
          <>
            <h3 className="board-heading">Interviews running</h3>
            <ul className="board-grid">{out.map(slip)}</ul>
          </>
        )}

        {next.length > 0 && (
          <>
            <h3 className="board-heading">Arriving at {hourLabel(hour + 1)}</h3>
            <ul className="board-grid board-previews">
              {next.map((item) => (
                <li key={item.job.id} className="post-preview">
                  {item.job.title}
                </li>
              ))}
            </ul>
          </>
        )}

        {done.length > 0 && (
          <>
            <h3 className="board-heading">Closed</h3>
            <ul className="board-grid board-done">{done.map(slip)}</ul>
          </>
        )}
      </div>
    </section>
  );
};
