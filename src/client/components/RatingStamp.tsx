import type { Rating } from '../../shared/types';
import { RATING_LABEL } from '../lib/format';

type RatingStampProps = {
  rating: Rating;
  /** chip: small solid label. stamp: inked rubber-stamp outline. */
  variant: 'chip' | 'stamp';
};

const RATE_CLASS: Record<Rating, string> = {
  great: 'rate-great',
  ok: 'rate-ok',
  messy: 'rate-messy',
  disaster: 'rate-disaster',
  missed: 'rate-missed',
};

export const RatingStamp = ({ rating, variant }: RatingStampProps) =>
  variant === 'chip' ? (
    <span className={`rate-chip anim-thunk ${RATE_CLASS[rating]}`}>
      {RATING_LABEL[rating]}
    </span>
  ) : (
    <span className={`stamp anim-thunk text-[12px] ${RATE_CLASS[rating]}`}>
      {RATING_LABEL[rating]}
    </span>
  );
