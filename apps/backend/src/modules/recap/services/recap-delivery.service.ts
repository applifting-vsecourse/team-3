import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { emailSettingsUrl } from '@/modules/notification/domain/email-preferences';
import {
  sendPersonal,
  unsubscribeSlotOf,
} from '@/modules/notification/domain/unsubscribe';
import { composeRecapEmail } from '@/modules/recap/domain/recap-message';
import {
  isRecapDelivery,
  lastRecapMonth,
  parseRecapPeriod,
  type RecapPeriod,
} from '@/modules/recap/domain/recap-period';
import {
  RecapDeliveryRepository,
  recapEmailKey,
  type RecapRecipient,
} from '@/modules/recap/repositories/recap-delivery.repository';
import { Config } from '@/shared/config/config.service';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { RecapService } from './recap.service';

const EMAIL_TYPE = 'month-recap';

/**
 * Tells everyone their month is ready: on the 1st at 9:00 Prague time the upozornění, then the
 * e-mails. The later ticks of the first three days only catch up what a restart or a failed
 * send left; the send log keeps each to one, except an e-mail accepted right before a crash
 * (docs/adr/0003).
 */
@Injectable()
export class RecapDeliveryService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RecapDeliveryService.name);
  private running = false;

  constructor(
    private readonly repository: RecapDeliveryRepository,
    private readonly recaps: RecapService,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly config: Config,
    private readonly background: BackgroundWork,
  ) {}

  onApplicationBootstrap(): void {
    void this.run();
  }

  @Cron('0 */15 * 1-3 * *', {
    name: 'month-recaps',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async run(now: () => Date = () => new Date()): Promise<void> {
    if (this.running || !isRecapDelivery(now())) return;
    this.running = true;
    try {
      const period = parseRecapPeriod(lastRecapMonth(now()))!;
      // two rounds: nobody's upozornění waits for the e-mails of those before them
      for await (const recipients of this.recipients(period)) {
        await this.repository.notify(
          period.key,
          recipients.map(({ id }) => id),
          now(),
        );
      }
      for await (const recipients of this.recipients(period)) {
        const waiting = await this.repository.findWaiting(
          period.key,
          recipients.filter(({ emailRecap }) => emailRecap).map(({ id }) => id),
          now(),
        );
        for (const id of waiting) {
          const outcome = await this.background.step(() =>
            this.sendTo(id, period, now),
          );
          // the server is stopping: the rest goes after the next start
          if (outcome === null) return;
        }
      }
    } catch {
      this.logger.warn('Month recaps batch failed; retry on the next tick');
    } finally {
      this.running = false;
    }
  }

  private async *recipients(
    period: RecapPeriod,
  ): AsyncGenerator<RecapRecipient[]> {
    let after: string | undefined;
    for (;;) {
      const page = await this.repository.findRecipients(period, after);
      if (page.length === 0) return;
      yield page;
      after = page[page.length - 1].id;
    }
  }

  private async sendTo(
    id: string,
    period: RecapPeriod,
    now: () => Date,
  ): Promise<void> {
    const key = recapEmailKey(period.key, id);
    let claimToken: string | null = null;
    let accepted = false;
    try {
      // first the claim: whoever has the e-mail already costs one query, not a whole recap
      claimToken = await this.repository.claimEmail(period.key, id, now());
      if (!claimToken) return;
      const message = composeRecapEmail(
        await this.recaps.recap(id, period.key, now()),
        this.config.frontendUrl,
      );
      if (message) {
        const html = await renderEmail(EventNotificationEmail, {
          ...message.email,
          settingsUrl: emailSettingsUrl(this.config.frontendUrl),
          unsubscribeUrl: unsubscribeSlotOf(EMAIL_TYPE),
        });
        // the ones before took their time: the address, the account and the switch as they are now
        const to = await this.repository.findAddress(period, id);
        if (!to) {
          await this.repository.release(key, claimToken);
          return;
        }
        await sendPersonal(
          this.email,
          { to, subject: message.subject, html },
          { type: EMAIL_TYPE, userId: id },
          this.config,
        );
      }
      accepted = true;
      await this.repository.markSent(key, claimToken, now());
    } catch {
      // ids only: provider and database messages can carry addresses
      this.logger.warn(`Month recap e-mail failed: user ${id}`);
      // accepted but not recorded: keep the claim, a retry could send it twice
      if (claimToken && !accepted) {
        await this.repository.release(key, claimToken).catch(() => undefined);
      }
    }
  }
}
