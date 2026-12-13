import { randomUUID } from 'node:crypto';
import { ResendConfig } from '@/core/email/adapters/resend/interfaces/resend-config.interface';
import { EmailContent, EmailSender } from '@/core/email/email-sender';
import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

/**
 * A refusal worth trying again (QA-A290): the rate limit (Resend's default is 2 requests a
 * second, a group announcement or a cancellation goes to dozens one after another) and the
 * provider's own failures. Anything else (an invalid address, a bad key) fails the same again,
 * and so does a used-up daily or monthly quota, which Resend answers with 429 too.
 */
const isTransient = (error: {
  name: string;
  statusCode: number | null;
}): boolean =>
  !error.name.endsWith('_quota_exceeded') &&
  (error.name === 'rate_limit_exceeded' ||
    error.statusCode === 429 ||
    (error.statusCode !== null && error.statusCode >= 500));

const ATTEMPTS = 3;
/** The wait before the next try when Resend doesn't say (`retry-after`): 1 s, then 2 s. */
const BACKOFF_MS = 1000;
/** Never longer per try: the e-mails go out after the response, but in one queue. */
const MAX_WAIT_MS = 5000;

const waitOf = (
  headers: Record<string, string> | null,
  attempt: number,
): number => {
  const seconds = Number(headers?.['retry-after']);
  const ms =
    Number.isFinite(seconds) && seconds >= 0
      ? seconds * 1000
      : BACKOFF_MS * 2 ** (attempt - 1);
  return Math.min(ms, MAX_WAIT_MS);
};

@Injectable()
export class ResendAdapter extends EmailSender {
  private readonly logger = new Logger(ResendAdapter.name);
  private readonly client: Resend;

  constructor(
    private readonly config: ResendConfig,
    /** For tests: the wait between tries. */
    private readonly sleep = (ms: number): Promise<void> =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {
    super();
    this.client = new Resend(config.apiKey);
  }

  protected async sendContent(
    to: string,
    subject: string,
    { html, text, headers }: EmailContent,
  ): Promise<void> {
    // one key for all tries: a try that reached Resend before failing is not sent twice
    const idempotencyKey = randomUUID();
    for (let attempt = 1; ; attempt++) {
      const result = await this.client.emails.send(
        {
          from: this.config.from,
          to,
          subject,
          html,
          text,
          ...(headers ? { headers } : {}),
        },
        { idempotencyKey },
      );
      const { error } = result;
      if (!error) return;
      if (attempt < ATTEMPTS && isTransient(error)) {
        await this.sleep(waitOf(result.headers, attempt));
        continue;
      }
      if (process.env.NODE_ENV !== 'production') {
        this.logger.error(`Resend delivery failed: ${error.message}`, error);
      }
      // the code and the status stay on the error for the production log (review #614)
      throw Object.assign(
        new Error(`Resend delivery failed: ${error.message}`),
        {
          code: error.name,
          statusCode: error.statusCode,
        },
      );
    }
  }
}
