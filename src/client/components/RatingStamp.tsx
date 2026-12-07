import type { Rating, ScoringMove } from '../../shared/types';
import { stampLabel } from '../lib/format';

type RatingStampProps = {
  rating: Rating;
  /**
   * chip: small solid label. stamp: inked rubber-stamp outline.
   * mini: a narrow stamp that fits on a map slip.
   * card: a big stamp that slams down on a report card.
   */
  variant: 'chip' | 'stamp' | 'mini' | 'card';
  /** A mogged job is stamped MOGGED instead of GREAT (same colour). */
  move?: ScoringMove | undefined;
};

const RATE_CLASS: Record<Rating, string> = {
  great: 'rate-great',
  ok: 'rate-ok',
  messy: 'rate-messy',
  disaster: 'rate-disaster',
  missed: 'rate-missed',
};

const CLASS_FOR = {
  chip: 'rate-chip anim-thunk',
  stamp: 'stamp stamp-row anim-thunk',
  mini: 'stamp stamp-mini anim-thunk',
  card: 'stamp stamp-card anim-slam',
};

export const RatingStamp = ({ rating, variant, move }: RatingStampProps) => (
  <span className={`${CLASS_FOR[variant]} ${RATE_CLASS[rating]}`} data-move={move}>
    {stampLabel(rating, move)}
  </span>
);
