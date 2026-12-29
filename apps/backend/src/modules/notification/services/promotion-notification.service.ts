import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { emailSettingsUrl } from '@/modules/notification/domain/email-preferences';
import { composePromotionMessage } from '@/modules/notification/domain/messages';
import {
  sendPersonal,
  unsubscribeSlotOf,
} from '@/modules/notification/domain/unsubscribe';
import {
  DuePromotion,
  promotionEmailKey,
  PromotionNotificationRepository,
} from '@/modules/notification/repositories/promotion-notification.repository';
import { promotionEmailDecision } from '@/modules/premium/domain/promotion';
import { Config } from '@/shared/config/config.service';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

/**
 * Tells the people a promoted event fits (#104), never in the organizer's request: the
 * promotion is written, then this runs right after (`schedule`), every 15 minutes and once
 * after a start, like the reminders (#405). Per promotion:
 *
 * 1. the upozornění, once, in one transaction with marking the promotion told
 *    (`notifyAudience`): at most 200 people, the nearest first;
 * 2. the e-mails to those of them with „Promované akce v okolí“ on, at most one promotion
 *    e-mail per person in 7 days (`promotionEmailDecision`, claimed under a per-user lock),
 *    one by one through the shared send log (claim → send → keep, release on a failure, at
 *    most three attempts); when nothing is left to retry, the promotion's e-mails are done.
 *
 * With `PREMIUM_ENABLED` off nothing is sent; a cancelled event (its promotion given back) is
 * no longer due, so what wasn't sent yet never goes.
 */
@Injectable()
export class PromotionNotificationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PromotionNotificationService.name);
  private running = false;

  constructor(
    private readonly repository: PromotionNotificationRepository,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly config: Config,
    private readonly background: BackgroundWork,
  ) {}

  onApplicationBootstrap(): void {
    void this.run();
  }

  /** Right after a promotion, without the request waiting for it; a deploy does. */
  schedule(): void {
    this.background.run(() => this.run());
  }

  @Cron('0 */15 * * * *', {
    name: 'event-promotions',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async run(now: () => Date = () => new Date()): Promise<void> {
    if (!this.config.premiumEnabled || this.running) return;
    this.running = true;
    try {
      for (const promotion of await this.repository.findDue(now())) {
        const outcome = await this.handle(promotion, now);
        // the server is stopping: the other promotions go after the next start
        if (outcome === 'stopping') return;
      }
    } catch {
      this.logger.warn('Event promotions batch failed; retry on the next tick');
    } finally {
      this.running = false;
    }
  }

  private async handle(
    promotion: DuePromotion,
    now: () => Date,
  ): Promise<'stopping' | undefined> {
    try {
      let notifiedAt = promotion.notifiedAt;
      if (notifiedAt === null) {
        const at = now();
        const told = await this.repository.notifyAudience(promotion.id, at);
        // told by another instance meanwhile, or no longer due: the next tick sees which
        if (told === null) return;
        notifiedAt = at;
      }
      return await this.sendEmails(promotion, notifiedAt, now);
    } catch {
      // ids only: provider and database messages can carry addresses
      this.logger.warn(`Event promotion ${promotion.id} failed; retry later`);
    }
  }

  private async sendEmails(
    promotion: DuePromotion,
    notifiedAt: Date,
    now: () => Date,
  ): Promise<'stopping' | undefined> {
    const [event, recipients] = await Promise.all([
      this.repository.findEvent(promotion.eventId),
      this.repository.findEmailRecipients(promotion.eventId, notifiedAt),
    ]);
    if (!event) return;
    const message = composePromotionMessage(
      event,
      event.activityName,
      this.config.frontendUrl,
    );
    const html = await renderEmail(EventNotificationEmail, {
      ...message.email,
      settingsUrl: emailSettingsUrl(this.config.frontendUrl),
      unsubscribeUrl: unsubscribeSlotOf('event-promoted'),
    });
    let isUnfinished = false;
    for (const recipient of recipients) {
      // switched off: the upozornění was enough, nothing to claim
      if (!recipient.emailRecommendations) continue;
      const key = promotionEmailKey(promotion.id, recipient.id);
      if (await this.repository.isEmailSettled(key)) continue;
      // cancelled or over during the batch: the rest doesn't go
      if (!(await this.repository.isDue(promotion.id, now()))) return;
      const outcome = await this.background.step(() =>
        this.sendTo(promotion, recipient, { ...message, html }, now),
      );
      if (outcome === null) return 'stopping';
      if (outcome === 'retry') isUnfinished = true;
    }
    if (!isUnfinished) await this.repository.markEmailed(promotion.id, now());
  }

  /** Claim, send and note it: one step, never cut in half by a deploy. */
  private async sendTo(
    promotion: DuePromotion,
    recipient: { id: string; email: string },
    message: { subject: string; html: string },
    now: () => Date,
  ): Promise<'settled' | 'retry'> {
    const key = promotionEmailKey(promotion.id, recipient.id);
    const at = now();
    const claim = await this.repository.claimEmail(
      {
        promotionId: promotion.id,
        eventId: promotion.eventId,
        userId: recipient.id,
      },
      at,
      (last) => promotionEmailDecision(last, true, at) === 'send',
    );
    if (claim.kind === 'limited') return 'settled';
    if (claim.kind === 'busy') return 'retry';
    let accepted = false;
    try {
      await sendPersonal(
        this.email,
        { to: recipient.email, subject: message.subject, html: message.html },
        { type: 'event-promoted', userId: recipient.id },
        this.config,
      );
      accepted = true;
      await this.repository.markSent(key, claim.claimToken, now());
    } catch {
      this.logger.warn(
        `Promotion e-mail failed: promotion ${promotion.id}, user ${recipient.id}`,
      );
      // accepted but not recorded: keep the claim, a retry could send it twice
      if (!accepted) {
        await this.repository.release(key, claim.claimToken);
        return 'retry';
      }
    }
    return 'settled';
  }
}
