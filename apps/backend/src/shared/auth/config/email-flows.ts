import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { ChangeEmail } from '@/core/email/templates/change-email';
import { ExistingAccount } from '@/core/email/templates/existing-account';
import { ResetPassword } from '@/core/email/templates/reset-password';
import { VerifyEmail } from '@/core/email/templates/verify-email';
import { Config } from '@/shared/config/config.service';
import type { BetterAuthOptions } from 'better-auth/types';

/** How long the link in the verification e-mail works (B-011: 24 hours). */
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;
/** How long a password-reset link works. */
export const PASSWORD_RESET_TTL_SECONDS = 60 * 60;

/** Subjects of the account e-mails: Czech and „ty“, like the app (DESIGN.md › Copy). */
export const VERIFY_EMAIL_SUBJECT = 'Ověř si e-mail v HobbyHubu';
export const RESET_PASSWORD_SUBJECT = 'Nové heslo do HobbyHubu';
export const EXISTING_ACCOUNT_SUBJECT = 'Účet v HobbyHubu už máš';
export const CHANGE_EMAIL_CONFIRM_SUBJECT = 'Změna e-mailu v HobbyHubu';
export const CHANGE_EMAIL_VERIFY_SUBJECT = 'Potvrď novou adresu v HobbyHubu';

/**
 * BetterAuth's verification link of a changed address carries `requestType` in its token (a
 * JWT; only read here to pick the e-mail, BetterAuth itself checks it when it is opened).
 */
export const isChangeEmailToken = (token: string): boolean => {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'),
    ) as { requestType?: unknown };
    return payload.requestType === 'change-email-verification';
  } catch {
    return false;
  }
};

type ChangeEmailOptions = NonNullable<
  NonNullable<BetterAuthOptions['user']>['changeEmail']
>;

export type EmailFlowOptions = {
  emailAndPassword: NonNullable<BetterAuthOptions['emailAndPassword']>;
  emailVerification: NonNullable<BetterAuthOptions['emailVerification']>;
  changeEmail: Pick<ChangeEmailOptions, 'sendChangeEmailConfirmation'>;
};

/** E-mail verification and password reset: the links and the e-mails with them. */
export const emailFlowOptions = (
  config: Config,
  emailProvider: EmailService,
): EmailFlowOptions => ({
  emailAndPassword: {
    enabled: true,
    resetPasswordTokenExpiresIn: PASSWORD_RESET_TTL_SECONDS,
    // a forgotten password is often reset because the account is at risk:
    // the new password signs out every other session
    revokeSessionsOnPasswordReset: true,
    // QA-A384 (account pre-hijacking): a sign-up on a taken address keeps answering as any other
    // (no telling which addresses have an account), but the owner hears how to get in: setting
    // a password of their own, which replaces one set by someone who used their address
    onExistingUserSignUp: async ({ user }): Promise<void> => {
      const url = new URL('/zapomenute-heslo', config.frontendUrl).toString();
      const html = await renderEmail(ExistingAccount, { url });
      await emailProvider.sendEmail(user.email, EXISTING_ACCOUNT_SUBJECT, html);
    },
    sendResetPassword: async ({ user, url }): Promise<void> => {
      // BetterAuth checks the link before redirecting to the form. Its
      // destination comes from our config, regardless of the request body.
      const link = new URL(url);
      link.searchParams.set(
        'callbackURL',
        `${config.frontendUrl}/${config.frontendResetPasswordUrl}`,
      );
      const html = await renderEmail(ResetPassword, { url: link.href });
      await emailProvider.sendEmail(user.email, RESET_PASSWORD_SUBJECT, html);
    },
  },
  emailVerification: {
    expiresIn: EMAIL_VERIFICATION_TTL_SECONDS,
    sendOnSignUp: true,
    // PO 16. 11., #300: registration stays anonymous until the link verifies it.
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url, token }): Promise<void> => {
      // the new address of a confirmed change: its own e-mail, not the sign-up's (QA-A291)
      if (isChangeEmailToken(token)) {
        const html = await renderEmail(ChangeEmail, {
          url,
          newEmail: user.email,
          step: 'verify',
        });
        await emailProvider.sendEmail(
          user.email,
          CHANGE_EMAIL_VERIFY_SUBJECT,
          html,
        );
        return;
      }
      const html = await renderEmail(VerifyEmail, { url });
      await emailProvider.sendEmail(user.email, VERIFY_EMAIL_SUBJECT, html);
    },
  },
  changeEmail: {
    // QA-A291: the old address confirms a change first, so it never moves away unnoticed
    sendChangeEmailConfirmation: async ({
      user,
      newEmail,
      url,
    }): Promise<void> => {
      const html = await renderEmail(ChangeEmail, {
        url,
        newEmail,
        step: 'confirm',
      });
      await emailProvider.sendEmail(
        user.email,
        CHANGE_EMAIL_CONFIRM_SUBJECT,
        html,
      );
    },
  },
});

/**
 * The core config with the e-mail flows added. The flows are merged in last:
 * the core config used to be spread after them and replaced
 * `emailAndPassword`, which silently dropped `sendResetPassword`.
 */
export const withEmailFlows = <T extends BetterAuthOptions>(
  core: T,
  flows: EmailFlowOptions,
): T &
  Omit<EmailFlowOptions, 'changeEmail'> & {
    user: NonNullable<BetterAuthOptions['user']>;
  } => ({
  ...core,
  emailAndPassword: { ...core.emailAndPassword, ...flows.emailAndPassword },
  emailVerification: { ...core.emailVerification, ...flows.emailVerification },
  user: {
    ...core.user,
    changeEmail: {
      enabled: true,
      ...core.user?.changeEmail,
      ...flows.changeEmail,
    },
  },
});
