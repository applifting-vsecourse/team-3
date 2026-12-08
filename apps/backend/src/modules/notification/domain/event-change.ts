import { EventChange } from './notification';

/** What of an event matters for „has the time, the place or the price changed“. */
export type EventSnapshot = {
  startsAt: Date;
  endsAt: Date | null;
  address: string;
  lat: number;
  lng: number;
  locality: { id: string };
  /** CZK per person (#543); null = not given. */
  priceCzk: number | null;
};

const sameMoment = (a: Date | null, b: Date | null): boolean =>
  a === null || b === null ? a === b : a.getTime() === b.getTime();

/**
 * What changed of the time, the place and the price between two states of an
 * event, or null when none did: a new title, a higher maximum or another level
 * is nobody's news (the level says who the event suits, and those signed up
 * are in already); the price is, they pay it (#543). Pure, so it is tested
 * without a database.
 */
export const summarizeChange = (
  before: EventSnapshot,
  after: EventSnapshot,
): EventChange | null => {
  const whenChanged =
    !sameMoment(before.startsAt, after.startsAt) ||
    !sameMoment(before.endsAt, after.endsAt);
  const placeChanged =
    before.address !== after.address ||
    before.locality.id !== after.locality.id ||
    before.lat !== after.lat ||
    before.lng !== after.lng;
  const priceChanged = before.priceCzk !== after.priceCzk;
  if (!whenChanged && !placeChanged && !priceChanged) return null;
  return {
    when: whenChanged
      ? {
          from: { startsAt: before.startsAt, endsAt: before.endsAt },
          to: { startsAt: after.startsAt, endsAt: after.endsAt },
        }
      : null,
    place: placeChanged ? { from: before.address, to: after.address } : null,
    price: priceChanged ? { from: before.priceCzk, to: after.priceCzk } : null,
  };
};
