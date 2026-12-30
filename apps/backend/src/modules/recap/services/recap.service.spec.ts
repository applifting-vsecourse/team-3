import type { PublicEvent } from '@/modules/event/domain/event';
import type { EventsService } from '@/modules/event/services/events.service';
import type { PersonNameService } from '@/modules/person/services/person-name.service';
import type { PremiumService } from '@/modules/premium/services/premium.service';
import type { RecapEventRecord } from '@/modules/recap/domain/recap';
import type { RecapRepository } from '@/modules/recap/repositories/recap.repository';
import { mock, mockDeep } from 'jest-mock-extended';
import { RecapService } from './recap.service';

const now = new Date('2026-12-30T12:00:00Z');
const home = { lat: 50, lng: 14 };
const person = (id: string) => ({ id, nickname: id, name: `${id} Plné` });
const activity = {
  id: 'a1',
  slug: 'florbal',
  name: 'Florbal',
  category: { slug: 'tymove-sporty', icon: 'ball' },
};
const event = (given: Partial<RecapEventRecord> = {}): RecapEventRecord => ({
  id: 'e1',
  title: 'Florbal',
  startsAt: new Date('2026-11-10T16:00:00Z'),
  endsAt: new Date('2026-11-10T18:00:00Z'),
  minParticipants: 2,
  offAppCount: 0,
  approvedCount: 4,
  activity,
  locality: { id: 'praha', slug: 'praha', name: 'Praha' },
  ...home,
  people: [],
  ...given,
});
const upcoming = (id: string, given: Partial<PublicEvent> = {}) =>
  ({
    id,
    title: id,
    startsAt: new Date('2027-01-05T16:00:00Z'),
    activity: { ...activity, keywords: ['hokejka'] },
    locality: { id: 'praha', slug: 'praha', name: 'Praha' },
    ...home,
    approvalMode: 'open',
    capacity: { missingToMin: 1 },
    ...given,
  }) as PublicEvent;

const setup = ({
  isEnabled = true,
  plan = 'free' as 'free' | 'plus',
  registeredAt = new Date('2026-09-05T10:00:00Z'),
} = {}) => {
  const repository = mock<RecapRepository>();
  repository.findUser.mockResolvedValue({
    registeredAt,
    home,
    interestIds: ['a1'],
  });
  repository.findEvents.mockResolvedValue([]);
  repository.findAlreadyMet.mockResolvedValue(new Set());
  repository.findFriendIds.mockResolvedValue(new Set());
  repository.findFriendsGoing.mockResolvedValue(new Map());
  const events = mock<EventsService>();
  events.getPublicEvents.mockResolvedValue([]);
  events.withViewerRoles.mockImplementation((list) => Promise.resolve(list));
  const names = mock<PersonNameService>();
  names.closeTo.mockImplementation((_viewer, ids) =>
    Promise.resolve(new Set(ids)),
  );
  const premium = mockDeep<PremiumService>({ isEnabled });
  premium.planOf.mockResolvedValue(plan);
  return {
    repository,
    events,
    service: new RecapService(repository, events, names, premium),
  };
};

describe('RecapService', () => {
  it('lists the years only while Plus is sold', async () => {
    const january = new Date('2027-01-05T12:00:00Z');
    await expect(setup().service.periods('me', january)).resolves.toMatchObject(
      { years: ['2026'] },
    );
    await expect(
      setup({ isEnabled: false }).service.periods('me', january),
    ).resolves.toMatchObject({ years: [] });
  });

  it.each(['2026-12', '2026-08', 'nesmysl'])(
    'there is none for %s: running, before me, or no period',
    async (period) => {
      await expect(
        setup().service.recap('me', period, now),
      ).rejects.toMatchObject({ response: { code: 'RECAP_NOT_FOUND' } });
    },
  );

  it('a year is Plus', async () => {
    const january = new Date('2027-01-05T12:00:00Z');
    await expect(
      setup().service.recap('me', '2026', january),
    ).rejects.toMatchObject({
      status: 402,
      response: { code: 'PLUS_REQUIRED' },
    });
    const recap = await setup({ plan: 'plus' }).service.recap(
      'me',
      '2026',
      january,
    );
    expect(recap.byMonth).toHaveLength(12);
  });

  it('counts only what took place and names only my friends', async () => {
    const { repository, service } = setup();
    repository.findEvents.mockResolvedValueOnce([
      event({ people: [person('petr'), person('cizi')] }),
      event({ id: 'e2', approvedCount: 1, people: [] }),
    ]);
    repository.findFriendIds.mockResolvedValue(new Set(['petr']));
    repository.findAlreadyMet.mockResolvedValue(new Set(['petr']));

    const recap = await service.recap('me', '2026-11', now);

    expect(recap.numbers).toEqual({ events: 1, hours: 2, activities: 1 });
    expect(recap.crew).toEqual({
      friends: [
        {
          person: { id: 'petr', nickname: 'petr', fullName: 'petr Plné' },
          together: 1,
        },
      ],
      others: 1,
      newPeople: 1,
    });
    expect(JSON.stringify(recap)).not.toContain('cizi');
  });

  it('what I missed: near and with enough people, the biggest first', async () => {
    const { repository, service } = setup();
    repository.findEvents.mockImplementation((_viewer, where) =>
      Promise.resolve(
        where.visibility === 'public'
          ? [
              event({ id: 'small', approvedCount: 3 }),
              event({ id: 'big', approvedCount: 12 }),
              event({ id: 'far', lng: 14.6 }),
              event({ id: 'unfilled', approvedCount: 1 }),
            ]
          : [],
      ),
    );

    const { missed, persona } = await service.recap('me', '2026-11', now);

    expect(persona).toBe('couch');
    expect(missed.count).toBe(2);
    expect(missed.events.map(({ id, people }) => [id, people])).toEqual([
      ['big', 12],
      ['small', 3],
    ]);
  });

  it('tips skip what I already go to and start where a friend goes', async () => {
    const { repository, events, service } = setup();
    events.getPublicEvents.mockResolvedValue([
      upcoming('mine', { viewerRole: 'approved' }),
      upcoming('soon'),
      upcoming('with-petr'),
    ]);
    repository.findFriendsGoing.mockResolvedValue(
      new Map([['with-petr', [person('petr')]]]),
    );

    const { next } = await service.recap('me', '2026-11', now);

    expect(next.map(({ id }) => id)).toEqual(['with-petr', 'soon']);
    expect(next[0].friends[0].nickname).toBe('petr');
    expect(JSON.stringify(next)).not.toContain('hokejka');
  });

  it('compares with the month before only with Plus, and only when I was here', async () => {
    const free = await setup().service.recap('me', '2026-11', now);
    expect(free.previous).toBeNull();
    const plus = await setup({ plan: 'plus' }).service.recap(
      'me',
      '2026-11',
      now,
    );
    expect(plus.previous).toEqual({ events: 0, hours: null, activities: 0 });
    const fresh = await setup({
      plan: 'plus',
      registeredAt: new Date('2026-11-05T10:00:00Z'),
    }).service.recap('me', '2026-11', now);
    expect(fresh.previous).toBeNull();
    expect(fresh.isNewcomer).toBe(true);
  });
});
