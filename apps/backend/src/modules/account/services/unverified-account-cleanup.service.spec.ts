import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { UnverifiedAccountCleanupService } from './unverified-account-cleanup.service';

jest.mock('@/shared/auth/config/email-flows', () => ({
  EMAIL_VERIFICATION_TTL_SECONDS: 24 * 60 * 60,
}));

describe('UnverifiedAccountCleanupService (QA-A384)', () => {
  const now = new Date('2026-12-07T04:30:00.000Z');

  it('deletes accounts nobody verified within the link’s 24 hours (and an hour more)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.user.deleteMany.mockResolvedValue({ count: 2 });

    await expect(
      new UnverifiedAccountCleanupService(prisma).run(now),
    ).resolves.toBe(2);
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: {
        emailVerified: false,
        createdAt: { lt: new Date('2026-12-06T03:30:00.000Z') },
      },
    });
  });

  it('a failure waits for tomorrow, it never takes the app down', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.user.deleteMany.mockRejectedValue(new Error('FK'));

    await expect(
      new UnverifiedAccountCleanupService(prisma).run(now),
    ).resolves.toBe(0);
  });
});
