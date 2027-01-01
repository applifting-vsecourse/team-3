import type { RecapNext } from '@/modules/recap/services/recap.service';
import {
  composeRecapEmail,
  composeRecapInApp,
  recapMonthName,
} from './recap-message';

const recap = {
  period: '2026-11',
  isNewcomer: false,
  numbers: { events: 5, hours: 9, activities: 2 },
  crew: { friends: [], others: 3, newPeople: 1 },
  missed: { count: 0, events: [] },
  organizing: null,
  next: [],
};
const tip = {} as RecapNext;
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

  it('in January invites to the year without changing the December link', () => {
    const period = '2026-12';
    expect(composeRecapInApp(period)).toMatchObject({
      targetId: period,
      text: 'Tvůj prosinec v kostce je tady. Projdi si i rok 2026.',
    });
    const message = composeRecapEmail(
      { ...recap, period },
      'https://hobbyhub.test',
    );
    expect(message?.email.paragraphs[1]).toContain('rok 2026 v kostce');
    expect(message?.email.action.url).toContain('/mesic-v-kostce/2026-12');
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
    expect(message?.email.paragraphs[0]).toBe(
      'Gauč tentokrát vyhrál. V okolí se přitom konalo 12 akcí.',
    );
    expect(message?.email.details).toEqual([]);
    expect(composeRecapEmail(nowhere, 'https://hobbyhub.test')).toBeNull();
  });

  it('promises tips only when there are some', () => {
    const message = composeRecapEmail(
      { ...nowhere, missed: { count: 1, events: [] }, next: [tip] },
      'https://hobbyhub.test',
    );
    expect(message?.email.paragraphs[0]).toBe(
      'Gauč tentokrát vyhrál. V okolí se přitom konala 1 akce. Vybrali jsme ti, kam vyrazit teď.',
    );
  });

  it('welcomes a newcomer, never with the couch, and only with somewhere to go', () => {
    const newcomer = {
      ...nowhere,
      isNewcomer: true,
      missed: { count: 12, events: [] },
    };
    const message = composeRecapEmail(
      { ...newcomer, next: [tip] },
      'https://hobbyhub.test',
    );
    expect(message?.email.paragraphs[0]).toContain(
      'Tvůj první měsíc teprve vzniká.',
    );
    expect(composeRecapEmail(newcomer, 'https://hobbyhub.test')).toBeNull();
  });
});
