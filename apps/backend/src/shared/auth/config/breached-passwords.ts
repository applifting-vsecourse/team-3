import { PASSWORD_COMPROMISED_MESSAGE } from '@/shared/auth/domain/password-policy';
import type { Config } from '@/shared/config/config.service';
import { Logger } from '@nestjs/common';
import { haveIBeenPwned } from 'better-auth/plugins';

type BreachCheckEnv = Pick<Config, 'pwnedPasswordsCheck' | 'nodeEnv'>;

/**
 * #153: whether new passwords are checked against Have I Been Pwned. On in
 * production unless PWNED_PASSWORDS_CHECK says otherwise; off in tests and
 * local development, which then never go to the network for it.
 */
export const pwnedPasswordsCheckEnabled = (config: BreachCheckEnv): boolean => {
  const setting = config.pwnedPasswordsCheck?.trim().toLowerCase();
  if (setting === 'true') return true;
  if (setting === 'false') return false;
  return config.nodeEnv === 'production';
};

/**
 * #153: refuses a password that is in a known data breach — on sign-up,
 * password change and reset (NIST 800-63B-4, ASVS 6.2.12; GitHub, Clerk and
 * Stytch do the same). BetterAuth's own plugin: it runs when the password is
 * hashed, so after our rules (B-010), and sends Have I Been Pwned only the
 * first 5 characters of the password's SHA-1 (k-anonymity). A breached one
 * gets 400 `PASSWORD_COMPROMISED` with the message in Czech.
 *
 * It fails open (QA-A034): while Have I Been Pwned can't be reached or doesn't answer within
 * `BREACH_CHECK_TIMEOUT_MS`, the password is set without the check and a warning is logged —
 * an outage of somebody else's service must not stop sign-up and password resets with a 500.
 * NIST 800-63B-4 asks for the comparison, not for an online service; GitHub and 1Password go on
 * when it is down. Our own rules (B-010) and the strength meter (#169) still hold.
 * PWNED_PASSWORDS_CHECK=false turns the check off.
 *
 * Not part of betterAuthCoreConfig: it has no database schema, and the
 * migration CLI shouldn't depend on the network.
 */
export const breachedPasswordsPlugin = (
  config: BreachCheckEnv,
): ReturnType<typeof haveIBeenPwned> => {
  const plugin = haveIBeenPwned({
    enabled: pwnedPasswordsCheckEnabled(config),
    customPasswordCompromisedMessage: PASSWORD_COMPROMISED_MESSAGE,
  });
  const init = plugin.init;
  if (!init) return plugin;
  return {
    ...plugin,
    init(context): ReturnType<typeof init> {
      const original = context.password.hash;
      const checked = init(context) as {
        context?: { password?: { hash?: Hash } };
      };
      const checkedHash = checked.context?.password?.hash;
      if (!checkedHash) return checked as ReturnType<typeof init>;
      return {
        context: {
          password: {
            ...context.password,
            hash: hashFailingOpen(checkedHash, original),
          },
        },
      } as ReturnType<typeof init>;
    },
  };
};

type Hash = (password: string) => Promise<string>;

/** How long sign-up waits for Have I Been Pwned before going on without it (QA-A034). */
export const BREACH_CHECK_TIMEOUT_MS = 3000;

const logger = new Logger('BreachedPasswords');

const TIMED_OUT = Symbol('timed out');

/**
 * The plugin's error when the service couldn't be asked, not its refusal of a breached one. Its
 * text is better-auth 1.7's haveIBeenPwned plugin (`Failed to check password. Status: …`), the
 * only way to tell the two apart: check it after upgrading better-auth (review #697).
 */
const isCheckFailure = (error: unknown): boolean =>
  error instanceof Error &&
  (error as { status?: unknown }).status === 'INTERNAL_SERVER_ERROR' &&
  /Failed to check password/.test(error.message);

/**
 * The plugin's hash with the check, falling back to the plain hash when Have I Been Pwned
 * fails or is slow. A breached password is still refused: only a failed check goes on.
 */
export const hashFailingOpen =
  (checked: Hash, plain: Hash, timeoutMs = BREACH_CHECK_TIMEOUT_MS): Hash =>
  async (password) => {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
    });
    try {
      const result = await Promise.race([checked(password), timeout]);
      if (result !== TIMED_OUT) return result;
      logger.warn(
        `Have I Been Pwned neodpověděl do ${timeoutMs} ms, heslo bez kontroly úniků.`,
      );
    } catch (error) {
      if (!isCheckFailure(error)) throw error;
      logger.warn(
        `Have I Been Pwned není dostupný (${(error as Error).message}), heslo bez kontroly úniků.`,
      );
    } finally {
      clearTimeout(timer);
    }
    return plain(password);
  };
