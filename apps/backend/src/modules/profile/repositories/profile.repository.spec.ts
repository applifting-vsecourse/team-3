import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { PROFILE_OVERVIEW_TAKE } from '@/modules/profile/domain/profile';
import { mockDeep } from 'jest-mock-extended';
import { ProfileRepository, toUserUpdate } from './profile.repository';

describe('private profile queries (#178)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new ProfileRepository(prisma);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.participantRating.findMany.mockResolvedValue([]);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.aggregate.mockResolvedValue({
      _sum: { stars: null },
      _count: { _all: 0 },
    } as never);
    prisma.rating.aggregate.mockResolvedValue({
      _sum: { organizerStars: null },
      _count: { _all: 0 },
    } as never);
  });
  it('loads no events: they are in Moje, GET /api/me/events (#367)', async () => {
    const result = await repository.overview('owner');
    expect(prisma.event.findMany).not.toHaveBeenCalled();
    expect(prisma.event.count).not.toHaveBeenCalled();
    expect(prisma.participation.findMany).not.toHaveBeenCalled();
    expect(prisma.participation.count).not.toHaveBeenCalled();
    expect(Object.keys(result).sort()).toEqual([
      'organizerRatings',
      'organizerSummary',
      'participantRatings',
      'participantSummary',
    ]);
  });
  it('scopes received ratings to the owner and excludes moderated ratings/events', async () => {
    const result = await repository.overview('owner');
    expect(prisma.participantRating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          participantId: 'owner',
          deletedAt: null,
          event: { status: 'published' },
        },
      }),
    );
    expect(prisma.rating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: null,
          event: {
            organizerUserId: 'owner',
            groupId: null,
            status: 'published',
          },
        },
      }),
    );
    expect(result.participantSummary).toEqual({ average: null, count: 0 });
    expect(result.organizerSummary).toEqual({ average: null, count: 0 });
  });
  it('projects rating authors without extra account/contact fields', async () => {
    prisma.rating.findMany.mockResolvedValue([
      {
        id: 'rating',
        organizerStars: 4,
        comment: 'Díky za akci.',
        createdAt: new Date(),
        user: {
          id: 'rater',
          name: 'Petr',
          email: 'private@example.com',
          accessToken: 'test-private-token',
        },
        event: { id: 'event', title: 'Volejbal' },
      },
    ] as never);
    prisma.rating.aggregate.mockResolvedValue({
      _sum: { organizerStars: 4 },
      _count: { _all: 1 },
    } as never);
    const result = await repository.overview('owner');
    expect(result.organizerSummary).toEqual({ average: 4, count: 1 });
    expect(result.organizerRatings[0].author).toEqual({
      id: 'rater',
      name: 'Petr',
    });
    expect(JSON.stringify(result)).not.toMatch(
      /private@example|test-private-token/,
    );
  });
  it('a deleted or blocked author is null, no link to a 404 profile (QA-A135)', async () => {
    const author = (
      id: string,
      gone: Partial<Record<'deletedAt' | 'blockedAt', Date>>,
    ) => ({
      id,
      name: id,
      nickname: id,
      deletedAt: null,
      blockedAt: null,
      ...gone,
    });
    prisma.rating.findMany.mockResolvedValue([
      {
        id: 'r1',
        organizerStars: 4,
        comment: null,
        createdAt: new Date(),
        user: author('deleted', { deletedAt: new Date() }),
        event: { id: 'event', title: 'Volejbal' },
      },
      {
        id: 'r2',
        organizerStars: 5,
        comment: null,
        createdAt: new Date(),
        user: author('blocked', { blockedAt: new Date() }),
        event: { id: 'event', title: 'Volejbal' },
      },
      {
        id: 'r3',
        organizerStars: 5,
        comment: null,
        createdAt: new Date(),
        user: author('eva', {}),
        event: { id: 'event', title: 'Volejbal' },
      },
    ] as never);

    const result = await repository.overview('owner');

    expect(result.organizerRatings.map((rating) => rating.author)).toEqual([
      null,
      null,
      { id: 'eva', name: 'eva', nickname: 'eva' },
    ]);
    // a deleted one is named „Smazaný uživatel“ on the page, a blocked one only by the role (review #697)
    expect(
      result.organizerRatings.map((rating) => rating.isAuthorDeleted),
    ).toEqual([true, false, false]);
  });

  it('loads only a slice of the ratings, with the averages of everything (Figma B-05)', async () => {
    prisma.participantRating.aggregate.mockResolvedValue({
      _sum: { stars: 27 },
      _count: { _all: 6 },
    } as never);
    const result = await repository.overview('owner');
    for (const finder of [
      prisma.participantRating.findMany,
      prisma.rating.findMany,
    ])
      for (const [query] of finder.mock.calls)
        expect(query?.take).toBe(PROFILE_OVERVIEW_TAKE);
    expect(PROFILE_OVERVIEW_TAKE).toBe(50);
    // the averages use the same owner-scoped filters as the lists
    expect(prisma.participantRating.aggregate.mock.calls[0][0].where).toEqual(
      prisma.participantRating.findMany.mock.calls[0][0]?.where,
    );
    expect(prisma.rating.aggregate.mock.calls[0][0].where).toEqual(
      prisma.rating.findMany.mock.calls[0][0]?.where,
    );
    expect(result).toMatchObject({
      participantSummary: { average: 4.5, count: 6 },
    });
  });
});

describe('profile photo storage (#64)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new ProfileRepository(prisma);
  const image = {
    contentType: 'image/webp' as const,
    data: new Uint8Array([1, 2, 3]),
    small: new Uint8Array([1]),
  };
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(((
      run: (tx: typeof prisma) => unknown,
    ) => run(prisma)) as never);
    prisma.user.update.mockResolvedValue({} as never);
    prisma.uploadedImage.create.mockResolvedValue({ key: 'new-key' } as never);
  });

  it('stores the photo as an uploaded image and deletes the one it replaces', async () => {
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'old-key',
    } as never);
    await repository.save('owner', { bio: 'Ahoj' }, { photo: image });
    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.uploadedImage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ contentType: 'image/webp', size: 3 }),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'owner', deletedAt: null, blockedAt: null },
        data: { bio: 'Ahoj', photo: { connect: { key: 'new-key' } } },
      }),
    );
    expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
      where: { key: 'old-key' },
    });
  });

  it('removes the photo with null and creates nothing', async () => {
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'old-key',
    } as never);
    await repository.save('owner', {}, { photo: null });
    expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { photo: { disconnect: true } } }),
    );
    expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
      where: { key: 'old-key' },
    });
  });

  it('leaves the photo alone when the save carries none', async () => {
    await repository.save('owner', { bio: 'Ahoj' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
    expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
  });

  it('moves the kept photo to a new key and deletes the old one when asked to (#64)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'old-key',
    } as never);
    prisma.uploadedImage.findUnique.mockResolvedValue({
      contentType: 'image/webp',
      data: new Uint8Array([1]),
      size: 1,
      small: new Uint8Array([1]),
    } as never);
    await repository.save(
      'owner',
      { photoVisibility: 'friends' },
      { rekeyPhoto: true },
    );
    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          photoVisibility: 'friends',
          photo: { connect: { key: 'new-key' } },
        },
      }),
    );
    expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
      where: { key: 'old-key' },
    });
  });

  it('a photo removed meanwhile leaves nothing to move (#64)', async () => {
    prisma.user.findUnique.mockResolvedValue({ photoImageKey: null } as never);
    await repository.save(
      'owner',
      { photoVisibility: 'nobody' },
      { rekeyPhoto: true },
    );
    expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { photoVisibility: 'nobody' } }),
    );
    expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
  });

  it('saves the onboarding photo in the same transaction as the completion', async () => {
    prisma.user.findUnique.mockResolvedValue({ photoImageKey: null } as never);
    await repository.finishOnboarding('owner', {}, image);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ onboardingCompletedAt: null }),
        data: expect.objectContaining({
          photo: { connect: { key: 'new-key' } },
        }),
      }),
    );
    expect(prisma.uploadedImage.delete).not.toHaveBeenCalled();
  });
});

describe('saving a new home (#84)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new ProfileRepository(prisma);
  const expected = {
    homeLocalityChangeDay: '2026-11-23',
    homeLocalityChangeCount: 2,
  };
  beforeEach(() => jest.clearAllMocks());

  it('writes only while the change counter is still the one read', async () => {
    prisma.user.update.mockResolvedValue({} as never);
    await repository.save(
      'owner',
      { homeLocalityChangeCount: 3 },
      { expected },
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'owner',
          deletedAt: null,
          blockedAt: null,
          ...expected,
        },
      }),
    );
  });

  it('another change got there first: null, nothing written past the limit', async () => {
    prisma.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('not found', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(
      repository.save('owner', { homeLocalityChangeCount: 3 }, { expected }),
    ).resolves.toBeNull();
  });
});

describe('toUserUpdate', () => {
  it('connects the home and replaces the interests in one nested update', () => {
    expect(
      toUserUpdate({
        homeLocalityId: 'brno',
        interestIds: ['walking'],
        bio: 'Ahoj',
      }),
    ).toEqual({
      bio: 'Ahoj',
      homeLocality: { connect: { id: 'brno' } },
      interests: {
        deleteMany: {},
        create: [{ activity: { connect: { id: 'walking' } } }],
      },
    });
  });

  it('disconnects a removed home and clears the interests', () => {
    expect(toUserUpdate({ homeLocalityId: null, interestIds: [] })).toEqual({
      homeLocality: { disconnect: true },
      interests: { deleteMany: {}, create: [] },
    });
  });

  it('leaves out what did not come', () => {
    expect(toUserUpdate({ nickname: 'Jana' })).toEqual({ nickname: 'Jana' });
  });
});
