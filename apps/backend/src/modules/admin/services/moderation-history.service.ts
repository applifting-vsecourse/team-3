import {
  decideRevert,
  historyCsv,
  type HistoryParams,
  type RevertRefusal,
} from '@/modules/admin/domain/moderation-history';
import {
  ModerationHistoryRepository,
  type HistoryPage,
} from '@/modules/admin/repositories/moderation-history.repository';
import type { RatingKind } from '@/modules/admin/repositories/rating-moderation.repository';
import { EventModerationService } from '@/modules/admin/services/event-moderation.service';
import { GroupModerationService } from '@/modules/admin/services/group-moderation.service';
import { UserModerationService } from '@/modules/admin/services/user-moderation.service';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

const REFUSAL_MESSAGES: Record<RevertRefusal, string> = {
  ALREADY_REVERTED: 'Zásah už je vrácený.',
  NOT_REVERTIBLE: 'Tenhle zásah vrátit nejde.',
};

/**
 * „Historie zásahů“ (#71, B-063): the list, the CSV and „Vrátit“. Reverting goes the way the
 * panel's own buttons do: a block is undone by unblocking (its deactivated events come back),
 * a deactivation by publishing the event (or activating the group) again, a deleted rating is
 * put back.
 */
@Injectable()
export class ModerationHistoryService {
  constructor(
    private readonly repository: ModerationHistoryRepository,
    private readonly users: UserModerationService,
    private readonly events: EventModerationService,
    private readonly groups: GroupModerationService,
  ) {}

  list(params: HistoryParams, now: Date = new Date()): Promise<HistoryPage> {
    return this.repository.list(params, now);
  }

  async exportCsv(
    params: Omit<HistoryParams, 'page'>,
    now: Date = new Date(),
  ): Promise<string> {
    return historyCsv(await this.repository.exportRows(params, now));
  }

  async revert(
    actionId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<void> {
    const action = await this.repository.findAction(actionId);
    if (!action)
      throw new NotFoundException({
        code: 'INTERVENTION_NOT_FOUND',
        message: 'Zásah neexistuje.',
      });
    const decision = decideRevert(action);
    if (!decision.ok) {
      throw new ConflictException({
        code: decision.refusal,
        message: REFUSAL_MESSAGES[decision.refusal],
      });
    }
    switch (decision.plan) {
      case 'unblock':
        return this.users.unblockUser(action.targetId, adminId, now);
      case 'unhide':
        return this.events.unhideEvent(action.targetId, adminId, now);
      case 'unhide-group':
        return this.groups.unhideGroup(action.targetId, adminId, now);
      case 'restore-rating': {
        const outcome = await this.repository.restoreRating(
          action.targetType as RatingKind,
          action.targetId,
          adminId,
          now,
        );
        if (!outcome)
          throw new NotFoundException({
            code: 'RATING_NOT_FOUND',
            message: 'Hodnocení neexistuje.',
          });
        if (outcome === 'not-deleted') {
          throw new ConflictException({
            code: 'ALREADY_REVERTED',
            message: REFUSAL_MESSAGES.ALREADY_REVERTED,
          });
        }
      }
    }
  }
}
