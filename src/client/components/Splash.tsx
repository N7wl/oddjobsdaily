import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { useEffect, useState } from 'react';
import type { ShiftResult } from '../../shared/types';
import { getShift } from '../lib/api';
import { shortDay } from '../lib/format';
import { Stars } from './Stars';

type SplashInfo = {
  shiftNumber: number;
  result: ShiftResult | null;
  /** Set on an old day's post. */
  archive: { day: string; todayPostUrl: string | null } | null;
};

export const Splash = () => {
  const [info, setInfo] = useState<SplashInfo | null>(null);

  // Render first, ask the server afterwards: the button works either way.
  useEffect(() => {
    let live = true;
    const load = async () => {
      const res = await getShift();
      if (live && res.ok) {
        setInfo({
          shiftNumber: res.data.puzzle.shiftNumber,
          result: res.data.player.result,
          archive:
            res.data.puzzle.day === res.data.today
              ? null
              : { day: res.data.puzzle.day, todayPostUrl: res.data.todayPostUrl },
        });
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, []);

  const result = info?.result ?? null;
  const archive = info?.archive ?? null;
  const shiftLabel = (): string => {
    if (!info) return "Today's shift";
    if (archive) return `Archive shift #${info.shiftNumber} · ${shortDay(archive.day)}`;
    return `Shift #${info.shiftNumber}`;
  };

  return (
    <main className="screen cork flex flex-col items-center justify-center gap-[clamp(8px,3.5vh,22px)] overflow-hidden p-3">
      <div className="sign">
        <span className="sign-screws" aria-hidden="true" />
        <h1 className="sign-title">ODD JOBS</h1>
        <span className="sign-banner">DAILY</span>
      </div>

      <div className="paper w-full max-w-[420px] rounded-[3px] px-3 py-2 text-center">
        <p className="label m-0 text-ink-soft" aria-live="polite">
          {shiftLabel()}
          {result ? ' · clocked out' : archive ? '' : ' · 9am to 5pm'}
        </p>
        {result ? (
          <p className="m-0 mt-1 flex items-center justify-center gap-3">
            <Stars count={result.stars} size={24} startMs={null} />
            <span className="font-sign text-[20px] leading-[24px] font-bold">
              ${result.score}{' '}
              <span className="text-[13px] font-normal">
                of ${result.perfectScore}
              </span>
            </span>
          </p>
        ) : (
          <p className="m-0 mt-1 text-[clamp(12px,3.6vw,15px)] leading-[1.35]">
            Five workers, a dozen odd jobs. Read each job, send who fits, see
            how it went. Same shift for everyone.
          </p>
        )}
      </div>

      <button
        type="button"
        className="btn-primary min-w-[200px]"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {result ? 'View results' : archive ? 'Play this shift' : 'Start shift'}
      </button>
      {archive?.todayPostUrl && (
        <button
          type="button"
          className="btn-quiet min-w-[200px]"
          onClick={() => {
            if (archive.todayPostUrl) navigateTo(archive.todayPostUrl);
          }}
        >
          Go to today&apos;s shift
        </button>
      )}
    </main>
  );
};
