import {
  moderationReason,
  type ReasonRefusal,
} from '@/modules/admin/domain/event-moderation';
import {
  RatingModerationRepository,
  type RatingKind,
} from '@/modules/admin/repositories/rating-moderation.repository';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

const REASON_MESSAGES: Record<ReasonRefusal, string> = {
  REASON_REQUIRED: 'Napiš důvod smazání.',
  REASON_TOO_LONG: 'Důvod může mít nejvýš 500 znaků.',
};

/**
 * „Smazat hodnocení“ (#71): the superadmin's intervention on a reported rating, with a reason
 * for the history. Its author isn't told: a rating is gone the way a deleted comment is.
 */
@Injectable()
export class RatingModerationService {
  constructor(private readonly repository: RatingModerationRepository) {}

  async deleteRating(
    kind: RatingKind,
    ratingId: string,
    adminId: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<void> {
    const checked = moderationReason(reason);
    if (!checked.ok) {
      throw new BadRequestException({
        code: checked.refusal,
        message: REASON_MESSAGES[checked.refusal],
      });
    }
    const outcome = await this.repository.deleteRating(
      kind,
      ratingId,
      adminId,
      checked.reason,
      now,
    );
    if (!outcome)
      throw new NotFoundException({
        code: 'RATING_NOT_FOUND',
        message: 'Hodnocení neexistuje.',
      });
    if (outcome === 'already-deleted') {
      throw new ConflictException({
        code: 'RATING_ALREADY_DELETED',
        message: 'Hodnocení už je smazané.',
      });
    }
  }
}
