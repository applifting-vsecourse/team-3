import type { PublicEvent } from '@/modules/event/domain/event';
import { FriendshipService } from '@/modules/friendship/services/friendship.service';
import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { NotFoundException } from '@nestjs/common';
import { mock, type MockProxy } from 'jest-mock-extended';
import { UserService } from './user.service';

const setup = (): {
  repository: MockProxy<UserRepository>;
  friendships: MockProxy<FriendshipService>;
  people: MockProxy<PersonRepository>;
  service: UserService;
} => {
  const repository = mock<UserRepository>();
  const friendships = mock<FriendshipService>();
  // #346: the real rule over a mocked lookup of who is close
  const people = mock<PersonRepository>();
  people.closeAmong.mockResolvedValue(new Set());
  repository.getPublicUser.mockResolvedValue({
    id: 'petra',
    name: 'Petra Nováková',
    nickname: 'Petra N.',
    interests: [],
    bio: null,
    photoImageKey: null,
    photoVisibility: 'everyone',
    bioVisibility: 'everyone',
    pastEventsVisibility: 'friends',
  });
  repository.details.mockResolvedValue({
    received: [],
    personal: [],
    events: [],
  });
  repository.eventsHiddenFrom.mockResolvedValue(new Set());
  return {
    repository,
    friendships,
    people,
    service: new UserService(
      repository,
      friendships,
      new PersonNameService(people),
    ),
  };
};

describe('public profile availability (#179)', () => {
  it('returns the same unavailable result for missing, blocked or deleted profiles before querying private history', async () => {
    const { repository, friendships, service } = setup();
    repository.getPublicUser.mockResolvedValue(null);
    await expect(
      service.getPublicProfile('unavailable', 'viewer'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.details).not.toHaveBeenCalled();
    expect(friendships.state).not.toHaveBeenCalled();
  });
});

describe('public profile and friendship (#307)', () => {
  it('a visitor: no friendship and no Kam jde', async () => {
    const { repository, friendships, service } = setup();

    const profile = await service.getPublicProfile('petra', null);

    expect(profile).toMatchObject({
      nickname: 'Petra N.',
      fullName: null,
      friendship: null,
      upcomingEvents: null,
    });
    expect(friendships.state).not.toHaveBeenCalled();
    expect(repository.friendUpcomingEvents).not.toHaveBeenCalled();
  });

  it.each(['none', 'outgoing', 'incoming', 'self'] as const)(
    'not a friend (%s): the state, but Kam jde is never even asked for',
    async (state) => {
      const { repository, friendships, service } = setup();
      friendships.state.mockResolvedValue(state);

      const profile = await service.getPublicProfile('petra', 'jakub');

      expect(profile).toMatchObject({
        friendship: state,
        upcomingEvents: null,
      });
      expect(friendships.state).toHaveBeenCalledWith('jakub', 'petra');
      expect(repository.friendUpcomingEvents).not.toHaveBeenCalled();
    },
  );

  it('a friend: Kam jde for the viewer, of the person', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('friends');
    const events = [{ id: 'e1' }] as PublicEvent[];
    repository.friendUpcomingEvents.mockResolvedValue(events);

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile).toMatchObject({
      friendship: 'friends',
      upcomingEvents: events,
    });
    expect(repository.friendUpcomingEvents).toHaveBeenCalledWith(
      'petra',
      'jakub',
      expect.any(Date),
    );
  });
});

describe('who sees the photo, bio and visited events (B-014, #64)', () => {
  const hidden = {
    bio: 'Hraju volejbal.',
    photoImageKey: 'photo-key',
    photoVisibility: 'organizers' as const,
    bioVisibility: 'organizers' as const,
    pastEventsVisibility: 'organizers' as const,
  };
  const person = (changes: object = hidden): Record<string, unknown> => ({
    id: 'petra',
    name: 'Petra Nováková',
    nickname: 'Petra N.',
    interests: [],
    ...changes,
  });

  it('a stranger does not see a field set to organizers, and its events are not even loaded', async () => {
    const { repository, friendships, service } = setup();
    repository.getPublicUser.mockResolvedValue(person() as never);
    friendships.state.mockResolvedValue('none');
    repository.isOrganizerFor.mockResolvedValue(false);

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile).toMatchObject({
      nickname: 'Petra N.',
      fullName: null,
      bio: null,
      photoKey: null,
      pastEvents: null,
    });
    expect(repository.isOrganizerFor).toHaveBeenCalledWith('jakub', 'petra');
    expect(repository.attendedEvents).not.toHaveBeenCalled();
  });

  it('a visitor who is not signed in sees the nickname, not the full name or the hidden fields', async () => {
    const { repository, service, people } = setup();
    repository.getPublicUser.mockResolvedValue(person() as never);

    const profile = await service.getPublicProfile('petra', null);

    expect(profile).toMatchObject({
      nickname: 'Petra N.',
      fullName: null,
      bio: null,
    });
    expect(people.closeAmong).not.toHaveBeenCalled();
    expect(repository.isOrganizerFor).not.toHaveBeenCalled();
  });

  it('the organizer of an event the person applied to sees the full name and the fields', async () => {
    const { repository, friendships, service, people } = setup();
    repository.getPublicUser.mockResolvedValue(person() as never);
    people.closeAmong.mockResolvedValue(new Set(['petra']));
    friendships.state.mockResolvedValue('none');
    repository.isOrganizerFor.mockResolvedValue(true);
    repository.attendedEvents.mockResolvedValue([]);

    const profile = await service.getPublicProfile('petra', 'organizer');

    expect(profile).toMatchObject({
      nickname: 'Petra N.',
      fullName: 'Petra Nováková',
      bio: 'Hraju volejbal.',
      photoKey: 'photo-key',
      pastEvents: [],
    });
    // the viewer goes along: a group that blocked them is left out (#63)
    expect(repository.attendedEvents).toHaveBeenCalledWith(
      'petra',
      expect.any(Date),
      'organizer',
    );
  });

  it('a friend sees fields set to friends without the organizer check', async () => {
    const { repository, friendships, service } = setup();
    repository.getPublicUser.mockResolvedValue(
      person({
        ...hidden,
        photoVisibility: 'friends',
        bioVisibility: 'friends',
        pastEventsVisibility: 'friends',
      }) as never,
    );
    friendships.state.mockResolvedValue('friends');
    repository.friendUpcomingEvents.mockResolvedValue([]);
    repository.attendedEvents.mockResolvedValue([]);

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile).toMatchObject({
      bio: 'Hraju volejbal.',
      photoKey: 'photo-key',
      pastEvents: [],
    });
    expect(repository.isOrganizerFor).not.toHaveBeenCalled();
  });

  it('a friend does not see a field set to organizers', async () => {
    const { repository, friendships, service } = setup();
    repository.getPublicUser.mockResolvedValue(person() as never);
    friendships.state.mockResolvedValue('friends');
    repository.friendUpcomingEvents.mockResolvedValue([]);
    repository.isOrganizerFor.mockResolvedValue(false);

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile).toMatchObject({
      bio: null,
      photoKey: null,
      pastEvents: null,
    });
  });
});

describe('a group that blocked the viewer (#63, review #610)', () => {
  const past = new Date('2026-11-01T17:00:00.000Z');
  const rating = (
    id: string,
    eventId: string,
    stars: number,
  ): Record<string, unknown> => ({
    id,
    stars,
    comment: null,
    createdAt: past,
    deletedAt: null,
    event: {
      id: eventId,
      title: `Akce ${eventId}`,
      visibility: 'public',
      status: 'published',
      startsAt: past,
      endsAt: null,
      organizer: {
        id: 'tomas',
        name: 'Tomáš',
        deletedAt: null,
        blockedAt: null,
      },
    },
  });

  it('its events are not listed among the ratings, the average still counts them', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('none');
    // the list is for whom the person shows their visited events to (#594, BE-3)
    repository.getPublicUser.mockResolvedValue({
      id: 'petra',
      name: 'Petra Nováková',
      nickname: 'Petra N.',
      interests: [],
      bio: null,
      photoImageKey: null,
      photoVisibility: 'everyone',
      bioVisibility: 'everyone',
      pastEventsVisibility: 'everyone',
    });
    repository.details.mockResolvedValue({
      received: [rating('r1', 'e-blocked', 1), rating('r2', 'e-other', 5)],
      personal: [],
      events: [],
    } as never);
    repository.eventsHiddenFrom.mockResolvedValue(new Set(['e-blocked']));

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(repository.eventsHiddenFrom).toHaveBeenCalledWith('jakub', [
      'e-blocked',
      'e-other',
    ]);
    expect(profile.participantRatings.map((r) => r.event.id)).toEqual([
      'e-other',
    ]);
    expect(profile.participantSummary).toMatchObject({ count: 2 });
  });

  it('a visitor: nothing to look up', async () => {
    const { repository, service } = setup();

    await service.getPublicProfile('petra', null);

    expect(repository.eventsHiddenFrom).not.toHaveBeenCalled();
  });
});

describe('the ratings from organizers follow „Navštívené akce“ (#594, BE-3)', () => {
  const past = new Date('2026-11-01T17:00:00.000Z');
  const received = (id: string, eventId: string, stars: number): object => ({
    id,
    stars,
    comment: 'Skvělá spoluhráčka.',
    createdAt: past,
    deletedAt: null,
    event: {
      id: eventId,
      title: `Akce ${eventId}`,
      visibility: 'public',
      status: 'published',
      startsAt: past,
      endsAt: null,
      organizer: {
        id: 'tomas',
        name: 'Tomáš',
        deletedAt: null,
        blockedAt: null,
      },
    },
  });
  const setupFor = (
    pastEventsVisibility: 'everyone' | 'friends' | 'organizers' | 'nobody',
  ): ReturnType<typeof setup> => {
    const context = setup();
    context.repository.getPublicUser.mockResolvedValue({
      id: 'petra',
      name: 'Petra Nováková',
      nickname: 'Petra N.',
      interests: [],
      bio: null,
      photoImageKey: null,
      photoVisibility: 'everyone',
      bioVisibility: 'everyone',
      pastEventsVisibility,
    });
    context.repository.details.mockResolvedValue({
      received: [received('r1', 'e1', 5), received('r2', 'e2', 3)],
      personal: [],
      events: [],
    } as never);
    context.repository.isOrganizerFor.mockResolvedValue(false);
    return context;
  };

  it.each(['friends', 'organizers', 'nobody'] as const)(
    'set to %s, a stranger gets no list of the events, only the average of every rating',
    async (visibility) => {
      const { repository, friendships, service } = setupFor(visibility);
      friendships.state.mockResolvedValue('none');

      const profile = await service.getPublicProfile('petra', 'jakub');

      expect(profile.participantRatings).toEqual([]);
      expect(profile.participantSummary).toMatchObject({
        count: 2,
        average: 4,
      });
      // nothing to hide from them: not even asked
      expect(repository.eventsHiddenFrom).not.toHaveBeenCalled();
    },
  );

  it('a visitor who is not signed in gets none of the list for „friends“ either', async () => {
    const { service } = setupFor('friends');

    const profile = await service.getPublicProfile('petra', null);

    expect(profile.participantRatings).toEqual([]);
    expect(profile.participantSummary).toMatchObject({ count: 2 });
  });

  it('a friend sees the list when the person shows visited events to friends', async () => {
    const { friendships, service } = setupFor('friends');
    friendships.state.mockResolvedValue('friends');

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile.participantRatings.map((rating) => rating.event.id)).toEqual(
      ['e1', 'e2'],
    );
  });

  it('everyone sees it when the person shows visited events to everyone', async () => {
    const { friendships, service } = setupFor('everyone');
    friendships.state.mockResolvedValue('none');

    const profile = await service.getPublicProfile('petra', null);

    expect(profile.participantRatings).toHaveLength(2);
  });

  it('the person sees their own, whatever they set', async () => {
    const { friendships, service } = setupFor('nobody');
    friendships.state.mockResolvedValue('self');

    const profile = await service.getPublicProfile('petra', 'petra');

    expect(profile.participantRatings).toHaveLength(2);
  });
});

describe('the full name on the public profile (#346)', () => {
  it('the person sees their own full name without asking who is close', async () => {
    const { friendships, service, people } = setup();
    friendships.state.mockResolvedValue('self');

    const profile = await service.getPublicProfile('petra', 'petra');

    expect(profile).toMatchObject({
      nickname: 'Petra N.',
      fullName: 'Petra Nováková',
    });
    expect(people.closeAmong).not.toHaveBeenCalled();
  });

  it('asks once about the person and the organizers who rated them', async () => {
    const { repository, friendships, service, people } = setup();
    friendships.state.mockResolvedValue('friends');
    repository.details.mockResolvedValue({
      received: [
        {
          event: { organizer: { id: 'host' } },
        },
      ],
      personal: [],
      events: [],
    } as never);

    await service.getPublicProfile('petra', 'jakub').catch(() => undefined);

    expect(people.closeAmong).toHaveBeenCalledTimes(1);
    expect(people.closeAmong).toHaveBeenCalledWith('jakub', ['petra', 'host']);
  });
});
