import type { Rating } from '../../shared/types';
import { RATING_LABEL } from '../lib/format';

type RatingStampProps = {
  rating: Rating;
  /**
   * chip: small solid label. stamp: inked rubber-stamp outline.
   * mini: a narrow stamp that fits on a map slip.
   */
  variant: 'chip' | 'stamp' | 'mini';
};

const RATE_CLASS: Record<Rating, string> = {
  great: 'rate-great',
  ok: 'rate-ok',
  messy: 'rate-messy',
  disaster: 'rate-disaster',
  missed: 'rate-missed',
};

const CLASS_FOR = {
  chip: 'rate-chip',
  stamp: 'stamp stamp-row',
  mini: 'stamp stamp-mini',
};

export const RatingStamp = ({ rating, variant }: RatingStampProps) => (
  <span className={`${CLASS_FOR[variant]} anim-thunk ${RATE_CLASS[rating]}`}>
    {RATING_LABEL[rating]}
  </span>
);
