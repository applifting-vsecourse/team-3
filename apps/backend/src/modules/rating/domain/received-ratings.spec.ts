import { ReceivedRating, toReceivedRatings } from './received-ratings';

const updatedAt = new Date('2026-11-01T08:00:00.000Z');
const rating = (
  eventStars: number,
  organizerStars: number,
): ReceivedRating => ({
  id: `r-${eventStars}${organizerStars}`,
  author: {
    id: `u-${eventStars}${organizerStars}`,
    name: 'Jakub',
    nickname: 'Jakub',
  },
  eventStars,
  organizerStars,
  comment: null,
  updatedAt,
});

describe('received ratings (B-060, #66)', () => {
  it('both averages, rounded to one decimal, with their count', () => {
    expect(
      toReceivedRatings([rating(5, 4), rating(4, 4), rating(4, 5)]).summary,
    ).toEqual({
      event: { average: 4.3, count: 3 },
      organizer: { average: 4.3, count: 3 },
    });
  });

  it('without ratings: no average, not 0', () => {
    expect(toReceivedRatings([])).toEqual({
      summary: {
        event: { average: null, count: 0 },
        organizer: { average: null, count: 0 },
      },
      ratings: [],
    });
  });
});
