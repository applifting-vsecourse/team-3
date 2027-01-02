import { mergeSimilar } from './merge';

type Row = Parameters<typeof mergeSimilar>[0][number] & { id: string };

const joined = (id: string, name: string, over: Partial<Row> = {}): Row => ({
  id,
  type: 'participant_joined',
  targetId: 'e1',
  actorId: name,
  text: `${name} jde na akci „Nohejbal“.`,
  createdAt: new Date('2026-11-21T09:00:00.000Z'),
  ...over,
});
const ids = (rows: Row[]): string[][] =>
  mergeSimilar(rows).map((merged) => merged.rows.map(({ id }) => id));

describe('mergeSimilar (#794)', () => {
  it('sign-ups to one event on one day are one row, the newest first', () => {
    const [row, ...rest] = mergeSimilar([
      joined('n3', 'Martin'),
      joined('n2', 'Jana'),
      joined('n1', 'Petr'),
    ]);
    expect(rest).toEqual([]);
    expect(row.rows.map(({ id }) => id)).toEqual(['n3', 'n2', 'n1']);
    expect(row.name).toBe('Martin');
    expect(row.parts.map(({ text }) => text).join('')).toBe(
      'Martin a další 2 jdou na akci „Nohejbal“.',
    );
  });

  it('something else in between doesn’t split them, the row stands by its newest', () => {
    const other = joined('n2', 'Eva', { targetId: 'e2' });
    expect(ids([joined('n3', 'Martin'), other, joined('n1', 'Petr')])).toEqual([
      ['n3', 'n1'],
      ['n2'],
    ]);
  });

  it('the day is Prague’s: 23:30 and 0:30 are two', () => {
    expect(
      ids([
        joined('n2', 'Martin', {
          createdAt: new Date('2026-11-21T23:30:00.000Z'),
        }),
        joined('n1', 'Petr', {
          createdAt: new Date('2026-11-21T22:30:00.000Z'),
        }),
      ]),
    ).toEqual([['n2'], ['n1']]);
  });

  it('another kind, or other words, are another row', () => {
    const message = (id: string, subject: string): Row =>
      joined(id, 'x', {
        type: 'event_message',
        actorId: null,
        text: `Nová zpráva k akci „Nohejbal“: ${subject}`,
      });
    const left = joined('n1', 'Petr', {
      type: 'participant_left',
      text: 'Petr už na akci „Nohejbal“ nejde.',
    });
    expect(
      ids([
        joined('n5', 'Martin'),
        message('n4', 'Sraz v 18'),
        message('n3', 'Sraz v 19'),
        message('n2', 'Sraz v 18'),
        left,
      ]),
    ).toEqual([['n5'], ['n4', 'n2'], ['n3'], ['n1']]);
  });
});
