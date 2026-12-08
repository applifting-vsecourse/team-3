import { ConsoleLogger } from '@nestjs/common';
import { toPlainText } from 'react-email';
import type {
  EmailOptions,
  EmailService,
} from './interfaces/email-service.interface';

export type EmailContent = {
  html: string;
  text: string;
  headers?: Record<string, string>;
};

const logger = new ConsoleLogger('Email', { json: true });

const CODE = /^[A-Za-z_]{1,40}$/;

/**
 * What a failed send may tell in production (#51, review #614): the provider's
 * fixed error code (Resend's `name`, nodemailer's `code`) and its HTTP or SMTP
 * status. Never the message: it can carry the address or the SMTP conversation.
 */
export function deliveryFailure(error: unknown): {
  code: string | null;
  statusCode: number | null;
} {
  const fields =
    typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)
      : {};
  const code = [fields.code, fields.name].find(
    (value): value is string =>
      typeof value === 'string' && CODE.test(value) && value !== 'Error',
  );
  const statusCode = [fields.statusCode, fields.responseCode].find(
    (value): value is number => typeof value === 'number',
  );
  return { code: code ?? null, statusCode: statusCode ?? null };
}

/** Every transport receives the same HTML and text content. */
export abstract class EmailSender implements EmailService {
  async sendEmail(
    to: string,
    subject: string,
    html: string,
    options?: EmailOptions,
  ): Promise<void> {
    try {
      await this.sendContent(to, subject, {
        html,
        text: toPlainText(html),
        ...(options?.headers ? { headers: options.headers } : {}),
      });
    } catch (error) {
      // Transport failures can include the recipient or the SMTP conversation.
      if (process.env.NODE_ENV === 'production') {
        // a wrong key, a used-up quota or an unverified sender tell apart without personal data
        logger.error({
          event: 'email_failed',
          provider: this.constructor.name,
          ...deliveryFailure(error),
        });
        // eslint-disable-next-line preserve-caught-error -- A provider cause may contain personal data.
        throw new Error('Email delivery failed');
      }
      throw error;
    }
  }

  protected abstract sendContent(
    to: string,
    subject: string,
    content: EmailContent,
  ): Promise<void>;
}
