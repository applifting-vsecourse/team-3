import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { ConfirmEmailChange } from '@/core/email/templates/confirm-email-change';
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
export const CONFIRM_EMAIL_CHANGE_SUBJECT = 'Potvrď změnu e-mailu v HobbyHubu';
export const VERIFY_NEW_EMAIL_SUBJECT = 'Ověř novou adresu v HobbyHubu';

export type EmailFlowOptions = {
  emailAndPassword: NonNullable<BetterAuthOptions['emailAndPassword']>;
  emailVerification: NonNullable<BetterAuthOptions['emailVerification']>;
  sendChangeEmailConfirmation: NonNullable<
    NonNullable<BetterAuthOptions['user']>['changeEmail']
  >['sendChangeEmailConfirmation'];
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
    sendVerificationEmail: async ({ user, url }): Promise<void> => {
      // a verified account here is changing its address (QA-A291): BetterAuth sends the new
      // address with the user as they are; a sign-up or a resend is never verified yet
      const isNewAddress = user.emailVerified;
      const html = await renderEmail(VerifyEmail, { url, isNewAddress });
      await emailProvider.sendEmail(
        user.email,
        isNewAddress ? VERIFY_NEW_EMAIL_SUBJECT : VERIFY_EMAIL_SUBJECT,
        html,
      );
    },
  },
  // QA-A291: a verified account first confirms the change at its current address, only then
  // the new one gets its verification (BetterAuth's change-email-confirmation)
  sendChangeEmailConfirmation: async ({
    user,
    newEmail,
    url,
  }): Promise<void> => {
    const html = await renderEmail(ConfirmEmailChange, { newEmail, url });
    await emailProvider.sendEmail(
      user.email,
      CONFIRM_EMAIL_CHANGE_SUBJECT,
      html,
    );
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
  Pick<EmailFlowOptions, 'emailAndPassword' | 'emailVerification'> & {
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
      sendChangeEmailConfirmation: flows.sendChangeEmailConfirmation,
    },
  },
});
