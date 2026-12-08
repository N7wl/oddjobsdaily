import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { useEffect, useState } from 'react';
import type { Career } from '../../shared/career';
import { GAME_NAME } from '../../shared/config';
import { countdownLabel, msToNextShift } from '../../shared/countdown';
import type { ShiftResult } from '../../shared/types';
import { getSplash } from '../lib/api';
import { shortDay } from '../lib/format';
import { Stars } from './Stars';

export type SplashInfo = {
  shiftNumber: number;
  result: ShiftResult | null;
  /** Set on an old day's post. */
  archive: { day: string; todayPostUrl: string | null } | null;
  /** null when logged out: no rank line then. */
  career: Career | null;
  /** Today's headline: the Big Tech company and a teaser, no spoilers. */
  headline: { company: string | null; teaser: string };
  /** Recruiters who have finished today's shift. */
  clockedIn: number;
  /** null when logged out. */
  streak: number | null;
};

type SplashProps = {
  /** Dev preview only: the server's answer, without asking it. */
  preview?: SplashInfo;
};

/** Ticks once a second while `live`: the countdown to the next shift. */
const useNow = (live: boolean): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);
  return now;
};

export const Splash = ({ preview }: SplashProps) => {
  const [info, setInfo] = useState<SplashInfo | null>(preview ?? null);

  // Render first, ask the server afterwards: the button works either way.
  useEffect(() => {
    if (preview) return;
    let live = true;
    const load = async () => {
      const res = await getSplash();
      if (live && res.ok) {
        const d = res.data;
        setInfo({
          shiftNumber: d.shiftNumber,
          result: d.result,
          archive:
            d.day === d.today
              ? null
              : { day: d.day, todayPostUrl: d.todayPostUrl },
          career: d.career,
          headline: d.headline,
          clockedIn: d.clockedIn,
          streak: d.streak,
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
  const played = result !== null;
  const now = useNow(played && archive === null);
  const shiftLabel = (): string => {
    if (!info) return "Today's shift";
    if (archive)
      return `Archive #${info.shiftNumber} · ${shortDay(archive.day)}`;
    return `Shift #${info.shiftNumber}`;
  };
  const crowd =
    info === null || archive !== null || info.clockedIn < 1
      ? null
      : `${info.clockedIn.toLocaleString('en-US')} ${info.clockedIn === 1 ? 'recruiter has' : 'recruiters have'} clocked in today`;

  return (
    <main className="screen office splash flex flex-col items-center justify-center gap-[clamp(8px,3vh,18px)] overflow-hidden p-3">
      <div className="sign">
        <span className="sign-beacon" aria-hidden="true" />
        <h1 className="sign-title">{GAME_NAME.toUpperCase()}</h1>
        <span className="sign-banner" aria-live="polite">
          {shiftLabel()}
        </span>
      </div>

      <div className="panel splash-brief w-full max-w-[440px] px-4 py-[clamp(6px,1.6vh,12px)] text-center">
        {played ? (
          <>
            <p className="label m-0 text-steel">Your shift is done</p>
            <p className="m-0 mt-1 flex items-center justify-center gap-3">
              <Stars count={result.stars} size={22} startMs={null} />
              <span className="font-display text-[20px] leading-[24px] font-bold">
                ${result.score}{' '}
                <span className="text-[13px] font-normal">
                  of ${result.perfectScore}
                </span>
              </span>
            </p>
          </>
        ) : info !== null ? (
          <>
            <p className="label m-0 text-steel">
              {archive ? 'An earlier shift' : "Today's headline"}
            </p>
            {info.headline.company !== null && (
              <p className="splash-company m-0 mt-1">
                <span className="big-tag">Big Tech</span>
                {info.headline.company} is hiring
              </p>
            )}
            <p className="splash-teaser m-0 mt-1">{info.headline.teaser}</p>
          </>
        ) : (
          <>
            <p className="label m-0 text-steel">
              9am to 5pm · same shift for everyone
            </p>
            <p className="splash-teaser m-0 mt-1">
              Read the CVs. Send the right people to the right interviews.
            </p>
          </>
        )}
        {played && archive === null && (
          <p className="splash-next m-0 mt-2">
            Next shift in{' '}
            <strong className="tabular-nums">
              {countdownLabel(msToNextShift(now))}
            </strong>
          </p>
        )}
      </div>

      {(crowd !== null || career !== null) && (
        <div className="splash-meta anim-fade">
          {crowd !== null && <span className="splash-chip">{crowd}</span>}
          {career !== null && (
            <span className="splash-chip splash-rank">
              {career.title}
              {info?.streak !== null &&
              info?.streak !== undefined &&
              info.streak > 0
                ? ` · ${info.streak}-day streak`
                : ''}
            </span>
          )}
        </div>
      )}

      <button
        type="button"
        className="btn-primary min-w-[200px]"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {played
          ? 'See your report'
          : archive
            ? 'Play this shift'
            : 'Start shift'}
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
