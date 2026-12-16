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
  friendships.mutualFriendsCounts.mockResolvedValue(new Map());
  repository.sharedEventsCount.mockResolvedValue(0);
  repository.organizingEvents.mockResolvedValue([]);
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

  it('the superadmin sees a reported profile with the full name, any other as anyone (QA-A252)', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('none');

    repository.hasOpenReport.mockResolvedValue(true);
    const reported = await service.getPublicProfile('petra', 'admin', {
      isModerator: true,
    });
    expect(reported.fullName).not.toBeNull();

    repository.hasOpenReport.mockResolvedValue(false);
    const browsed = await service.getPublicProfile('petra', 'admin', {
      isModerator: true,
    });
    expect(browsed.fullName).toBeNull();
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

describe('Pořádá (QA-A013)', () => {
  it('everyone gets what the person organizes, a visitor too, asked with the viewer', async () => {
    const { repository, service } = setup();
    const events = [{ id: 'e1' }] as PublicEvent[];
    repository.organizingEvents.mockResolvedValue(events);

    await expect(
      service.getPublicProfile('petra', null),
    ).resolves.toMatchObject({
      organizingEvents: events,
    });
    expect(repository.organizingEvents).toHaveBeenCalledWith(
      'petra',
      null,
      expect.any(Date),
    );

    await service.getPublicProfile('petra', 'jakub');
    expect(repository.organizingEvents).toHaveBeenLastCalledWith(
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
    // a friend, so the visited events (and the ratings) are shown at all
    friendships.state.mockResolvedValue('friends');
    repository.attendedEvents.mockResolvedValue([]);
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

describe('„Co vás spojuje“ (#608)', () => {
  it('a signed-in viewer gets both counts of someone else', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('none');
    friendships.mutualFriendsCounts.mockResolvedValue(new Map([['petra', 3]]));
    repository.sharedEventsCount.mockResolvedValue(2);

    const view = await service.getPublicProfile('petra', 'viewer');

    expect(view).toMatchObject({ mutualFriendsCount: 3, sharedEventsCount: 2 });
    expect(friendships.mutualFriendsCounts).toHaveBeenCalledWith('viewer', [
      'petra',
    ]);
    expect(repository.sharedEventsCount).toHaveBeenCalledWith(
      'viewer',
      'petra',
      expect.any(Date),
    );
  });

  it('a part below its threshold is null: one friend would name them, no event is none', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('none');
    friendships.mutualFriendsCounts.mockResolvedValue(
      new Map([['petra', null]]),
    );
    repository.sharedEventsCount.mockResolvedValue(0);

    expect(await service.getPublicProfile('petra', 'viewer')).toMatchObject({
      mutualFriendsCount: null,
      sharedEventsCount: null,
    });
  });

  it('a visitor and the person themself are not even asked', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('self');

    expect(await service.getPublicProfile('petra')).toMatchObject({
      mutualFriendsCount: null,
      sharedEventsCount: null,
    });
    expect(await service.getPublicProfile('petra', 'petra')).toMatchObject({
      mutualFriendsCount: null,
      sharedEventsCount: null,
    });
    expect(friendships.mutualFriendsCounts).not.toHaveBeenCalled();
    expect(repository.sharedEventsCount).not.toHaveBeenCalled();
  });
});

describe('ratings as a participant name the events (QA-A165)', () => {
  const rating = {
    id: 'r1',
    stars: 5,
    comment: 'Skvělá nahrávka',
    createdAt: new Date('2026-11-02T10:00:00.000Z'),
    deletedAt: null,
    event: {
      id: 'e1',
      title: 'Volejbal na Letné',
      visibility: 'public',
      status: 'published',
      startsAt: new Date('2026-11-01T16:00:00.000Z'),
      endsAt: new Date('2026-11-01T18:00:00.000Z'),
      organizer: {
        id: 'host',
        name: 'Jana Hostová',
        nickname: 'Jana',
        deletedAt: null,
        blockedAt: null,
      },
    },
  };

  it('whom the visited events are hidden from gets the average, not the events', async () => {
    const { repository, service } = setup();
    repository.details.mockResolvedValue({
      received: [rating],
      personal: [],
      events: [],
    } as never);

    // a visitor, while Petra shows her visited events to friends only
    const profile = await service.getPublicProfile('petra', null);

    expect(profile.participantRatings).toEqual([]);
    expect(profile.participantSummary.count).toBe(1);
    expect(profile.pastEvents).toBeNull();
  });

  it('a friend, who sees the visited events, sees the ratings too', async () => {
    const { repository, friendships, service } = setup();
    friendships.state.mockResolvedValue('friends');
    repository.attendedEvents.mockResolvedValue([]);
    repository.details.mockResolvedValue({
      received: [rating],
      personal: [],
      events: [],
    } as never);

    const profile = await service.getPublicProfile('petra', 'jakub');

    expect(profile.participantRatings.map((r) => r.event.title)).toEqual([
      'Volejbal na Letné',
    ]);
  });
});
