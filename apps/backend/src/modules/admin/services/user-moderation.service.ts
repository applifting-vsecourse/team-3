import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { blockedEmail } from '@/modules/admin/domain/blocked-email';
import {
  moderationReason,
  ReasonRefusal,
} from '@/modules/admin/domain/event-moderation';
import {
  BlockReasonKind,
  decideBlock,
  decideUnblock,
  UpcomingChoice,
  UserModerationDecision,
  UserModerationRefusal,
} from '@/modules/admin/domain/user-moderation';
import {
  BlockPreview,
  UserModerationRepository,
} from '@/modules/admin/repositories/user-moderation.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

const REFUSAL_MESSAGES: Record<UserModerationRefusal, string> = {
  CANNOT_BLOCK_SELF: 'Sám sebe zablokovat nejde.',
  CANNOT_BLOCK_ADMIN: 'Správce HobbyHubu zablokovat nejde.',
  USER_ALREADY_BLOCKED: 'Uživatel už je zablokovaný.',
  USER_NOT_BLOCKED: 'Uživatel není zablokovaný.',
};

const REASON_MESSAGES: Record<ReasonRefusal, string> = {
  REASON_REQUIRED: 'Napiš důvod zablokování.',
  REASON_TOO_LONG: 'Důvod může mít nejvýš 500 znaků.',
};

const answer = (decision: UserModerationDecision | null): void => {
  if (!decision)
    throw new NotFoundException({
      code: 'USER_NOT_FOUND',
      message: 'Uživatel neexistuje.',
    });
  if (!decision.ok) {
    throw new ConflictException({
      code: decision.refusal,
      message: REFUSAL_MESSAGES[decision.refusal],
    });
  }
};

/**
 * The superadmin blocks and unblocks users (PO 26. 11., B-063, #71). Blocking is written to the
 * history (`block_user`) with its reason and kind; the blocked user hears of it by e-mail, and
 * their upcoming events are cancelled (the participants are e-mailed) or only deactivated.
 * Unblocking marks the block as reverted and brings the deactivated events back.
 */
@Injectable()
export class UserModerationService {
  private readonly logger = new Logger(UserModerationService.name);

  constructor(
    private readonly repository: UserModerationRepository,
    private readonly notifications: NotificationService,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly config: Config,
    private readonly background: BackgroundWork,
  ) {}

  /** „Co se stane“ of the block dialog (#71, Figma S-02b). */
  async blockPreview(
    userId: string,
    now: Date = new Date(),
  ): Promise<Omit<BlockPreview, 'email'>> {
    const preview = await this.repository.blockPreview(userId, now);
    if (!preview)
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Uživatel neexistuje.',
      });
    // the address is only for the blocked user's e-mail, not for the answer
    return {
      name: preview.name,
      upcomingEvents: preview.upcomingEvents,
      signedUp: preview.signedUp,
      groups: preview.groups,
      openReports: preview.openReports,
    };
  }

  async blockUser(
    userId: string,
    adminId: string,
    request: {
      reason: string;
      reasonKind: BlockReasonKind;
      upcoming: UpcomingChoice;
    },
    now: Date = new Date(),
  ): Promise<void> {
    const checked = moderationReason(request.reason);
    if (!checked.ok) {
      throw new BadRequestException({
        code: checked.refusal,
        message: REASON_MESSAGES[checked.refusal],
      });
    }
    const preview = await this.repository.blockPreview(userId, now);
    const result = await this.repository.blockUser(
      userId,
      adminId,
      { ...request, reason: checked.reason },
      now,
      decideBlock,
    );
    answer(result);
    // after the commit, as when the organizer cancels or the superadmin deactivates (#464): the
    // people of a cancelled event get its e-mail, of a deactivated one the notice; the organizer
    // is signed out and blocked, so they get only the e-mail below
    for (const eventId of result?.announcedEventIds ?? []) {
      this.notifications.notify({ type: 'event-cancelled', eventId });
    }
    for (const eventId of result?.hiddenEventIds ?? []) {
      this.notifications.notify({ type: 'event-hidden-participants', eventId });
    }
    if (preview) {
      this.background.run(() =>
        this.tellBlocked(preview, { ...request, reason: checked.reason }),
      );
    }
  }

  async unblockUser(
    userId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<void> {
    answer(
      await this.repository.unblockUser(userId, adminId, now, decideUnblock),
    );
  }

  /** The block holds even when the e-mail can't be sent: it is logged and skipped. */
  private async tellBlocked(
    preview: BlockPreview,
    request: {
      reason: string;
      reasonKind: BlockReasonKind;
      upcoming: UpcomingChoice;
    },
  ): Promise<void> {
    const message = blockedEmail({
      ...request,
      upcomingCount: preview.upcomingEvents,
      frontendUrl: this.config.frontendUrl,
    });
    try {
      const html = await renderEmail(EventNotificationEmail, message.email);
      await this.email.sendEmail(preview.email, message.subject, html);
    } catch (error) {
      this.logger.warn(
        `E-mail o blokaci se nepodařilo odeslat: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
