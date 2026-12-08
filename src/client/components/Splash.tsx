import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { useEffect, useState } from 'react';
import type { Career } from '../../shared/career';
import { GAME_NAME } from '../../shared/config';
import type { ShiftResult } from '../../shared/types';
import { getShift } from '../lib/api';
import { bigMoney, shortDay } from '../lib/format';
import { Stars } from './Stars';

export type SplashInfo = {
  shiftNumber: number;
  result: ShiftResult | null;
  /** Set on an old day's post. */
  archive: { day: string; todayPostUrl: string | null } | null;
  /** null when logged out: no rank line then. */
  career: Career | null;
};

type SplashProps = {
  /** Dev preview only: the server's answer, without asking it. */
  preview?: SplashInfo;
};

export const Splash = ({ preview }: SplashProps) => {
  const [info, setInfo] = useState<SplashInfo | null>(preview ?? null);

  // Render first, ask the server afterwards: the button works either way.
  useEffect(() => {
    if (preview) return;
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
          career: res.data.player.username === 'anonymous' ? null : res.data.player.career,
        });
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [preview]);

  const result = info?.result ?? null;
  const archive = info?.archive ?? null;
  const career = info?.career ?? null;
  const shiftLabel = (): string => {
    if (!info) return "Today's shift";
    if (archive) return `Archive #${info.shiftNumber} · ${shortDay(archive.day)}`;
    return `Shift #${info.shiftNumber}`;
  };

  return (
    <main className="screen office splash flex flex-col items-center justify-center gap-[clamp(8px,3.5vh,22px)] overflow-hidden p-3">
      <div className="sign">
        <span className="sign-beacon" aria-hidden="true" />
        <h1 className="sign-title">{GAME_NAME.toUpperCase()}</h1>
        <span className="sign-banner" aria-live="polite">
          {shiftLabel()}
        </span>
      </div>

      <div className="panel splash-brief w-full max-w-[420px] px-3 py-2 text-center">
        <p className="label m-0 text-steel">
          {result ? 'Shift done' : archive ? 'An earlier shift' : '9am to 5pm · same shift for everyone'}
        </p>
        {result ? (
          <p className="m-0 mt-1 flex items-center justify-center gap-3">
            <Stars count={result.stars} size={24} startMs={null} />
            <span className="font-display text-[20px] leading-[24px] font-bold">
              ${result.score}{' '}
              <span className="text-[13px] font-normal">
                of ${result.perfectScore}
              </span>
            </span>
          </p>
        ) : (
          <p className="m-0 mt-1 text-[clamp(12px,3.6vw,15px)] leading-[1.35]">
            Read the CVs. Send the right people to the right interviews.
          </p>
        )}
      </div>

      {career !== null && (
        <p className="splash-rank label m-0 anim-fade">
          {career.title}, {bigMoney(career.fees)} lifetime
        </p>
      )}

      <button
        type="button"
        className="btn-primary min-w-[200px]"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {result ? 'View report' : archive ? 'Play this shift' : 'Start shift'}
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
