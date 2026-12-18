import { PrismaService } from '@/core/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

export type CredentialAccount = {
  password: string | null;
  user: { email: string; emailVerified: boolean; blockedAt: Date | null };
};

@Injectable()
export class SimulatedInboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The password account of the e-mail, which BetterAuth keeps lower-cased. */
  findCredentialAccount(email: string): Promise<CredentialAccount | null> {
    return this.prisma.account.findFirst({
      where: {
        providerId: 'credential',
        user: { email: email.trim().toLowerCase() },
      },
      select: {
        password: true,
        user: { select: { email: true, emailVerified: true, blockedAt: true } },
      },
    });
  }
}
