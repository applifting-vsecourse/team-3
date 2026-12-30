import {
  composeRecapEmail,
  composeRecapInApp,
  recapMonthName,
} from './recap-message';

const recap = {
  period: '2026-11',
  numbers: { events: 5, hours: 9, activities: 2 },
  crew: { friends: [], others: 3, newPeople: 1 },
  missed: { count: 0, events: [] },
  organizing: null,
};
const nowhere = {
  ...recap,
  numbers: { events: 0, hours: null, activities: 0 },
  crew: { friends: [], others: 0, newPeople: 0 },
};

describe('recap messages', () => {
  it('names the month in Czech and leads to it', () => {
    expect(recapMonthName('2026-11')).toBe('listopad');
    expect(composeRecapInApp('2026-11')).toEqual({
      type: 'month_recap',
      targetType: 'user',
      targetId: '2026-11',
      text: 'Tvůj listopad v kostce je tady.',
    });
  });

  it('the e-mail says how much and leads to the recap', () => {
    const message = composeRecapEmail(recap, 'https://hobbyhub.test');
    expect(message?.subject).toBe('Tvůj listopad v kostce');
    expect(message?.email.details).toEqual([
      { label: 'Tvoje účast', value: '5 akcí' },
      { label: 'S kým', value: '3 lidé' },
    ]);
    expect(message?.email.action.url).toBe(
      'https://hobbyhub.test/mesic-v-kostce/2026-11',
    );
  });

  it('who went nowhere hears what was near, and nothing when nothing was', () => {
    const message = composeRecapEmail(
      { ...nowhere, missed: { count: 12, events: [] } },
      'https://hobbyhub.test',
    );
    expect(message?.email.paragraphs[0]).toContain('v okolí konalo 12.');
    expect(message?.email.details).toEqual([]);
    expect(composeRecapEmail(nowhere, 'https://hobbyhub.test')).toBeNull();
  });
});
