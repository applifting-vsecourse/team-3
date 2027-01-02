import {
  PersonPhotoRepository,
  type PersonPhotoRow,
} from '@/modules/person/repositories/person-photo.repository';
import { canSee } from '@/modules/user/domain/profile-visibility';
import { Injectable } from '@nestjs/common';

/**
 * Whose profile photo the viewer sees beside a name, by the same circles as on the public
 * profile (`canSee`): a photo kept to friends must not leak through a list of requests.
 */
@Injectable()
export class PersonPhotoService {
  constructor(private readonly repository: PersonPhotoRepository) {}

  /** The photo's key by the person's id; nobody without one or who doesn't show it. */
  async photosFor(
    viewerId: string,
    ids: Iterable<string>,
  ): Promise<ReadonlyMap<string, string>> {
    const people = await this.repository.withPhoto([...new Set(ids)]);
    // most show it to everyone: how the viewer stands to them is asked only about the rest
    const asked = people
      .filter((person) => person.id !== viewerId && isForSome(person))
      .map(({ id }) => id);
    const [friends, applicants] =
      asked.length > 0
        ? await Promise.all([
            this.repository.friendsAmong(viewerId, asked),
            this.repository.applicantsAmong(viewerId, asked),
          ])
        : [new Set<string>(), new Set<string>()];
    return new Map(
      people
        .filter((person) =>
          canSee(person.photoVisibility, {
            isSelf: person.id === viewerId,
            isFriend: friends.has(person.id),
            isOrganizer: applicants.has(person.id),
          }),
        )
        .map(({ id, photoImageKey }) => [id, photoImageKey]),
    );
  }
}

const isForSome = ({ photoVisibility }: PersonPhotoRow): boolean =>
  photoVisibility === 'friends' || photoVisibility === 'organizers';
