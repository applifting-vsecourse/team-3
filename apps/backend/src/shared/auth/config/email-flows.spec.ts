import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { Config } from '@/shared/config/config.service';
import { mock } from 'jest-mock-extended';
import { betterAuthCoreConfig } from './better-auth.config';
import {
  CHANGE_EMAIL_CONFIRM_SUBJECT,
  CHANGE_EMAIL_VERIFY_SUBJECT,
  EMAIL_VERIFICATION_TTL_SECONDS,
  emailFlowOptions,
  EXISTING_ACCOUNT_SUBJECT,
  PASSWORD_RESET_TTL_SECONDS,
  RESET_PASSWORD_SUBJECT,
  VERIFY_EMAIL_SUBJECT,
  withEmailFlows,
} from './email-flows';

// The React Email templates are replaced: rendering them isn't what's tested.
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(
    async (_template: unknown, props: { url: string }) =>
      `<a href="${props.url}">`,
  ),
}));
jest.mock('@/core/email/templates/reset-password', () => ({
  ResetPassword: 'ResetPassword',
}));
jest.mock('@/core/email/templates/change-email', () => ({
  ChangeEmail: 'ChangeEmail',
}));
jest.mock('@/core/email/templates/existing-account', () => ({
  ExistingAccount: 'ExistingAccount',
}));
jest.mock('@/core/email/templates/verify-email', () => ({
  VerifyEmail: 'VerifyEmail',
}));

// better-auth is ESM-only, which Jest can't load: only what the core config
// calls while it is built is replaced.
jest.mock('better-auth/api', () => ({
  APIError: class extends Error {},
  createAuthMiddleware: (handler: unknown): unknown => handler,
}));
jest.mock('better-auth/plugins', () => ({
  username: (): { id: string } => ({ id: 'username' }),
}));

const config = {
  frontendUrl: 'https://hobbyhub.example',
  frontendResetPasswordUrl: 'reset-password',
} as Config;

const user = { id: 'u1', name: 'Jakub', email: 'jakub@example.com' } as never;

describe('emailFlowOptions', () => {
  it('the verification link works for 24 hours and is sent on sign-up', () => {
    const { emailVerification } = emailFlowOptions(
      config,
      mock<EmailService>(),
    );

    expect(emailVerification.expiresIn).toBe(EMAIL_VERIFICATION_TTL_SECONDS);
    expect(EMAIL_VERIFICATION_TTL_SECONDS).toBe(86_400);
    expect(emailVerification.sendOnSignUp).toBe(true);
    expect(emailVerification.autoSignInAfterVerification).toBe(true);
  });

  it('sends a reset link that BetterAuth checks before redirecting to the configured page', async () => {
    const email = mock<EmailService>();
    const { emailAndPassword } = emailFlowOptions(config, email);

    expect(emailAndPassword.resetPasswordTokenExpiresIn).toBe(
      PASSWORD_RESET_TTL_SECONDS,
    );
    // the e-mail says „Platí hodinu.“ and /zapomenute-heslo „Odkaz platí 1 hodinu.“
    expect(PASSWORD_RESET_TTL_SECONDS).toBe(3600);
    expect(emailAndPassword.revokeSessionsOnPasswordReset).toBe(true);
    await emailAndPassword.sendResetPassword!(
      {
        user,
        url: 'https://api.example/api/auth/reset-password/t0k3n?callbackURL=https%3A%2F%2Fother.example',
        token: 't0k3n',
      },
      undefined,
    );
    expect(email.sendEmail).toHaveBeenCalledWith(
      'jakub@example.com',
      RESET_PASSWORD_SUBJECT,
      expect.stringContaining(
        'https://api.example/api/auth/reset-password/t0k3n?callbackURL=https%3A%2F%2Fhobbyhub.example%2Freset-password',
      ),
    );
  });

  it('a sign-up on a taken address tells its owner how to get in, with a password of their own (QA-A384)', async () => {
    const email = mock<EmailService>();
    const { emailAndPassword } = emailFlowOptions(config, email);

    await emailAndPassword.onExistingUserSignUp!({ user }, undefined);

    expect(email.sendEmail).toHaveBeenCalledWith(
      'jakub@example.com',
      EXISTING_ACCOUNT_SUBJECT,
      expect.stringContaining('https://hobbyhub.example/zapomenute-heslo'),
    );
  });

  it('a change of the e-mail is confirmed on the old address first (QA-A291)', async () => {
    const email = mock<EmailService>();
    const { changeEmail } = emailFlowOptions(config, email);

    await changeEmail.sendChangeEmailConfirmation!(
      {
        user,
        newEmail: 'novy@example.com',
        url: 'https://api.example/verify?token=t',
        token: 't',
      },
      undefined,
    );

    expect(email.sendEmail).toHaveBeenCalledWith(
      'jakub@example.com',
      CHANGE_EMAIL_CONFIRM_SUBJECT,
      expect.stringContaining('https://api.example/verify?token=t'),
    );
  });

  it("the new address gets its own e-mail, not the sign-up's „Vítej“ (QA-A291)", async () => {
    const email = mock<EmailService>();
    const { emailVerification } = emailFlowOptions(config, email);
    // only a verified account changes its e-mail: told without reading BetterAuth's token
    await emailVerification.sendVerificationEmail!(
      {
        user: {
          ...(user as object),
          email: 'novy@example.com',
          emailVerified: true,
        } as never,
        url: 'https://api.example/verify?token=x',
        token: 'x',
      },
      undefined,
    );

    expect(email.sendEmail).toHaveBeenCalledWith(
      'novy@example.com',
      CHANGE_EMAIL_VERIFY_SUBJECT,
      expect.any(String),
    );
  });

  it('the old address leads back marked, the new one to „E-mail je ověřený“ (review #702)', async () => {
    const email = mock<EmailService>();
    const { changeEmail, emailVerification } = emailFlowOptions(config, email);
    const callback = 'https://hobbyhub.example/email-overen?from=%2Fprofil';
    const linkIn = (call: number): URL =>
      new URL(/href="([^"]+)"/.exec(email.sendEmail.mock.calls[call]![2])![1]);

    await changeEmail.sendChangeEmailConfirmation!(
      {
        user,
        newEmail: 'novy@example.com',
        url: `https://api.example/verify-email?token=t&callbackURL=${encodeURIComponent(callback)}`,
        token: 't',
      },
      undefined,
    );
    const confirmed = linkIn(0).searchParams.get('callbackURL')!;
    expect(linkIn(0).searchParams.get('token')).toBe('t');
    expect(confirmed).toBe(`${callback}&zmena=potvrzena`);

    // BetterAuth passes the old address's callback on to the new address's link
    await emailVerification.sendVerificationEmail!(
      {
        user: {
          ...(user as object),
          email: 'novy@example.com',
          emailVerified: true,
        } as never,
        url: `https://api.example/verify-email?token=v&callbackURL=${encodeURIComponent(confirmed)}`,
        token: 'v',
      },
      undefined,
    );
    expect(linkIn(1).searchParams.get('token')).toBe('v');
    expect(linkIn(1).searchParams.get('callbackURL')).toBe(callback);
  });

  it('„Účet už máš“ goes at most once an hour to an address, so nobody floods it (review #702)', async () => {
    const email = mock<EmailService>();
    let clock = 0;
    const { emailAndPassword } = emailFlowOptions(config, email, () => clock);

    await emailAndPassword.onExistingUserSignUp!({ user }, undefined);
    clock = 59 * 60 * 1000;
    await emailAndPassword.onExistingUserSignUp!({ user }, undefined);
    expect(email.sendEmail).toHaveBeenCalledTimes(1);

    clock = 61 * 60 * 1000;
    await emailAndPassword.onExistingUserSignUp!({ user }, undefined);
    expect(email.sendEmail).toHaveBeenCalledTimes(2);
  });

  it('the verification e-mail carries the link BetterAuth made', async () => {
    const email = mock<EmailService>();
    const { emailVerification } = emailFlowOptions(config, email);

    await emailVerification.sendVerificationEmail!(
      { user, url: 'https://api.example/verify?token=abc', token: 'abc' },
      undefined,
    );
    expect(email.sendEmail).toHaveBeenCalledWith(
      'jakub@example.com',
      VERIFY_EMAIL_SUBJECT,
      expect.stringContaining('https://api.example/verify?token=abc'),
    );
  });

  it('the subjects are Czech, like the app (DESIGN.md › Copy)', () => {
    expect(VERIFY_EMAIL_SUBJECT).toBe('Ověř si e-mail v HobbyHubu');
    expect(RESET_PASSWORD_SUBJECT).toBe('Nové heslo do HobbyHubu');
  });
});

describe('withEmailFlows', () => {
  it('keeps the reset e-mail and the rest of the core config', () => {
    const core = {
      emailAndPassword: { enabled: true },
      user: { additionalFields: { role: { type: 'string' as const } } },
    };
    const flows = emailFlowOptions(config, mock<EmailService>());

    const options = withEmailFlows(core, flows);

    expect(options.emailAndPassword.sendResetPassword).toBe(
      flows.emailAndPassword.sendResetPassword,
    );
    expect(options.emailAndPassword.enabled).toBe(true);
    expect(options.emailVerification.expiresIn).toBe(86_400);
    expect(options.emailVerification.autoSignInAfterVerification).toBe(true);
    expect(options.user?.additionalFields).toBe(core.user.additionalFields);
    // the change of the e-mail, confirmed on the old address (QA-A291)
    expect(options.user?.changeEmail?.sendChangeEmailConfirmation).toBe(
      flows.changeEmail.sendChangeEmailConfirmation,
    );
  });

  it('a changed e-mail starts to count only once the new address is verified (B-015)', () => {
    const options = withEmailFlows(
      betterAuthCoreConfig,
      emailFlowOptions(config, mock<EmailService>()),
    );

    // never switched at once, not even on an account whose e-mail isn't verified
    // yet: BetterAuth sends the link to the new address and the old one keeps
    // working until it's opened
    expect(options.user?.changeEmail).toEqual({
      enabled: true,
      updateEmailWithoutVerification: false,
      // and the old address confirms it first (QA-A291)
      sendChangeEmailConfirmation: expect.any(Function),
    });
    expect(options.emailVerification.sendVerificationEmail).toEqual(
      expect.any(Function),
    );
  });
});
