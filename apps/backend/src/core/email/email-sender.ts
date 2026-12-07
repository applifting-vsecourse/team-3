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

/** Every transport receives the same HTML and text content. */
export abstract class EmailSender implements EmailService {
  sendEmail(
    to: string,
    subject: string,
    html: string,
    options?: EmailOptions,
  ): Promise<void> {
    return this.sendContent(to, subject, {
      html,
      text: toPlainText(html),
      ...(options?.headers ? { headers: options.headers } : {}),
    });
  }

  protected abstract sendContent(
    to: string,
    subject: string,
    content: EmailContent,
  ): Promise<void>;
}
