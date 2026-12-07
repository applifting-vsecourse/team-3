import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import {
  refuseBlockedBeforeVerification,
  refuseBlockedSessions,
} from './blocked-sign-in';

// better-auth is ESM-only, which Jest can't load: the error is a plain class
// keeping what it was given (as in consent.spec.ts).
jest.mock('better-auth/api', () => ({
  APIError: {
    from: (status: string, body: { code: string; message: string }): Error =>
      Object.assign(new Error(body.message), { status, body }),
  },
}));

describe('refuseBlockedSessions (PO 26. 11., B-063, N-7)', () => {
  const setup = (
    blockedAt: Date | null,
  ): {
    prisma: DeepMockProxy<PrismaService>;
    refuse: ReturnType<typeof refuseBlockedSessions>;
  } => {
    const prisma = mockDeep<PrismaService>();
    prisma.user.findUnique.mockResolvedValue({ blockedAt } as never);
    return { prisma, refuse: refuseBlockedSessions(prisma) };
  };

  it('a blocked account gets no new session: 403 USER_BLOCKED', async () => {
    const { prisma, refuse } = setup(new Date('2026-11-27T10:00:00Z'));

    const refused = refuse({ userId: 'u-blocked' });

    await expect(refused).rejects.toMatchObject({
      status: 'FORBIDDEN',
      body: { code: 'USER_BLOCKED' },
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u-blocked' },
      select: { blockedAt: true },
    });
  });

  it('anyone else signs in as before', async () => {
    const { refuse } = setup(null);

    await expect(refuse({ userId: 'u-ok' })).resolves.toBeUndefined();
  });
});

describe('refuseBlockedBeforeVerification (QA-A261)', () => {
  const blockedAt = new Date('2026-11-27T10:00:00Z');
  const setup = (
    user: { blockedAt: Date | null; emailVerified: boolean } | null,
    isPasswordRight = true,
  ) => {
    const prisma = mockDeep<PrismaService>();
    prisma.user.findFirst.mockResolvedValue(
      user ? ({ ...user, accounts: [{ password: 'hash' }] } as never) : null,
    );
    const verify = jest.fn().mockResolvedValue(isPasswordRight);
    const ctx = (path: string, body: Record<string, unknown>) => ({
      path,
      body,
      json: (answer: { status: boolean }) => answer,
      context: { password: { verify } },
    });
    return {
      prisma,
      verify,
      ctx,
      refuse: refuseBlockedBeforeVerification(prisma),
    };
  };

  it('a blocked, unverified account with the right password hears it is blocked, not „Ověř si e-mail“', async () => {
    const { prisma, verify, ctx, refuse } = setup({
      blockedAt,
      emailVerified: false,
    });

    await expect(
      refuse(
        ctx('/sign-in/email', { email: ' Jana@B.cz', password: 'Heslo123' }),
      ),
    ).rejects.toMatchObject({
      status: 'FORBIDDEN',
      body: { code: 'USER_BLOCKED' },
    });
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: { equals: 'jana@b.cz', mode: 'insensitive' } },
      }),
    );
    expect(verify).toHaveBeenCalledWith({ hash: 'hash', password: 'Heslo123' });
  });

  it('a wrong password tells nothing: BetterAuth answers as for anyone', async () => {
    const { ctx, refuse } = setup({ blockedAt, emailVerified: false }, false);

    await expect(
      refuse(ctx('/sign-in/email', { email: 'jana@b.cz', password: 'spatne' })),
    ).resolves.toBeUndefined();
  });

  it('„Poslat odkaz znovu“ to a blocked account answers as usual and sends nothing', async () => {
    const { ctx, refuse } = setup({ blockedAt, emailVerified: false });

    await expect(
      refuse(ctx('/send-verification-email', { email: 'jana@b.cz' })),
    ).resolves.toEqual({ status: true });
  });

  it.each([
    ['not blocked', { blockedAt: null, emailVerified: false }],
    [
      'verified (its session is refused later)',
      { blockedAt, emailVerified: true },
    ],
  ])('leaves an account %s to BetterAuth', async (_what, user) => {
    const { ctx, refuse, verify } = setup(user);

    await expect(
      refuse(
        ctx('/sign-in/email', { email: 'jana@b.cz', password: 'Heslo123' }),
      ),
    ).resolves.toBeUndefined();
    expect(verify).not.toHaveBeenCalled();
  });

  it('other endpoints are not asked about', async () => {
    const { prisma, ctx, refuse } = setup({ blockedAt, emailVerified: false });

    await refuse(ctx('/sign-up/email', { email: 'jana@b.cz' }));
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
});
