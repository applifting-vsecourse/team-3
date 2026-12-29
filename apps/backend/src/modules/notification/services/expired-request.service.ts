import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  expiredRequestKey,
  ExpiredRequestRepository,
} from '@/modules/notification/repositories/expired-request.repository';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationService } from './notification.service';

/**
 * A request the organizer didn't decide before the event started can't be
 * decided any more (`EVENT_STARTED`), and it drops out of both the upcoming
 * and the past events (#465). Its applicant hears so, once: an upozornění
 * and an e-mail like a decided request's. Once per applicant and event is
 * kept by the send log of the scheduled e-mails, like the rating invitations
 * (#65) and the reminders (#405): claimed before, released on a failure,
 * kept once sent — across restarts and instances (review #506).
 */
@Injectable()
export class ExpiredRequestService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExpiredRequestService.name);
  private running = false;

  constructor(
    private readonly repository: ExpiredRequestRepository,
    private readonly notifications: NotificationService,
    private readonly background: BackgroundWork,
  ) {}

  onApplicationBootstrap(): void {
    // Catch up after a restart without delaying application startup.
    void this.run();
  }

  @Cron('0 */15 * * * *', {
    name: 'expired-requests',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async run(): Promise<void> {
    // Also covers overlap with the startup run; other instances: the claim.
    if (this.running) return;
    this.running = true;
    try {
      for (const { eventId, userIds } of await this.repository.findDue(
        new Date(),
      )) {
        for (const userId of userIds) {
          const outcome = await this.background.step(() =>
            this.deliver(eventId, userId),
          );
          // the server is stopping: the rest goes after the next start
          if (outcome === null) return;
        }
      }
    } catch {
      this.logger.warn('Expired requests batch failed; retry on the next tick');
    } finally {
      this.running = false;
    }
  }

  private async deliver(eventId: string, userId: string): Promise<void> {
    const key = expiredRequestKey(eventId, userId);
    let claimToken: string | null = null;
    let accepted = false;
    try {
      claimToken = await this.repository.claim(eventId, userId, new Date());
      if (!claimToken) return;
      // withdrawn or the event cancelled during the batch: nothing to tell
      if (!(await this.repository.isDue(eventId, userId, new Date()))) {
        await this.repository.release(key, claimToken);
        return;
      }
      const delivered = await this.notifications.deliverOrThrow(
        {
          type: 'request-decided',
          eventId,
          userIds: [userId],
          outcome: 'expired',
        },
        { inApp: !(await this.repository.hasInApp(eventId, userId)) },
      );
      if (!delivered) {
        await this.repository.release(key, claimToken);
        return;
      }
      accepted = true;
      await this.repository.markSent(key, claimToken, new Date());
    } catch {
      // Provider/DB error messages can contain addresses and credentials.
      this.logger.warn(
        `Expired request delivery failed: event ${eventId}, user ${userId}`,
      );
      // After provider acceptance keep the claim if persisting failed:
      // retrying that ambiguous case immediately would risk a duplicate.
      if (claimToken && !accepted) {
        try {
          await this.repository.release(key, claimToken);
        } catch {
          this.logger.warn(
            `Expired request claim release failed: event ${eventId}`,
          );
        }
      }
    }
  }
}
