import { PrismaService } from '@/core/prisma/prisma.service';
import { EMAIL_VERIFICATION_TTL_SECONDS } from '@/shared/auth/config/email-flows';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

/**
 * QA-A384 (account pre-hijacking): an account whose address nobody verified within the link's
 * 24 hours is deleted, so an address someone else signed up with is free again for its owner,
 * not waiting for them with a stranger's password. Such an account never had a session (only a
 * verified e-mail signs in, #236), so nothing of it is lost. An hour of margin over the link.
 */
@Injectable()
export class UnverifiedAccountCleanupService {
  private readonly logger = new Logger(UnverifiedAccountCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 30 4 * * *', {
    name: 'unverified-accounts',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async run(now = new Date()): Promise<number> {
    const before = new Date(
      now.getTime() - (EMAIL_VERIFICATION_TTL_SECONDS + 3600) * 1000,
    );
    try {
      const { count } = await this.prisma.user.deleteMany({
        where: { emailVerified: false, createdAt: { lt: before } },
      });
      if (count > 0) this.logger.log(`Smazáno neověřených účtů: ${count}`);
      return count;
    } catch (error) {
      this.logger.warn(
        `Neověřené účty se nepodařilo smazat, zkusí se zítra: ${String(error)}`,
      );
      return 0;
    }
  }
}
