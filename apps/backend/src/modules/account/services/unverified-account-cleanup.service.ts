import { PrismaService } from '@/core/prisma/prisma.service';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

/**
 * QA-A384 (account pre-hijacking): an account whose address nobody verified within the link's
 * 24 hours is deleted, so an address someone else signed up with is free again for its owner,
 * not waiting for them with a stranger's password. Such an account never had a session (only a
 * verified e-mail signs in, #236), so nothing of it is lost.
 *
 * After 72 hours, not 24: a link sent again („Poslat odkaz znovu“, no session needed) lives 24
 * hours from then, and the deletion can't see when that was (BetterAuth's links are tokens, not
 * rows), so it leaves two days for that (review #702). The seed's demo accounts on
 * `@example.com` stay (review #702: Eva Malá shows the unverified state on purpose); that
 * domain can't receive mail (RFC 2606), so no real account ever has it.
 */
export const UNVERIFIED_ACCOUNT_KEPT_HOURS = 72;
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
      now.getTime() - UNVERIFIED_ACCOUNT_KEPT_HOURS * 60 * 60 * 1000,
    );
    try {
      const { count } = await this.prisma.user.deleteMany({
        where: {
          emailVerified: false,
          createdAt: { lt: before },
          email: { not: { endsWith: '@example.com' } },
        },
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
