import { Prisma } from '@/generated/prisma/client';
import { pragueDayOf } from '@/modules/event/domain/prague-day';
import {
  prepareImage,
  type NewImage,
} from '@/modules/image/domain/uploaded-image';
import { toPerson } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { decideHomeChange } from '@/modules/profile/domain/home-change';
import {
  narrowsAudience,
  selfProfile,
  type OnboardingInput,
  type ProfileOverview,
  type ProfileRating,
  type ProfileRatingRecord,
  type ProfileRow,
  type SelfProfile,
  type UpdateProfileInput,
} from '@/modules/profile/domain/profile';
import { ProfileRepository } from '@/modules/profile/repositories/profile.repository';
import {
  fullName,
  nameProblem,
  nicknameProblem,
  trimName,
  type NamePart,
} from '@/shared/auth/domain/name-policy';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

/** Bio and who sees what (#64): only the fields that came; an empty bio clears it. */
function details(
  input: Pick<
    UpdateProfileInput,
    'bio' | 'photoVisibility' | 'bioVisibility' | 'pastEventsVisibility'
  >,
): Prisma.UserUpdateInput {
  const data: Prisma.UserUpdateInput = {};
  if (input.bio !== undefined) data.bio = input.bio?.trim() || null;
  if (input.photoVisibility) data.photoVisibility = input.photoVisibility;
  if (input.bioVisibility) data.bioVisibility = input.bioVisibility;
  if (input.pastEventsVisibility) {
    data.pastEventsVisibility = input.pastEventsVisibility;
  }
  return data;
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly personNames: PersonNameService,
  ) {}

  private async owner(userId: string): Promise<ProfileRow> {
    const row = await this.repository.get(userId);
    if (!row || row.deletedAt) throw new UnauthorizedException();
    return row;
  }

  async get(userId: string): Promise<SelfProfile> {
    return selfProfile(await this.owner(userId));
  }

  async update(
    userId: string,
    input: UpdateProfileInput,
    photo?: { bytes?: Uint8Array; remove?: boolean },
    now: Date = new Date(),
  ): Promise<SelfProfile> {
    const row = await this.owner(userId);
    if (row.blockedAt)
      throw new ForbiddenException({
        code: 'USER_BLOCKED',
        message: 'Tvůj účet je zablokovaný.',
      });
    const data: Prisma.UserUpdateInput = {};
    let expected:
      | {
          homeLocalityChangeDay: string | null;
          homeLocalityChangeCount: number;
        }
      | undefined;
    Object.assign(data, this.names(row, input));
    // a different home: at most three a Prague day (#84, Najdi parťáka's distance bands)
    if (
      input.homeLocalityId !== undefined &&
      input.homeLocalityId !== (row.homeLocality?.id ?? null)
    ) {
      const change = decideHomeChange(
        { day: row.homeLocalityChangeDay, count: row.homeLocalityChangeCount },
        pragueDayOf(now),
      );
      if (!change.ok)
        throw new HttpException(
          {
            code: 'HOME_LOCALITY_CHANGE_LIMIT',
            message:
              'Domovské místo jde změnit nejvýš třikrát za den. Zkus to zítra.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      data.homeLocalityChangeDay = change.next.day;
      data.homeLocalityChangeCount = change.next.count;
      expected = {
        homeLocalityChangeDay: row.homeLocalityChangeDay,
        homeLocalityChangeCount: row.homeLocalityChangeCount,
      };
    }
    if (input.partnerDiscoverable !== undefined) {
      data.partnerDiscoverable = input.partnerDiscoverable;
    }
    Object.assign(data, await this.preferences(input), details(input));
    if (photo?.bytes && photo.remove) {
      throw new BadRequestException({
        code: 'INVALID_PHOTO',
        message: 'Vyber, jestli fotku vyměníš, nebo odebereš.',
      });
    }
    // the photo is checked before anything is written
    const image: NewImage | null | undefined = photo?.bytes
      ? await this.checkedPhoto(photo.bytes)
      : photo?.remove
        ? null
        : undefined;
    if (Object.keys(data).length === 0 && image === undefined)
      throw new BadRequestException('Vyber aspoň jeden údaj ke změně.');
    data.updatedAt = new Date();
    // fewer people may see the kept photo: it moves to a new key, the old URL stops working (#64)
    const rekeyPhoto =
      image === undefined &&
      row.photoImageKey !== null &&
      input.photoVisibility !== undefined &&
      narrowsAudience(row.photoVisibility, input.photoVisibility);
    const options = {
      ...(image === undefined ? {} : { photo: image }),
      ...(rekeyPhoto ? { rekeyPhoto } : {}),
      ...(expected ? { expected } : {}),
    };
    const saved =
      Object.keys(options).length > 0
        ? await this.repository.save(userId, data, options)
        : await this.repository.save(userId, data);
    // another change of home got there first: the limit is counted again on the next try
    if (!saved)
      throw new ConflictException({
        code: 'HOME_LOCALITY_CHANGED_MEANWHILE',
        message: 'Domovské místo se mezitím změnilo. Zkus to prosím znovu.',
      });
    return selfProfile(saved);
  }

  async finishOnboarding(
    userId: string,
    /** Also the wizard's „Ukazovat mě v Najdi parťáka“ (PO 29. 11.); left out = unchanged. */
    input?: OnboardingInput,
    photo?: Uint8Array,
  ): Promise<{
    onboardingCompletedAt: Date;
    localitySlug: string | null;
    hasInterests: boolean;
    nickname: string;
  }> {
    const preferences = input ? await this.preferences(input) : {};
    if (input?.nickname !== undefined) {
      preferences.nickname = this.validNickname(input.nickname);
    }
    if (input) {
      // an empty bio in the first step leaves nothing to clear
      const { bio, ...rest } = details(input);
      Object.assign(preferences, rest, bio ? { bio } : {});
    }
    if (input?.partnerDiscoverable !== undefined) {
      preferences.partnerDiscoverable = input.partnerDiscoverable;
    }
    const saved = photo
      ? await this.repository.finishOnboarding(
          userId,
          preferences,
          await this.checkedPhoto(photo),
        )
      : await this.repository.finishOnboarding(userId, preferences);
    if (!saved?.onboardingCompletedAt) throw new UnauthorizedException();
    return {
      onboardingCompletedAt: saved.onboardingCompletedAt,
      localitySlug: saved.homeLocality?.slug ?? null,
      hasInterests: saved._count.interests > 0,
      nickname: saved.nickname,
    };
  }

  /** JPEG, PNG or WebP up to 5 MB by its content, resized as every uploaded image (#77). */
  private async checkedPhoto(bytes: Uint8Array): Promise<NewImage> {
    const result = await prepareImage(bytes);
    if (!result.ok) {
      throw new BadRequestException({
        code: 'INVALID_PHOTO',
        message: result.message,
      });
    }
    return result.image;
  }

  /**
   * #346: the first name, surname and nickname that came, checked; a changed
   * first name or surname makes the full name (`name`) again with the other
   * part as saved.
   */
  private names(
    row: Pick<ProfileRow, 'firstName' | 'lastName'>,
    input: Pick<UpdateProfileInput, 'firstName' | 'lastName' | 'nickname'>,
  ): Prisma.UserUpdateInput {
    const data: Prisma.UserUpdateInput = {};
    if (input.firstName !== undefined) {
      data.firstName = this.validName(input.firstName, 'firstName');
    }
    if (input.lastName !== undefined) {
      data.lastName = this.validName(input.lastName, 'lastName');
    }
    if (data.firstName !== undefined || data.lastName !== undefined) {
      data.name = fullName(
        (data.firstName as string | undefined) ?? row.firstName,
        (data.lastName as string | undefined) ?? row.lastName,
      );
    }
    if (input.nickname !== undefined) {
      data.nickname = this.validNickname(input.nickname);
    }
    return data;
  }

  private validName(name: string, part: NamePart): string {
    const problem = nameProblem(name, part);
    if (problem)
      throw new BadRequestException({
        // the form shows it at its field (review #601)
        code: part === 'lastName' ? 'INVALID_LAST_NAME' : 'INVALID_NAME',
        message: problem,
      });
    return trimName(name);
  }

  private validNickname(nickname: string): string {
    const problem = nicknameProblem(nickname);
    if (problem)
      throw new BadRequestException({
        code: 'INVALID_NICKNAME',
        message: problem,
      });
    return trimName(nickname);
  }

  private async preferences(
    input: Pick<UpdateProfileInput, 'homeLocalityId' | 'interestIds'>,
  ): Promise<Prisma.UserUpdateInput> {
    const data: Prisma.UserUpdateInput = {};
    if (input.homeLocalityId !== undefined) {
      if (
        input.homeLocalityId !== null &&
        !(await this.repository.localityExists(input.homeLocalityId))
      ) {
        throw new BadRequestException({
          code: 'UNKNOWN_LOCALITY',
          message: 'Vyber domovskou lokalitu ze seznamu.',
        });
      }
      data.homeLocality =
        input.homeLocalityId === null
          ? { disconnect: true }
          : { connect: { id: input.homeLocalityId } };
    }
    if (input.interestIds !== undefined) {
      if (!(await this.repository.interestsExist(input.interestIds))) {
        throw new BadRequestException({
          code: 'UNKNOWN_ACTIVITY',
          message: 'Vyber zájmy z nabídky aktivit.',
        });
      }
      // One nested update replaces this owner's interests atomically.
      data.interests = {
        deleteMany: {},
        create: input.interestIds.map((id) => ({
          activity: { connect: { id } },
        })),
      };
    }
    return data;
  }

  async overview(userId: string): Promise<ProfileOverview> {
    await this.owner(userId);
    const overview = await this.repository.overview(userId);
    // #346: who rated me, named as I may see them (participants of my events are close)
    const close = await this.personNames.closeTo(
      userId,
      [...overview.participantRatings, ...overview.organizerRatings].flatMap(
        (rating) => (rating.author ? [rating.author.id] : []),
      ),
    );
    const named = (rating: ProfileRatingRecord): ProfileRating => ({
      ...rating,
      author: rating.author ? toPerson(rating.author, close) : null,
    });
    return {
      ...overview,
      participantRatings: overview.participantRatings.map(named),
      organizerRatings: overview.organizerRatings.map(named),
    };
  }
}
