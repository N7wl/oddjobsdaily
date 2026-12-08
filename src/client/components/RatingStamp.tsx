import type { Rating } from '../../shared/types';
import { GHOSTED_LABEL, RATING_LABEL } from '../lib/format';

type RatingStampProps = {
  rating: Rating;
  /**
   * chip: small solid label. stamp: inked rubber-stamp outline.
   * card: a big stamp that slams down on a report card.
   */
  variant: 'chip' | 'stamp' | 'card';
  /** A rejection that never got an email: its own grey label. */
  ghosted?: boolean;
};

const RATE_CLASS: Record<Rating, string> = {
  great: 'rate-great',
  ok: 'rate-ok',
  rejected: 'rate-rejected',
  missed: 'rate-missed',
};

const CLASS_FOR = {
  chip: 'rate-chip anim-thunk',
  stamp: 'stamp stamp-row anim-thunk',
  card: 'stamp stamp-card anim-slam',
};

export const RatingStamp = ({ rating, variant, ghosted = false }: RatingStampProps) => (
  <span className={`${CLASS_FOR[variant]} ${ghosted ? 'rate-ghosted' : RATE_CLASS[rating]}`}>
    {ghosted ? GHOSTED_LABEL : RATING_LABEL[rating]}
  </span>
);
