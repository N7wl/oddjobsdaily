import { showToast } from '@devvit/web/client';
import { useCallback, useEffect, useState } from 'react';
import { scoreShift } from '../../shared/engine';
import type {
  Assignment,
  CommunityStats,
  PlayerState,
  Puzzle,
  ShiftResponse,
  ShiftResult,
} from '../../shared/types';
import { type ApiResult, getCommunity, getShift, postSubmit } from '../lib/api';
import type { SavedProgress } from '../lib/shiftState';
import { loadProgress } from '../lib/storage';

export type ResultView = {
  result: ShiftResult;
  /** null when the result was only scored on this device (logged out). */
  player: PlayerState | null;
  community: CommunityStats | null;
  local: boolean;
  /** Just clocked out: the result screen plays its count-up. */
  fresh: boolean;
};

/** Set on a post whose day is not today (UTC). */
export type Archive = {
  /** Today's post, or null while it has not been created yet. */
  todayPostUrl: string | null;
};

export type ShiftPhase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'play'; puzzle: Puzzle; saved: SavedProgress | null; archive: Archive | null }
  | { kind: 'result'; puzzle: Puzzle; view: ResultView; archive: Archive | null };

export const archiveOf = (res: ShiftResponse): Archive | null =>
  res.puzzle.day === res.today ? null : { todayPostUrl: res.todayPostUrl };

const phaseFor = (res: ApiResult<ShiftResponse>): ShiftPhase => {
  if (!res.ok) return { kind: 'error', message: res.message };
  const { puzzle, player, community } = res.data;
  const archive = archiveOf(res.data);
  if (player.result) {
    return {
      kind: 'result',
      puzzle,
      view: { result: player.result, player, community, local: false, fresh: false },
      archive,
    };
  }
  return { kind: 'play', puzzle, saved: loadProgress(puzzle), archive };
};

export const useShift = () => {
  const [phase, setPhase] = useState<ShiftPhase>({ kind: 'loading' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let live = true;
    void getShift().then((res) => {
      if (live) setPhase(phaseFor(res));
    });
    return () => {
      live = false;
    };
  }, []);

  const retry = useCallback(() => {
    setPhase({ kind: 'loading' });
    void getShift().then((res) => setPhase(phaseFor(res)));
  }, []);

  const submit = useCallback(
    async (puzzle: Puzzle, assignments: Assignment[], archive: Archive | null) => {
      setSubmitting(true);
      const res = await postSubmit({ day: puzzle.day, assignments });
      setSubmitting(false);
      if (res.ok) {
        const { result, player, community } = res.data;
        setPhase({
          kind: 'result',
          puzzle,
          view: { result, player, community, local: false, fresh: true },
          archive,
        });
        return;
      }
      showToast(res.message);
      if (res.status !== 401) return;
      // Logged out: nothing is saved, but the player still sees how they did.
      try {
        const result = scoreShift(puzzle, assignments);
        setPhase({
          kind: 'result',
          puzzle,
          view: { result, player: null, community: null, local: true, fresh: true },
          archive,
        });
      } catch {
        // Stay on the board; the button lets them try again.
      }
    },
    []
  );

  const refreshCommunity = useCallback(async (): Promise<boolean> => {
    const res = await getCommunity();
    if (!res.ok) return false;
    setPhase((prev) =>
      prev.kind === 'result' && !prev.view.local
        ? { ...prev, view: { ...prev.view, community: res.data } }
        : prev
    );
    return true;
  }, []);

  return { phase, submitting, retry, submit, refreshCommunity };
};
