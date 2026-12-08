import { ROLE_LABELS } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { ShiftWorker } from '../../shared/types';
import { BIG_TECH_TAG, isBigTech } from '../lib/bigTech';
import { SLIP_H, SLIP_W, type MapItem } from '../lib/cityLayout';
import { backLabel, leftLabel, money, payLabel, slotsLabel } from '../lib/format';
import { CLOSING_HOUR, backAt, hoursLeft } from '../lib/shiftState';
import { countLabel } from '../lib/liveHour';
import { WorkerPortrait } from './WorkerPortrait';

type MapSlipProps = {
  item: MapItem;
  /** Centre of the card in px. */
  x: number;
  y: number;
  scale: number;
  hour: number;
  /** Applicants so far (an open post), or null. */
  applied: number | null;
  /** It just popped up live: it pops in. */
  popping: boolean;
  /** The people sent to this post, in the order they were picked. */
  sent: ShiftWorker[];
  selected: boolean;
  onTap: () => void;
};

/**
 * A post on the map: a card standing on the roof of its building. It shows
 * the role, the fee and how long the post stays open (or LAST CALL); once
 * people are sent, their faces. Everything else (and nothing about how it
 * will go) is in the post's sheet, which a tap opens. The Big Tech post's
 * card is gold, on the golden tower.
 */
export const MapSlip = ({ item, x, y, scale, hour, applied, popping, sent, selected, onTap }: MapSlipProps) => {
  const { job, state, assignment, home } = item;
  const big = isBigTech(job);
  const names = teamLabel(sent.map((w) => w.name));
  const left = hoursLeft(job, hour);
  const lastCall = state === 'open' && left <= 1;
  const due = assignment === null ? '' : backLabel(backAt(job, assignment), CLOSING_HOUR);
  const role = ROLE_LABELS[job.role];
  const label =
    state === 'open'
      ? `${big ? `${BIG_TECH_TAG} post, on the golden tower. ` : ''}${role}: ${job.title}, for ${job.client}, at ${home.spoken}. ${payLabel(job)}, ${slotsLabel(job)}, ${leftLabel(left)}${applied === null ? '' : `, ${countLabel(applied)} applied`}. Open the post.`
      : `${big ? `${BIG_TECH_TAG} post. ` : ''}${role}: ${job.title}, at ${home.spoken}. ${names} at interview, ${due}.${state === 'sent' ? ' Open to call them back.' : ' Open the post.'}`;
  const faces = sent.length > 3 ? sent.slice(0, 2) : sent;

  return (
    <div
      className="map-pin"
      data-tier={big ? 'big' : 'normal'}
      style={{
        left: x - SLIP_W / 2,
        top: y - SLIP_H / 2,
        scale: scale === 1 ? undefined : `${scale}`,
      }}
    >
      <button
        type="button"
        className={`map-slip ${popping ? 'anim-pop' : 'anim-drop'}`}
        data-state={state}
        data-team={job.team}
        data-tier={big ? 'big' : 'normal'}
        data-last={lastCall}
        data-selected={selected}
        data-job-id={job.id}
        aria-label={label}
        onClick={onTap}
      >
        <span className="map-slip-role" aria-hidden="true">
          {role}
        </span>
        {state === 'open' ? (
          <>
            <span className="map-slip-pay" aria-hidden="true">
              {money(job.pay)}
              {job.team ? <small>team</small> : job.slots > 1 ? <small>each</small> : null}
            </span>
            {applied !== null ? (
              <span className={lastCall ? 'map-slip-last' : 'map-slip-crowd'} aria-hidden="true">
                <svg viewBox="0 0 10 10" width="8" height="8">
                  <circle cx="5" cy="3" r="2.2" fill="currentColor" />
                  <path d="M1 10c0-2.6 1.8-4 4-4s4 1.4 4 4z" fill="currentColor" />
                </svg>
                {countLabel(applied)}
              </span>
            ) : lastCall ? (
              <span className="map-slip-last" aria-hidden="true">
                Last call
              </span>
            ) : (
              <span className="map-slip-left" aria-hidden="true">
                {left} hr left
              </span>
            )}
          </>
        ) : (
          <>
            <span className="map-slip-faces" aria-hidden="true">
              {faces.map((w) => (
                <span key={w.id} className="mini-portrait">
                  <WorkerPortrait name={w.name} age={w.age} look={w.look} size={17} />
                </span>
              ))}
              {sent.length > 3 && <span className="map-slip-more">+{sent.length - 2}</span>}
            </span>
            <span className="map-slip-left" aria-hidden="true">
              {money(job.pay)}
            </span>
          </>
        )}
      </button>
    </div>
  );
};
