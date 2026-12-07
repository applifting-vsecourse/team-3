export type EmailOptions = {
  /** Extra headers, e.g. `List-Unsubscribe` of a notification e-mail (QA-A059). */
  headers?: Record<string, string>;
};

export interface EmailService {
  sendEmail(
    to: string,
    subject: string,
    html: string,
    options?: EmailOptions,
  ): Promise<void>;
}
