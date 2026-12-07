import { PrismaService } from '@/core/prisma/prisma.service';
import { APIError } from 'better-auth/api';

/** What a blocked account hears when it tries to sign in (PO 26. 11., B-063). */
export const USER_BLOCKED_MESSAGE =
  'Tvůj účet je zablokovaný. Jestli jde o omyl, napiš nám.';

/**
 * PO 26. 11. (B-063: „zablokovat uživatele → nepřihlásí se“, audit N-7): blocking ends the
 * user's sessions (UserModerationRepository), and this refuses every new one — e-mail and
 * password, user name, Google, the link from the verification e-mail — since each of them
 * ends in a new session. 403 USER_BLOCKED, as the API answers the old sessions
 * (VerifiedUserGuard). Unblocked, the next sign-in goes through.
 */
export const refuseBlockedSessions =
  (prisma: Pick<PrismaService, 'user'>) =>
  async (session: { userId: string }): Promise<void> => {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { blockedAt: true },
    });
    if (user?.blockedAt) {
      throw APIError.from('FORBIDDEN', {
        code: 'USER_BLOCKED',
        message: USER_BLOCKED_MESSAGE,
      });
    }
  };

type BlockedCheckContext = {
  path?: string;
  body?: unknown;
  json: (body: { status: boolean }) => unknown;
  context: {
    password: {
      verify: (input: { hash: string; password: string }) => Promise<boolean>;
    };
  };
};

const emailOf = (body: unknown): string | null => {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : null;
};

/**
 * QA-A261: BetterAuth refuses an unverified e-mail (EMAIL_NOT_VERIFIED) before it gets to the
 * session that `refuseBlockedSessions` checks, so a blocked account that never verified its
 * e-mail was offered „Ověř si e-mail“, and the link then ended on the backend's bare JSON.
 * Before BetterAuth, for such an account only:
 * - signing in with the right password is 403 USER_BLOCKED (after the password, so it doesn't
 *   tell which addresses have an account);
 * - „Poslat odkaz znovu“ answers as for any address and sends nothing.
 */
export const refuseBlockedBeforeVerification =
  (prisma: Pick<PrismaService, 'user'>) =>
  async (ctx: BlockedCheckContext): Promise<unknown> => {
    if (
      ctx.path !== '/sign-in/email' &&
      ctx.path !== '/send-verification-email'
    ) {
      return undefined;
    }
    const email = emailOf(ctx.body);
    if (!email) return undefined;
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: {
        blockedAt: true,
        emailVerified: true,
        accounts: {
          where: { providerId: 'credential' },
          select: { password: true },
        },
      },
    });
    // a verified one gets to its session, refused there
    if (!user?.blockedAt || user.emailVerified) return undefined;
    if (ctx.path === '/send-verification-email')
      return ctx.json({ status: true });
    const password = (ctx.body as { password?: unknown }).password;
    const hash = user.accounts[0]?.password;
    if (
      typeof password === 'string' &&
      hash &&
      (await ctx.context.password.verify({ hash, password }))
    ) {
      throw APIError.from('FORBIDDEN', {
        code: 'USER_BLOCKED',
        message: USER_BLOCKED_MESSAGE,
      });
    }
    return undefined;
  };
