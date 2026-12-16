import { createHmac, timingSafeEqual } from 'node:crypto';
import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { EMAIL_GROUPS, EmailGroup, emailGroupOf } from './email-preferences';

/**
 * One-click unsubscribe from a kind of e-mail (QA-A059): Gmail and Yahoo want it from bulk
 * senders since 2/2024 (RFC 8058, `List-Unsubscribe` + `List-Unsubscribe-Post`), and a promoted
 * event is a commercial message, which must carry a simple free way to refuse it (§ 7 of the
 * Czech act 480/2004). As Meetup, Eventbrite and Strava: a signed link turns off the e-mail
 * group of that one message, without signing in. The token is the user, the group and an HMAC of
 * both with the server's secret; it doesn't expire, an old e-mail's link has to keep working.
 */
export type Unsubscribe = { userId: string; group: EmailGroup };

const SIGNATURE_LENGTH = 22; // 132 bits of the SHA-256 HMAC in base64url

const signatureOf = ({ userId, group }: Unsubscribe, secret: string): string =>
  createHmac('sha256', secret)
    .update(`email-unsubscribe:${userId}:${group}`)
    .digest('base64url')
    .slice(0, SIGNATURE_LENGTH);

export const signUnsubscribe = (
  unsubscribe: Unsubscribe,
  secret: string,
): string =>
  `${unsubscribe.userId}.${unsubscribe.group}.${signatureOf(unsubscribe, secret)}`;

/** What the token unsubscribes from; null for anything we didn't sign. */
export const readUnsubscribe = (
  token: string,
  secret: string,
): Unsubscribe | null => {
  const [userId, group, signature, ...rest] = token.split('.');
  if (rest.length > 0 || !userId || !signature) return null;
  if (!(EMAIL_GROUPS as readonly string[]).includes(group)) return null;
  const unsubscribe = { userId, group: group as EmailGroup };
  const expected = Buffer.from(signatureOf(unsubscribe, secret));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected)
    ? unsubscribe
    : null;
};

/**
 * What a template puts as the footer's „Odhlásit tyhle e-maily“: one e-mail is rendered once for
 * all its recipients, and each gets their own link in its place (`personalUnsubscribe`).
 */
export const UNSUBSCRIBE_LINK_SLOT = 'https://odhlaseni.invalid/hobbyhub';

/** The footer's slot for a kind of e-mail; none where no switch turns it off. */
export const unsubscribeSlotOf = (type: string): string | undefined =>
  emailGroupOf(type) ? UNSUBSCRIBE_LINK_SLOT : undefined;

/** The app's addresses and the secret that signs the token (`Config`). */
export type UnsubscribeConfig = {
  frontendUrl: string;
  backendUrl: string;
  betterAuthSecret: string;
};

export type PersonalEmail = {
  html: string;
  headers?: Record<string, string>;
};

/**
 * The recipient's own copy: the footer's link to the confirmation page in the app (a link
 * scanner's GET changes nothing), and the headers mail clients use for their own
 * „Odhlásit“ button, which POST straight to the API (RFC 8058). Unchanged for a kind of e-mail
 * no switch turns off (QA-A059).
 */
export const personalUnsubscribe = (
  html: string,
  type: string,
  userId: string,
  config: UnsubscribeConfig,
): PersonalEmail => {
  const group = emailGroupOf(type);
  if (!group) return { html };
  const token = signUnsubscribe({ userId, group }, config.betterAuthSecret);
  const page = new URL(`/odhlasit-emaily/${token}`, config.frontendUrl);
  const api = new URL(`/api/email-unsubscribe/${token}`, config.backendUrl);
  return {
    html: html.split(UNSUBSCRIBE_LINK_SLOT).join(page.toString()),
    headers: {
      'List-Unsubscribe': `<${api.toString()}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
};

/** Sends the recipient's own copy (`personalUnsubscribe`); the 3 arguments as before without a switch. */
export const sendPersonal = (
  email: EmailService,
  mail: { to: string; subject: string; html: string },
  recipient: { type: string; userId: string },
  config: UnsubscribeConfig,
): Promise<void> => {
  const personal = personalUnsubscribe(
    mail.html,
    recipient.type,
    recipient.userId,
    config,
  );
  return personal.headers
    ? email.sendEmail(mail.to, mail.subject, personal.html, {
        headers: personal.headers,
      })
    : email.sendEmail(mail.to, mail.subject, personal.html);
};
