import { toPlainText } from 'react-email';
import type { EmailService } from './interfaces/email-service.interface';

export type EmailContent = { html: string; text: string };

/** Every transport receives the same HTML and text content. */
export abstract class EmailSender implements EmailService {
  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.sendContent(to, subject, { html, text: toPlainText(html) });
    } catch (error) {
      // Transport failures can include the recipient or the SMTP conversation.
      if (process.env.NODE_ENV === 'production') {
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
