import { NotificationCleanupRepository } from '@/modules/notification/repositories/notification-cleanup.repository';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

/**
 * Read upozornění older than 90 days are deleted, so the table doesn't grow
 * without limit (#399). The centre shows the 50 newest anyway. Once a day at
 * night; deleting is idempotent, so two instances running it do no harm.
 */
@Injectable()
export class NotificationCleanupService {
  private readonly logger = new Logger(NotificationCleanupService.name);
  private running = false;

  constructor(private readonly repository: NotificationCleanupRepository) {}

  @Cron('0 30 3 * * *', {
    name: 'notification-cleanup',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const deleted = await this.repository.deleteStale(new Date());
      if (deleted > 0) {
        this.logger.log(`Deleted ${deleted} read upozornění past retention`);
      }
    } catch {
      // The next night tries again; error text could carry connection details.
      this.logger.warn('Notification cleanup failed; retry on the next run');
    } finally {
      this.running = false;
    }
  }
}
