import type { PersonPhotoRepository } from '@/modules/person/repositories/person-photo.repository';
import type { ProfileVisibility } from '@/modules/profile/domain/profile';
import { PersonPhotoService } from './person-photo.service';

const person = (id: string, photoVisibility: ProfileVisibility) => ({
  id,
  photoVisibility,
  photoImageKey: `photo-${id}`,
});

const setup = (
  people: ReturnType<typeof person>[],
  { friends = [] as string[], applicants = [] as string[] } = {},
) => {
  const repository = {
    withPhoto: jest.fn().mockResolvedValue(people),
    friendsAmong: jest.fn().mockResolvedValue(new Set(friends)),
    applicantsAmong: jest.fn().mockResolvedValue(new Set(applicants)),
  };
  const service = new PersonPhotoService(
    repository as unknown as PersonPhotoRepository,
  );
  return { repository, service };
};

describe('PersonPhotoService.photosFor', () => {
  it('asks nothing about the viewer when everyone shows the photo to all', async () => {
    const { repository, service } = setup([person('u-eva', 'everyone')]);

    await expect(
      service.photosFor('u-me', ['u-eva', 'u-eva']),
    ).resolves.toEqual(new Map([['u-eva', 'photo-u-eva']]));
    expect(repository.withPhoto).toHaveBeenCalledWith(['u-eva']);
    expect(repository.friendsAmong).not.toHaveBeenCalled();
    expect(repository.applicantsAmong).not.toHaveBeenCalled();
  });

  it('a stranger gets no photo kept to friends, organizers or nobody', async () => {
    const { service } = setup([
      person('u-a', 'friends'),
      person('u-b', 'organizers'),
      person('u-c', 'nobody'),
    ]);

    await expect(
      service.photosFor('u-me', ['u-a', 'u-b', 'u-c']),
    ).resolves.toEqual(new Map());
  });

  it('a friend sees what is for friends, an organizer also what is for organizers', async () => {
    const people = [
      person('u-friend', 'friends'),
      person('u-friend-2', 'organizers'),
      person('u-applicant', 'organizers'),
      person('u-applicant-2', 'friends'),
    ];
    const { service } = setup(people, {
      friends: ['u-friend', 'u-friend-2'],
      applicants: ['u-applicant', 'u-applicant-2'],
    });

    const photos = await service.photosFor(
      'u-me',
      people.map(({ id }) => id),
    );

    expect([...photos.keys()]).toEqual([
      'u-friend',
      'u-applicant',
      'u-applicant-2',
    ]);
  });

  it('one sees their own photo whatever it is set to', async () => {
    const { service } = setup([person('u-me', 'nobody')]);

    await expect(service.photosFor('u-me', ['u-me'])).resolves.toEqual(
      new Map([['u-me', 'photo-u-me']]),
    );
  });
});
