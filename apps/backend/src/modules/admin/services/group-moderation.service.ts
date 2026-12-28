import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  moderationReason,
  ReasonRefusal,
} from '@/modules/admin/domain/event-moderation';
import {
  decideHideGroup,
  decideUnhideGroup,
  groupHiddenEmail,
  GroupModerationDecision,
  GroupModerationRefusal,
} from '@/modules/admin/domain/group-moderation';
import {
  GroupModerationRepository,
  HiddenGroup,
} from '@/modules/admin/repositories/group-moderation.repository';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

const REFUSAL_MESSAGES: Record<GroupModerationRefusal, string> = {
  GROUP_INACTIVE: 'Skupinu už deaktivoval její správce.',
  GROUP_ALREADY_HIDDEN: 'Skupina už je deaktivovaná.',
  GROUP_NOT_HIDDEN: 'Skupina není deaktivovaná.',
  GROUP_WITHOUT_ADMIN: 'Skupinu obnovit nejde: nemá žádného správce.',
};

const REASON_MESSAGES: Record<ReasonRefusal, string> = {
  REASON_REQUIRED: 'Napiš důvod deaktivace.',
  REASON_TOO_LONG: 'Důvod může mít nejvýš 500 znaků.',
};

const answer = (decision: GroupModerationDecision | null): void => {
  if (!decision)
    throw new NotFoundException({
      code: 'GROUP_NOT_FOUND',
      message: 'Skupina neexistuje.',
    });
  if (!decision.ok) {
    throw new ConflictException({
      code: decision.refusal,
      message: REFUSAL_MESSAGES[decision.refusal],
    });
  }
};

/**
 * The superadmin deactivates a group and restores it (#71, decided by the team 7. 12.). The
 * group leaves every list and its page is 404 for everyone but the superadmin; its upcoming
 * events are deactivated with it. Its admins hear why by e-mail. Restoring, here or by
 * „Vrátit“ in the history, tells nobody, as restoring an event.
 */
@Injectable()
export class GroupModerationService {
  private readonly logger = new Logger(GroupModerationService.name);

  constructor(
    private readonly repository: GroupModerationRepository,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly config: Config,
    private readonly background: BackgroundWork,
  ) {}

  async hideGroup(
    groupId: string,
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
    const result = await this.repository.hideGroup(
      groupId,
      adminId,
      checked.reason,
      now,
      decideHideGroup,
    );
    answer(result?.decision ?? null);
    const hidden = result?.hidden;
    if (hidden) {
      this.background.run(() => this.tellAdmins(hidden, checked.reason));
    }
  }

  async unhideGroup(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<void> {
    answer(
      await this.repository.unhideGroup(
        groupId,
        adminId,
        now,
        decideUnhideGroup,
      ),
    );
  }

  /** The deactivation holds even when an e-mail can't be sent: it is logged and skipped. */
  private async tellAdmins(hidden: HiddenGroup, reason: string): Promise<void> {
    const message = groupHiddenEmail({
      groupName: hidden.name,
      reason,
      upcomingCount: hidden.upcomingCount,
      frontendUrl: this.config.frontendUrl,
    });
    const html = await renderEmail(EventNotificationEmail, message.email);
    for (const address of hidden.adminEmails) {
      try {
        await this.email.sendEmail(address, message.subject, html);
      } catch (error) {
        this.logger.warn(
          `E-mail o deaktivaci skupiny se nepodařilo odeslat: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
