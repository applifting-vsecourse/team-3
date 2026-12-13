import { FriendshipService } from '@/modules/friendship/services/friendship.service';
import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { UserService } from '@/modules/user/services/user.service';
import { mock } from 'jest-mock-extended';
import { PublicUserResponseDto } from './public-user.response.dto';

describe('PublicUserResponseDto, „Co vás spojuje“ (#608)', () => {
  it('carries two numbers only, never the friends or the events themselves', async () => {
    const repository = mock<UserRepository>();
    const friendships = mock<FriendshipService>();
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
    repository.organizingEvents.mockResolvedValue([]);
    friendships.state.mockResolvedValue('none');
    friendships.mutualFriendsCounts.mockResolvedValue(new Map([['petra', 3]]));
    repository.sharedEventsCount.mockResolvedValue(2);
    const service = new UserService(
      repository,
      friendships,
      new PersonNameService(people),
    );

    const response = JSON.parse(
      JSON.stringify(
        PublicUserResponseDto.fromView(
          await service.getPublicProfile('petra', 'viewer'),
        ),
      ),
    ) as Record<string, unknown>;

    // whatever field a later change adds about common ground must stay a bare count
    const common = Object.fromEntries(
      Object.entries(response).filter(([key]) =>
        /mutual|shared|common|friend(?!ship)/i.test(key),
      ),
    );
    expect(common).toEqual({ mutualFriendsCount: 3, sharedEventsCount: 2 });
  });
});
