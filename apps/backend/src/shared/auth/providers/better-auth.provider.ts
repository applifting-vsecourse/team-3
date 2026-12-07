import { apiDocsEnabled } from '@/core/api-docs/api-docs-enabled';
import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { PrismaService } from '@/core/prisma/prisma.service';
import { betterAuthCoreConfig } from '@/shared/auth/config/better-auth.config';
import {
  refuseBlockedBeforeVerification,
  refuseBlockedSessions,
} from '@/shared/auth/config/blocked-sign-in';
import { breachedPasswordsPlugin } from '@/shared/auth/config/breached-passwords';
import {
  emailFlowOptions,
  withEmailFlows,
} from '@/shared/auth/config/email-flows';
import { rateLimitOptions } from '@/shared/auth/config/rate-limit';
import { socialSignInOptions } from '@/shared/auth/config/social-sign-in';
import { Config } from '@/shared/config/config.service';
import { Inject, Provider } from '@nestjs/common';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { createAuthMiddleware } from 'better-auth/api';
import { openAPI } from 'better-auth/plugins';

/** QA-A261: a blocked account with an unverified e-mail hears it is blocked, not „Ověř si e-mail“. */
const blockedAccountsPlugin = (
  prismaService: PrismaService,
): BetterAuthPlugin => {
  const refuse = refuseBlockedBeforeVerification(prismaService);
  return {
    id: 'blocked-accounts',
    hooks: {
      before: [
        {
          matcher: (ctx) =>
            ctx.path === '/sign-in/email' ||
            ctx.path === '/send-verification-email',
          handler: createAuthMiddleware(async (ctx) => refuse(ctx)),
        },
      ],
    },
  };
};

const createAuth = (
  prismaService: PrismaService,
  config: Config,
  emailProvider: EmailService,
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
) =>
  betterAuth({
    // Setup that affects the database is in the core config, so the migration
    // CLI sees it too; the e-mail flows are merged into it (withEmailFlows).
    ...withEmailFlows(
      betterAuthCoreConfig,
      emailFlowOptions(config, emailProvider),
    ),
    // Without this better-auth can only guess its own URL from the request,
    // which breaks callbacks and links built outside a request (e.g. the seed).
    baseURL: config.backendUrl,
    database: prismaAdapter(prismaService, {
      provider: 'postgresql',
    }),
    // the core config's hooks, and a blocked account gets no new session (PO 26. 11., N-7)
    databaseHooks: {
      ...betterAuthCoreConfig.databaseHooks,
      session: {
        create: { before: refuseBlockedSessions(prismaService) },
      },
    },
    trustedOrigins: [config.frontendUrl],
    // Google, when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set (#154);
    // its errors end on /login, not on BetterAuth's English page (#198)
    ...socialSignInOptions(config),
    rateLimit: rateLimitOptions,
    plugins: [
      ...(betterAuthCoreConfig.plugins ?? []),
      // passwords from data breaches are refused, in production (#153)
      breachedPasswordsPlugin(config),
      blockedAccountsPlugin(prismaService),
      // the reference page at /api/auth/reference, off in production (N-9)
      ...(apiDocsEnabled(config) ? [openAPI()] : []),
    ],
  });

export type BetterAuth = ReturnType<typeof createAuth>;

export const betterAuthProvider: Provider = {
  provide: 'BetterAuth',
  useFactory: (
    prismaService: PrismaService,
    config: Config,
    emailProvider: EmailService,
  ) => createAuth(prismaService, config, emailProvider),
  inject: [PrismaService, Config, 'EmailService'],
};

export const InjectBetterAuth = Inject('BetterAuth');
