import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { OnboardingProfileDto } from './dto/onboarding.dto';
import { UpdateProfileWithPhotoDto } from './dto/update-profile.dto';
import { ProfilePayloadPipe } from './profile-upload';

describe('multipart profile metadata', () => {
  const edit = new ProfilePayloadPipe(UpdateProfileWithPhotoDto);
  const onboard = new ProfilePayloadPipe(OnboardingProfileDto);
  const place = 'brno';
  const interests = ['hiking', 'volleyball', 'cycling'];
  const baseline = { homeLocalityId: place, interestIds: interests };

  it('hydrates all settings alongside a photo for the existing profile', async () => {
    const payload = {
      firstName: 'Anna',
      lastName: 'Nová',
      nickname: 'Anča',
      bio: 'Ráda vyrážím do kopců.',
      homeLocalityId: place,
      interestIds: interests,
      removePhoto: false,
    };
    const result = await edit.transform(JSON.stringify(payload));
    expect(result).toBeInstanceOf(UpdateProfileWithPhotoDto);
    expect(result).toMatchObject(payload);
  });

  it('supports a photo-only edit and repeatable removal without settings', async () => {
    const empty = await edit.transform('{}');
    expect(empty.nickname).toBeUndefined();
    expect(empty.removePhoto).toBeUndefined();
    await expect(edit.transform('{"removePhoto":true}')).resolves.toMatchObject(
      {
        removePhoto: true,
      },
    );
  });

  it('allows ordinary edits to clear location, bio and interests', async () => {
    const cleared = { homeLocalityId: null, bio: null, interestIds: [] };
    await expect(
      edit.transform(JSON.stringify(cleared)),
    ).resolves.toMatchObject(cleared);
  });

  it('allows an optional fourth interest and optional nickname and bio during onboarding', async () => {
    const values = {
      ...baseline,
      interestIds: [...interests, 'drawing'],
      nickname: 'Anča',
      bio: 'Těším se na akce.',
    };
    const result = await onboard.transform(JSON.stringify(values));
    expect(result).toBeInstanceOf(OnboardingProfileDto);
    expect(result).toMatchObject(values);
  });

  it('takes one interest during onboarding too, as the wizard (#296)', async () => {
    await expect(
      onboard.transform(
        JSON.stringify({ homeLocalityId: place, interestIds: ['hiking'] }),
      ),
    ).resolves.toMatchObject({ interestIds: ['hiking'] });
  });

  // PO 29. 11.: the decision's switch goes with the „Představ se partě“ step too
  it.each([true, false])(
    'takes Ukazovat mě v Najdi parťáka (%s) with the onboarding profile step',
    async (partnerDiscoverable) => {
      await expect(
        onboard.transform(
          JSON.stringify({ ...baseline, bio: 'Ahoj.', partnerDiscoverable }),
        ),
      ).resolves.toMatchObject({ partnerDiscoverable });
    },
  );

  it('refuses a null Ukazovat mě in the onboarding profile step', async () => {
    await expect(
      onboard.transform(
        JSON.stringify({ ...baseline, partnerDiscoverable: null }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('takes who sees the photo, bio and visited events with the photo (#64)', async () => {
    const visibility = {
      photoVisibility: 'friends',
      bioVisibility: 'organizers',
      pastEventsVisibility: 'nobody',
    };
    await expect(
      edit.transform(JSON.stringify(visibility)),
    ).resolves.toMatchObject(visibility);
    await expect(
      onboard.transform(JSON.stringify({ ...baseline, ...visibility })),
    ).resolves.toMatchObject(visibility);
  });

  it('accepts all 50 interests allowed by profile settings', async () => {
    const values = {
      homeLocalityId: place,
      interestIds: Array.from(
        { length: 50 },
        (_, index) => `activity-${index}`,
      ),
    };
    await expect(
      onboard.transform(JSON.stringify(values)),
    ).resolves.toMatchObject(values);
  });

  it.each([
    ['omitted part', undefined],
    ['repeated part', ['{}', '{}']],
    ['object rather than JSON-encoded part', {}],
    ['scalar', '42'],
    ['empty string', ''],
    ['broken JSON', '{"name":'],
    ['null', 'null'],
    ['array', '[]'],
    ['quoted JSON string', '"{}"'],
    ['oversized metadata', JSON.stringify({ bio: 'ě'.repeat(9_000) })],
  ])('rejects %s before trying to validate settings', async (_, value) => {
    await expect(edit.transform(value)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(onboard.transform(value)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    { userId: 'someone-else' },
    { email: 'someone-else@example.test' },
    { photoKey: 'someone-elses-photo' },
    { photoImageKey: 'someone-elses-photo' },
    { photoVisibility: 'public' },
    { blockedAt: null },
    { removePhoto: 'false' },
    { removePhoto: null },
    { name: 'Anna Nová' },
    { firstName: null },
    { lastName: 42 },
    { nickname: null },
    { homeLocalityId: ['brno'] },
    { homeLocalityId: 'x'.repeat(101) },
    { interestIds: null },
    { interestIds: ['hiking', 'hiking'] },
    { interestIds: [5] },
    { interestIds: 'hiking' },
    { interestIds: Array.from({ length: 51 }, (_, index) => String(index)) },
    { bio: 12 },
    { bio: 'x'.repeat(501) },
  ])('rejects invalid or unexpected setting %#', async (invalid) => {
    await expect(
      edit.transform(JSON.stringify(invalid)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    { homeLocalityId: undefined },
    { homeLocalityId: null },
    { homeLocalityId: '' },
    { interestIds: undefined },
    { interestIds: [] },
    { interestIds: ['hiking', 'cycling', 'cycling'] },
    { interestIds: ['hiking', 'cycling', ''] },
    { interestIds: ['hiking', 'cycling', 'x'.repeat(101)] },
    { interestIds: Array.from({ length: 51 }, (_, index) => String(index)) },
    { removePhoto: false },
    { onboardingCompletedAt: null },
    // #346: the wizard changes the nickname, not the first name or surname
    { firstName: 'Anna' },
    { name: 'Anna Nová' },
  ])('requires validated choices on first save %#', async (invalid) => {
    await expect(
      onboard.transform(JSON.stringify({ ...baseline, ...invalid })),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('strips inherited keys without passing them on to the repository', async () => {
    const payload = '{"__proto__":{"role":"admin"},"nickname":"Anča"}';
    const result = await edit.transform(payload);
    expect(result.nickname).toBe('Anča');
    expect(result).not.toHaveProperty('role');
    expect({}).not.toHaveProperty('role');
  });
});
