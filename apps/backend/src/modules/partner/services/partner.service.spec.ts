import type { FriendRequestLimit } from '@/modules/friendship/domain/request-limit';
import { FriendshipService } from '@/modules/friendship/services/friendship.service';
import {
  decodePartnerCursor,
  type PartnerCandidateRecord,
} from '@/modules/partner/domain/partner-suggestions';
import {
  PartnerRepository,
  type PartnerViewerRecord,
} from '@/modules/partner/repositories/partner.repository';
import { HttpException, HttpStatus } from '@nestjs/common';
import { mock, type MockProxy } from 'jest-mock-extended';
import { PartnerService } from './partner.service';

const PRAHA = { lat: 50.0875, lng: 14.4214 };
const VOLLEYBALL = { id: 'a-volejbal', name: 'Volejbal', slug: 'volejbal' };
const now = new Date('2026-11-23T11:00:00.000Z');

const viewer = (
  changes: Partial<PartnerViewerRecord> = {},
): PartnerViewerRecord => ({
  home: PRAHA,
  interestIds: [VOLLEYBALL.id],
  hasOnboarded: true,
  isDiscoverable: true,
  ...changes,
});

const limit = (left: number): FriendRequestLimit => ({
  left,
  perDay: 20,
  resetsAt: '2026-11-23T23:00:00.000Z',
  plan: 'free',
});

const setup = (): {
  repository: MockProxy<PartnerRepository>;
  friendships: MockProxy<FriendshipService>;
  service: PartnerService;
} => {
  const repository = mock<PartnerRepository>();
  repository.viewer.mockResolvedValue(viewer());
  repository.candidates.mockResolvedValue([]);
  repository.sharedEventCounts.mockResolvedValue(new Map());
  repository.isAvailable.mockResolvedValue(true);
  repository.homeState.mockResolvedValue({
    visitedAt: null,
    hiddenUntil: null,
    friendsCount: 0,
  });
  const friendships = mock<FriendshipService>();
  friendships.request.mockResolvedValue('outgoing');
  friendships.requestLimit.mockResolvedValue(limit(20));
  friendships.mutualFriendsCounts.mockResolvedValue(new Map());
  return {
    repository,
    friendships,
    service: new PartnerService(repository, friendships),
  };
};

const code = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'resolved',
    (error: { getResponse: () => { code: string } }) =>
      error.getResponse().code,
  );

const candidate = (id: string): PartnerCandidateRecord => ({
  id,
  nickname: id,
  photoImageKey: null,
  photoVisibility: 'everyone',
  homeLocality: PRAHA,
  interests: [{ activity: VOLLEYBALL }],
  sentFriendRequests: [],
});

describe('PartnerService.suggestions (#84)', () => {
  it('ranks the candidates of the radius and pages them', async () => {
    const { repository, service } = setup();
    repository.candidates.mockResolvedValue(
      Array.from({ length: 25 }, (_, index) =>
        candidate(`p${String(index).padStart(2, '0')}`),
      ),
    );

    const first = await service.suggestions('me', 10, undefined, now);

    expect(first.items).toHaveLength(20);
    expect(first).toMatchObject({
      radiusKm: 10,
      missing: [],
      hidden: false,
      limit: limit(20),
    });
    expect(decodePartnerCursor(first.nextCursor ?? '')?.id).toBe('p19');
    expect(repository.candidates.mock.calls[0][0]).toBe('me');
    expect(repository.candidates.mock.calls[0][1]).toMatchObject({
      id: { not: 'me' },
    });

    const second = await service.suggestions(
      'me',
      10,
      first.nextCursor ?? undefined,
      now,
    );
    expect(second.items.map(({ id }) => id)).toEqual([
      'p20',
      'p21',
      'p22',
      'p23',
      'p24',
    ]);
    expect(second.nextCursor).toBeNull();
  });

  it('says where today’s limit stands, from the friendship module (#473)', async () => {
    const { friendships, service } = setup();
    friendships.requestLimit.mockResolvedValue(limit(5));

    const page = await service.suggestions('me', 10, undefined, now);

    expect(page.limit).toEqual(limit(5));
    expect(friendships.requestLimit).toHaveBeenCalledWith('me', now, 'deck');
  });

  it('gives the page’s cards their mutual friends, null where the module says so (#473)', async () => {
    const { repository, friendships, service } = setup();
    repository.candidates.mockResolvedValue([candidate('p1'), candidate('p2')]);
    friendships.mutualFriendsCounts.mockResolvedValue(
      new Map([
        ['p1', 3],
        ['p2', null],
      ]),
    );

    const page = await service.suggestions('me', 10, undefined, now);

    expect(friendships.mutualFriendsCounts).toHaveBeenCalledWith('me', [
      'p1',
      'p2',
    ]);
    expect(
      page.items.map(({ id, mutualFriendsCount }) => [id, mutualFriendsCount]),
    ).toEqual([
      ['p1', 3],
      ['p2', null],
    ]);
  });

  it('counts the shared events of the whole rectangle in one query and ranks by them first (PO 29. 11.)', async () => {
    const { repository, service } = setup();
    repository.candidates.mockResolvedValue(
      Array.from({ length: 25 }, (_, index) =>
        candidate(`p${String(index).padStart(2, '0')}`),
      ),
    );
    // p24 would be on the second page by id; two events together put it on top
    repository.sharedEventCounts.mockResolvedValue(
      new Map([
        ['p24', 2],
        ['p10', 1],
      ]),
    );

    const page = await service.suggestions('me', 10, undefined, now);

    // one query for all 25, not one per card nor one per page
    expect(repository.sharedEventCounts).toHaveBeenCalledTimes(1);
    expect(repository.sharedEventCounts).toHaveBeenCalledWith(
      'me',
      expect.arrayContaining(['p00', 'p24']),
      now,
    );
    expect(repository.sharedEventCounts.mock.calls[0][1]).toHaveLength(25);
    expect(
      page.items
        .slice(0, 3)
        .map(({ id, sharedEventsCount }) => [id, sharedEventsCount]),
    ).toEqual([
      ['p24', 2],
      ['p10', 1],
      ['p00', 0],
    ]);
    expect(page.items).toHaveLength(20);
  });

  it('nobody in the radius: an empty deck, the count isn’t asked for at all', async () => {
    const { repository, service } = setup();

    const page = await service.suggestions('me', 10, undefined, now);

    expect(page).toMatchObject({ items: [], nextCursor: null, hidden: false });
    // the repository answers an empty list without a query; the service still asks once
    expect(repository.sharedEventCounts).toHaveBeenCalledWith('me', [], now);
  });

  it('without a finished onboarding, a home locality or interests says what is missing and suggests nobody', async () => {
    const { repository, service } = setup();
    repository.viewer.mockResolvedValue(
      viewer({ hasOnboarded: false, home: null, interestIds: [] }),
    );

    const page = await service.suggestions('me', 25, undefined, now);

    expect(page).toMatchObject({
      items: [],
      nextCursor: null,
      missing: ['onboarding', 'locality', 'interests'],
    });
    expect(repository.candidates).not.toHaveBeenCalled();
    expect(repository.sharedEventCounts).not.toHaveBeenCalled();
  });

  it('hidden from the deck: sees nobody either, as Bumble’s Snooze', async () => {
    const { repository, service } = setup();
    repository.viewer.mockResolvedValue(viewer({ isDiscoverable: false }));

    const page = await service.suggestions('me', 25, undefined, now);

    expect(page).toMatchObject({ items: [], hidden: true, missing: [] });
    expect(repository.candidates).not.toHaveBeenCalled();
    expect(repository.sharedEventCounts).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<PartnerViewerRecord>, string[]]>([
    ['only interests are missing', { interestIds: [] }, ['interests']],
    ['only the home is missing', { home: null }, ['locality']],
  ])(
    '%s: says so and suggests nobody, the visibility still told',
    async (_label, changes, missing) => {
      const { repository, service } = setup();
      repository.viewer.mockResolvedValue(viewer(changes));

      const page = await service.suggestions('me', 10, undefined, now);

      expect(page).toMatchObject({ items: [], missing, hidden: false });
      expect(repository.candidates).not.toHaveBeenCalled();
      expect(repository.sharedEventCounts).not.toHaveBeenCalled();
    },
  );

  it('refuses a cursor it did not give out', async () => {
    const { repository, service } = setup();

    await expect(
      code(service.suggestions('me', 25, 'nonsense', now)),
    ).resolves.toBe('INVALID_CURSOR');
    expect(repository.viewer).not.toHaveBeenCalled();
  });

  it('a gone account gets USER_NOT_FOUND', async () => {
    const { repository, service } = setup();
    repository.viewer.mockResolvedValue(null);

    await expect(
      code(service.suggestions('me', 25, undefined, now)),
    ).resolves.toBe('USER_NOT_FOUND');
  });
});

describe('PartnerService.request („Přidat“, #84)', () => {
  it('is the friendship request (with its notification) and says what is left of today', async () => {
    const { friendships, service } = setup();
    friendships.requestLimit.mockResolvedValue(limit(15));

    await expect(service.request('me', 'other', now)).resolves.toEqual({
      state: 'outgoing',
      limit: limit(15),
    });
    expect(friendships.request).toHaveBeenCalledWith('me', 'other', now, {
      source: 'deck',
    });
  });

  it('their request waiting for me is accepted: the match', async () => {
    const { friendships, service } = setup();
    friendships.request.mockResolvedValue('friends');

    await expect(service.request('me', 'other', now)).resolves.toMatchObject({
      state: 'friends',
    });
  });

  it('„Přijmout“ passes its intent on, so a request withdrawn meanwhile isn’t sent anew', async () => {
    const { friendships, service } = setup();
    friendships.request.mockResolvedValue('friends');

    await service.request('me', 'other', now, 'accept');

    expect(friendships.request).toHaveBeenCalledWith('me', 'other', now, {
      source: 'deck',
      intent: 'accept',
    });
  });

  it('the friendship module’s daily limit passes through as it is', async () => {
    const { friendships, service } = setup();
    friendships.request.mockRejectedValue(
      new HttpException(
        { code: 'FRIEND_REQUEST_DAILY_LIMIT' },
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );

    await expect(code(service.request('me', 'other', now))).resolves.toBe(
      'FRIEND_REQUEST_DAILY_LIMIT',
    );
  });
});

describe('PartnerService.skip and unskip („Teď ne“, „Vrátit“, #84)', () => {
  it('remembers the skip', async () => {
    const { repository, service } = setup();

    await service.skip('me', 'other', now);

    expect(repository.skip).toHaveBeenCalledWith('me', 'other', now);
  });

  it('not oneself', async () => {
    const { repository, service } = setup();

    await expect(code(service.skip('me', 'me', now))).resolves.toBe('SELF');
    await expect(code(service.unskip('me', 'me'))).resolves.toBe('SELF');
    expect(repository.skip).not.toHaveBeenCalled();
    expect(repository.unskip).not.toHaveBeenCalled();
  });

  it('not a blocked, deleted or unknown account', async () => {
    const { repository, service } = setup();
    repository.isAvailable.mockResolvedValue(false);

    await expect(code(service.skip('me', 'gone', now))).resolves.toBe(
      'USER_NOT_FOUND',
    );
    expect(repository.skip).not.toHaveBeenCalled();
  });

  it('Vrátit forgets the skip', async () => {
    const { repository, service } = setup();

    await service.unskip('me', 'other');

    expect(repository.unskip).toHaveBeenCalledWith('me', 'other');
  });
});

describe('PartnerService home preview („Parťáci v okolí“, #474)', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('shows the first three of the 10 km deck', async () => {
    const { repository, service } = setup();
    repository.candidates.mockResolvedValue(
      ['p1', 'p2', 'p3', 'p4'].map(candidate),
    );

    const preview = await service.homePreview('me', now);

    expect(preview.isShown).toBe(true);
    expect(preview.items.map(({ id }) => id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('with two people nearby it isn’t shown', async () => {
    const { repository, service } = setup();
    repository.candidates.mockResolvedValue(['p1', 'p2'].map(candidate));

    await expect(service.homePreview('me', now)).resolves.toEqual({
      isShown: false,
      items: [],
    });
  });

  it('a profile without a locality, or hidden from the deck, gets no block', async () => {
    const { repository, service } = setup();
    repository.viewer.mockResolvedValue(viewer({ home: null }));
    await expect(service.homePreview('me', now)).resolves.toMatchObject({
      isShown: false,
    });
    repository.viewer.mockResolvedValue(viewer({ isDiscoverable: false }));
    await expect(service.homePreview('me', now)).resolves.toMatchObject({
      isShown: false,
    });
  });

  it('within 7 days of a visit, under Skrýt or with 10 friends: not shown and no deck is built', async () => {
    const { repository, service } = setup();
    for (const state of [
      {
        visitedAt: new Date(now.getTime() - 3 * DAY),
        hiddenUntil: null,
        friendsCount: 0,
      },
      {
        visitedAt: null,
        hiddenUntil: new Date(now.getTime() + DAY),
        friendsCount: 0,
      },
      { visitedAt: null, hiddenUntil: null, friendsCount: 10 },
    ]) {
      repository.homeState.mockResolvedValue(state);
      await expect(service.homePreview('me', now)).resolves.toEqual({
        isShown: false,
        items: [],
      });
    }
    expect(repository.viewer).not.toHaveBeenCalled();
  });

  it('a gone account gets USER_NOT_FOUND', async () => {
    const { repository, service } = setup();
    repository.homeState.mockResolvedValue(null);

    await expect(code(service.homePreview('me', now))).resolves.toBe(
      'USER_NOT_FOUND',
    );
  });

  it('a visit is stored now, Skrýt for 30 days', async () => {
    const { repository, service } = setup();

    await service.recordVisit('me', now);
    await service.hideHome('me', now);

    expect(repository.recordVisit).toHaveBeenCalledWith('me', now);
    expect(repository.hideHome).toHaveBeenCalledWith(
      'me',
      new Date(now.getTime() + 30 * DAY),
    );
  });
});
