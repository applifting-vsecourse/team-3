import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import type { ProfileRow } from '@/modules/profile/domain/profile';
import { ProfileRepository } from '@/modules/profile/repositories/profile.repository';
import { nameProblem, nicknameProblem } from '@/shared/auth/domain/name-policy';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { ProfileService } from './profile.service';

const row = (): ProfileRow => ({
  id: 'owner',
  name: 'Jana Nová',
  firstName: 'Jana',
  lastName: 'Nová',
  nickname: 'Jana N.',
  email: 'jana@example.com',
  emailVerified: true,
  bio: null,
  photoImageKey: null,
  photoVisibility: 'everyone',
  bioVisibility: 'everyone',
  pastEventsVisibility: 'friends',
  blockedAt: null,
  deletedAt: null,
  partnerDiscoverable: true,
  homeLocalityChangeDay: null,
  homeLocalityChangeCount: 0,
  homeLocality: null,
  interests: [],
  accounts: [],
});

describe('ProfileService.finishOnboarding (#296)', () => {
  const repository = mock<ProfileRepository>();
  const service = new ProfileService(repository, mock<PersonNameService>());
  const onboardingCompletedAt = new Date('2026-11-21T12:00:00Z');
  const localPreferences = {
    homeLocalityId: 'brno',
    interestIds: ['walking', 'running', 'games'],
  };
  const saved = {
    onboardingCompletedAt,
    nickname: 'Jana N.',
    homeLocality: { slug: 'brno' },
    _count: { interests: 3 },
  };
  const nestedPreferences = {
    homeLocality: { connect: { id: 'brno' } },
    interests: {
      deleteMany: {},
      create: [
        { activity: { connect: { id: 'walking' } } },
        { activity: { connect: { id: 'running' } } },
        { activity: { connect: { id: 'games' } } },
      ],
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    repository.localityExists.mockResolvedValue(true);
    repository.interestsExist.mockResolvedValue(true);
    repository.finishOnboarding.mockResolvedValue(saved);
  });

  it('trims and saves the optional nickname with the profile fields in one request (#346)', async () => {
    const nickname = '  Péťa_92  ';
    const savedNickname = 'Péťa_92';
    repository.finishOnboarding.mockResolvedValue({
      ...saved,
      nickname: savedNickname,
    });

    await expect(
      service.finishOnboarding('owner', {
        ...localPreferences,
        nickname,
        bio: '  Hledám partu na výlety.  ',
      }),
    ).resolves.toEqual({
      onboardingCompletedAt,
      localitySlug: 'brno',
      hasInterests: true,
      nickname: savedNickname,
    });

    expect(repository.finishOnboarding).toHaveBeenCalledTimes(1);
    expect(repository.finishOnboarding).toHaveBeenCalledWith('owner', {
      ...nestedPreferences,
      nickname: savedNickname,
      bio: 'Hledám partu na výlety.',
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it.each([
    'Jana <3',
    '🙂',
    'A',
    'x'.repeat(31),
    '',
    '   ',
    'Jana\tNová',
    '92',
  ])(
    'applies the shared nickname rules before writing (%j)',
    async (nickname) => {
      const problem = nicknameProblem(nickname);
      expect(problem).not.toBeNull();
      await expect(
        service.finishOnboarding('owner', {
          ...localPreferences,
          nickname,
        }),
      ).rejects.toMatchObject({
        response: { code: 'INVALID_NICKNAME', message: problem },
      });
      expect(repository.finishOnboarding).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: 'omitted optional fields', fields: {} },
    {
      label: 'an explicit null bio from JSON',
      fields: { bio: null },
    },
    { label: 'empty bio', fields: { bio: '' } },
    { label: 'whitespace-only bio', fields: { bio: '  \n\t ' } },
  ])(
    'leaves the existing nickname and bio intact with $label',
    async ({ fields }) => {
      const input = {
        ...localPreferences,
        ...fields,
      };

      await expect(
        service.finishOnboarding('owner', input),
      ).resolves.toMatchObject({
        nickname: saved.nickname,
      });
      expect(repository.finishOnboarding).toHaveBeenCalledWith(
        'owner',
        nestedPreferences,
      );
    },
  );

  it.each([true, false])(
    'saves the wizard’s Ukazovat mě v Najdi parťáka (%s) with the preferences, in the same write (PO 29. 11.)',
    async (partnerDiscoverable) => {
      await service.finishOnboarding('owner', {
        ...localPreferences,
        partnerDiscoverable,
      });
      expect(repository.finishOnboarding).toHaveBeenCalledTimes(1);
      expect(repository.finishOnboarding).toHaveBeenCalledWith('owner', {
        ...nestedPreferences,
        partnerDiscoverable,
      });
    },
  );

  it('leaves Ukazovat mě as the profile has it when the wizard doesn’t send it', async () => {
    await service.finishOnboarding('owner', localPreferences);
    expect(repository.finishOnboarding.mock.calls[0]?.[1]).not.toHaveProperty(
      'partnerDiscoverable',
    );
  });

  it('saves Ukazovat mě with the „Představ se partě“ details, bio and visibility (#64)', async () => {
    await service.finishOnboarding('owner', {
      ...localPreferences,
      bio: 'Hledám partu.',
      photoVisibility: 'friends',
      partnerDiscoverable: false,
    });
    expect(repository.finishOnboarding).toHaveBeenCalledTimes(1);
    expect(repository.finishOnboarding).toHaveBeenCalledWith('owner', {
      ...nestedPreferences,
      bio: 'Hledám partu.',
      photoVisibility: 'friends',
      partnerDiscoverable: false,
    });
  });

  it('returns the previously saved values if the write had already completed', async () => {
    await expect(
      service.finishOnboarding('owner', {
        homeLocalityId: 'plzen',
        interestIds: ['swimming', 'tennis', 'joga'],
        nickname: 'Hana',
      }),
    ).resolves.toEqual({
      onboardingCompletedAt,
      localitySlug: 'brno',
      hasInterests: true,
      nickname: 'Jana N.',
    });
  });

  it('marks a skip without rewriting any preferences or validating a catalog', async () => {
    repository.finishOnboarding.mockResolvedValue({
      ...saved,
      homeLocality: null,
      _count: { interests: 0 },
    });

    await expect(service.finishOnboarding('owner')).resolves.toEqual({
      onboardingCompletedAt,
      localitySlug: null,
      hasInterests: false,
      nickname: 'Jana N.',
    });
    expect(repository.finishOnboarding).toHaveBeenCalledWith('owner', {});
    expect(repository.localityExists).not.toHaveBeenCalled();
    expect(repository.interestsExist).not.toHaveBeenCalled();
  });

  it('preserves earlier preferences and the finish time when a completed account skips', async () => {
    await expect(service.finishOnboarding('owner')).resolves.toEqual({
      onboardingCompletedAt,
      localitySlug: 'brno',
      hasInterests: true,
      nickname: 'Jana N.',
    });
    expect(repository.finishOnboarding).toHaveBeenCalledWith('owner', {});
  });

  it.each([
    { label: 'missing account', value: null },
    {
      label: 'missing completion marker',
      value: { ...saved, onboardingCompletedAt: null },
    },
  ])(
    'denies a finish when the repository returns $label',
    async ({ value }) => {
      repository.finishOnboarding.mockResolvedValue(value);

      await expect(
        service.finishOnboarding('owner', localPreferences),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );

  it('rejects an unknown locality without attempting to finish', async () => {
    repository.localityExists.mockResolvedValue(false);

    await expect(
      service.finishOnboarding('owner', localPreferences),
    ).rejects.toMatchObject({
      response: { code: 'UNKNOWN_LOCALITY' },
    });
    expect(repository.finishOnboarding).not.toHaveBeenCalled();
    expect(repository.interestsExist).not.toHaveBeenCalled();
  });

  it('rejects an unknown activity without replacing interests or completing onboarding', async () => {
    repository.interestsExist.mockResolvedValue(false);

    await expect(
      service.finishOnboarding('owner', localPreferences),
    ).rejects.toMatchObject({
      response: { code: 'UNKNOWN_ACTIVITY' },
    });
    expect(repository.finishOnboarding).not.toHaveBeenCalled();
  });
});

describe('ProfileService (#178)', () => {
  const repository = mock<ProfileRepository>();
  const service = new ProfileService(repository, mock<PersonNameService>());
  beforeEach(() => {
    jest.clearAllMocks();
    repository.get.mockResolvedValue(row());
    repository.save.mockResolvedValue(row());
    repository.localityExists.mockResolvedValue(true);
    repository.interestsExist.mockResolvedValue(true);
  });

  // #64: the step shows who will see it, so the owner's choice is saved as made
  it('saves the optional bio with the visibility picked in the first step', async () => {
    const onboardingCompletedAt = new Date('2026-11-21T12:00:00Z');
    repository.finishOnboarding.mockResolvedValue({
      onboardingCompletedAt,
      nickname: 'Jana N.',
      homeLocality: { slug: 'brno' },
      _count: { interests: 3 },
    });

    await service.finishOnboarding('owner', {
      homeLocalityId: 'brno',
      interestIds: ['walking', 'running', 'games'],
      bio: '  Hledám partu na výlety.  ',
      bioVisibility: 'organizers',
    });

    expect(repository.finishOnboarding).toHaveBeenCalledWith(
      'owner',
      expect.objectContaining({
        bio: 'Hledám partu na výlety.',
        bioVisibility: 'organizers',
      }),
    );
  });

  it('never updates omitted fields and uses only the session owner ID', async () => {
    await service.update('owner', { nickname: '  Janča  ' });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      nickname: 'Janča',
      updatedAt: expect.any(Date),
    });
    expect(repository.get).toHaveBeenCalledWith('owner');
  });
  // #346: name is the full name, always the first name and surname as saved
  it('makes the full name again from a changed first name and the saved surname', async () => {
    await service.update('owner', { firstName: ' Anna Marie ' });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      firstName: 'Anna Marie',
      name: 'Anna Marie Nová',
      updatedAt: expect.any(Date),
    });
  });
  it('makes the full name again from a changed surname and the saved first name', async () => {
    await service.update('owner', { lastName: 'Nováková ' });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      lastName: 'Nováková',
      name: 'Jana Nováková',
      updatedAt: expect.any(Date),
    });
  });
  it('saves all three together', async () => {
    await service.update('owner', {
      firstName: 'Petra',
      lastName: 'Malá',
      nickname: 'Péťa',
    });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      firstName: 'Petra',
      lastName: 'Malá',
      name: 'Petra Malá',
      nickname: 'Péťa',
      updatedAt: expect.any(Date),
    });
  });
  it('switches „Ukazovat mě v Najdi parťáka“ alone (#84)', async () => {
    await service.update('owner', { partnerDiscoverable: false });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      partnerDiscoverable: false,
      updatedAt: expect.any(Date),
    });
  });
  it('Ukazovat mě is a value, not a toggle: the same request twice ends the same (#555)', async () => {
    await service.update('owner', { partnerDiscoverable: false });
    await service.update('owner', { partnerDiscoverable: false });
    expect(repository.save).toHaveBeenCalledTimes(2);
    for (const [, data] of repository.save.mock.calls) {
      expect(data).toMatchObject({ partnerDiscoverable: false });
    }
  });
  it('clears the locality and replaces interests in one nested update', async () => {
    await service.update('owner', { homeLocalityId: null, interestIds: [] });
    expect(repository.save).toHaveBeenCalledWith('owner', {
      homeLocality: { disconnect: true },
      interests: { deleteMany: {}, create: [] },
      updatedAt: expect.any(Date),
    });
  });
  it.each(['Jana 123', '🙂', 'x'.repeat(61), '', '   '])(
    'rejects invalid first names and surnames before persistence (%s)',
    async (name) => {
      await expect(
        service.update('owner', { firstName: name }),
      ).rejects.toMatchObject({
        response: { code: 'INVALID_NAME', message: nameProblem(name) },
      });
      await expect(
        service.update('owner', { lastName: name }),
      ).rejects.toMatchObject({
        response: {
          code: 'INVALID_LAST_NAME',
          message: nameProblem(name, 'lastName'),
        },
      });
      expect(repository.save).not.toHaveBeenCalled();
    },
  );
  it.each(['Jana <3', 'A', 'x'.repeat(31), '   ', '92'])(
    'rejects invalid nicknames before persistence (%s)',
    async (nickname) => {
      await expect(service.update('owner', { nickname })).rejects.toMatchObject(
        { response: { code: 'INVALID_NICKNAME' } },
      );
      expect(repository.save).not.toHaveBeenCalled();
    },
  );
  it('counts a new home in the Prague day (#84)', async () => {
    const now = new Date('2026-11-23T10:00:00.000Z');
    await service.update('owner', { homeLocalityId: 'brno' }, undefined, now);
    expect(repository.save).toHaveBeenCalledWith(
      'owner',
      expect.objectContaining({
        homeLocality: { connect: { id: 'brno' } },
        homeLocalityChangeDay: '2026-11-23',
        homeLocalityChangeCount: 1,
      }),
      // written only while the counter is still the one read (two requests at once)
      { expected: { homeLocalityChangeDay: null, homeLocalityChangeCount: 0 } },
    );
  });
  it('a change of home that lost the race to another one is refused, not counted past the limit (#84)', async () => {
    repository.save.mockResolvedValue(null);
    const error = await service
      .update('owner', { homeLocalityId: 'brno' })
      .catch((caught: unknown) => caught);
    expect((error as { getStatus: () => number }).getStatus()).toBe(409);
  });
  it('refuses a fourth new home the same day, so the distance bands can’t be probed (#84)', async () => {
    const now = new Date('2026-11-23T10:00:00.000Z');
    repository.get.mockResolvedValue({
      ...row(),
      homeLocalityChangeDay: '2026-11-23',
      homeLocalityChangeCount: 3,
    });
    const error = await service
      .update('owner', { homeLocalityId: 'brno' }, undefined, now)
      .catch((caught: unknown) => caught);
    expect((error as { getStatus: () => number }).getStatus()).toBe(429);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('the same home again, or other fields, isn’t a change (#84)', async () => {
    const now = new Date('2026-11-23T10:00:00.000Z');
    repository.get.mockResolvedValue({
      ...row(),
      homeLocality: {
        id: 'brno',
        name: 'Brno',
        slug: 'brno',
        parentId: null,
        lat: 49.2,
        lng: 16.6,
      },
      homeLocalityChangeDay: '2026-11-23',
      homeLocalityChangeCount: 3,
    });
    await service.update(
      'owner',
      { homeLocalityId: 'brno', nickname: 'Jana' },
      undefined,
      now,
    );
    expect(repository.save).toHaveBeenCalledWith(
      'owner',
      expect.not.objectContaining({
        homeLocalityChangeCount: expect.anything(),
      }),
    );
  });
  it('rejects a locality outside the catalog', async () => {
    repository.localityExists.mockResolvedValue(false);
    await expect(
      service.update('owner', { homeLocalityId: 'unknown' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('rejects an unknown activity without deleting existing interests', async () => {
    repository.interestsExist.mockResolvedValue(false);
    await expect(
      service.update('owner', { interestIds: ['unknown'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('rejects deleted accounts before returning history', async () => {
    repository.get.mockResolvedValue({ ...row(), deletedAt: new Date() });
    await expect(service.overview('owner')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(repository.overview).not.toHaveBeenCalled();
  });
  it('blocks profile edits after moderation without allowing a session cache to bypass it', async () => {
    repository.get.mockResolvedValue({ ...row(), blockedAt: new Date() });
    await expect(
      service.update('owner', { nickname: 'Jana' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.save).not.toHaveBeenCalled();
  });
});

describe('ProfileService.overview names who rated me (#346)', () => {
  it('a participant of my event with the full name, an organizer who is not close by the nickname', async () => {
    const repository = mock<ProfileRepository>();
    const people = mock<PersonRepository>();
    const service = new ProfileService(
      repository,
      new PersonNameService(people),
    );
    repository.get.mockResolvedValue(row());
    const summary = { average: 5, count: 1 };
    const rating = (author: {
      id: string;
      name: string;
      nickname: string;
    }) => ({
      id: `r-${author.id}`,
      stars: 5,
      comment: null,
      createdAt: new Date('2026-11-10T16:00:00.000Z'),
      event: { id: 'e1', title: 'Deskovky' },
      author,
      isAuthorDeleted: false,
    });
    repository.overview.mockResolvedValue({
      participantRatings: [
        rating({ id: 'org', name: 'Petra Nováková', nickname: 'Petra N.' }),
      ],
      organizerRatings: [
        rating({ id: 'guest', name: 'Jakub Král', nickname: 'Kuba' }),
      ],
      participantSummary: summary,
      organizerSummary: summary,
    });
    people.closeAmong.mockResolvedValue(new Set(['guest']));

    const overview = await service.overview('owner');

    expect(overview.participantRatings[0].author).toEqual({
      id: 'org',
      nickname: 'Petra N.',
      fullName: null,
    });
    expect(overview.organizerRatings[0].author).toEqual({
      id: 'guest',
      nickname: 'Kuba',
      fullName: 'Jakub Král',
    });
  });

  it('an author who is gone stays null and is not looked up (QA-A135)', async () => {
    const repository = mock<ProfileRepository>();
    const people = mock<PersonRepository>();
    const service = new ProfileService(
      repository,
      new PersonNameService(people),
    );
    repository.get.mockResolvedValue(row());
    const summary = { average: 5, count: 1 };
    repository.overview.mockResolvedValue({
      participantRatings: [
        {
          id: 'r1',
          stars: 5,
          comment: null,
          createdAt: new Date('2026-11-10T16:00:00.000Z'),
          event: { id: 'e1', title: 'Deskovky' },
          author: null,
          isAuthorDeleted: true,
        },
      ],
      organizerRatings: [],
      participantSummary: summary,
      organizerSummary: summary,
    });
    people.closeAmong.mockResolvedValue(new Set());

    const overview = await service.overview('owner');

    expect(overview.participantRatings[0].author).toBeNull();
  });
});
