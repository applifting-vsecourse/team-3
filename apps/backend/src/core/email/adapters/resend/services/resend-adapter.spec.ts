import { ConsoleLogger, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { ResendAdapter } from './resend-adapter';

const mockSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: mockSend } })),
}));

describe('Resend sender', () => {
  beforeEach(() => {
    mockSend.mockReset();
    jest.mocked(Resend).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([false, true])(
    'keeps production errors generic when the request rejects: %s',
    async (requestRejects) => {
      jest.replaceProperty(process, 'env', {
        ...process.env,
        NODE_ENV: 'production',
      });
      const logError = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation();
      const error = new Error('Rejected recipient@example.com');
      if (requestRejects) {
        mockSend.mockRejectedValue(error);
      } else {
        mockSend.mockResolvedValue({ error });
      }
      const adapter = new ResendAdapter({
        apiKey: 're_test',
        from: 'sender@example.com',
      });

      const delivery = adapter.sendEmail(
        'recipient@example.com',
        'Test',
        '<p>Body</p>',
      );

      await expect(delivery).rejects.toEqual(
        new Error('Email delivery failed'),
      );
      await expect(delivery).rejects.not.toHaveProperty('cause');
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it('logs the provider code and status in production, never the address (review #614)', async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production',
    });
    const log = jest
      .spyOn(ConsoleLogger.prototype, 'error')
      .mockImplementation();
    mockSend.mockResolvedValue({
      error: {
        name: 'daily_quota_exceeded',
        statusCode: 429,
        message: 'Quota exceeded for recipient@example.com',
      },
    });
    const adapter = new ResendAdapter({
      apiKey: 're_test',
      from: 'sender@example.com',
    });

    await expect(
      adapter.sendEmail('recipient@example.com', 'Test', '<p>Body</p>'),
    ).rejects.toEqual(new Error('Email delivery failed'));

    expect(log).toHaveBeenCalledWith({
      event: 'email_failed',
      provider: 'ResendAdapter',
      code: 'daily_quota_exceeded',
      statusCode: 429,
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain('recipient@');
  });

  it('includes a readable text version with the verification link', async () => {
    mockSend.mockResolvedValue({ error: null });
    const adapter = new ResendAdapter({
      apiKey: 're_test',
      from: 'sender@example.com',
    });
    const html =
      '<p>Ověř si e-mail</p><p><a href="https://example.com/verify?token=abc&amp;from=akce">Ověřit</a></p>';

    await adapter.sendEmail('recipient@example.com', 'Ověření', html);

    expect(Resend).toHaveBeenCalledWith('re_test');
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'recipient@example.com',
        html,
        text: expect.stringContaining(
          'https://example.com/verify?token=abc&from=akce',
        ),
      }),
      expect.objectContaining({ idempotencyKey: expect.any(String) }),
    );
    expect(mockSend.mock.calls[0]![0].text).toContain('Ověř si e-mail');
  });

  it('passes the List-Unsubscribe headers on (QA-A059)', async () => {
    mockSend.mockClear().mockResolvedValue({ error: null });
    const adapter = new ResendAdapter({ apiKey: 're_test', from: 'a@b.cz' });
    const headers = {
      'List-Unsubscribe': '<https://api.example.com/api/email-unsubscribe/t>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    };

    await adapter.sendEmail('r@example.com', 'Akce', '<p>x</p>', { headers });

    expect(mockSend.mock.calls[0]![0].headers).toEqual(headers);
  });

  it('sends no headers when none are given', async () => {
    mockSend.mockClear().mockResolvedValue({ error: null });
    const adapter = new ResendAdapter({ apiKey: 're_test', from: 'a@b.cz' });

    await adapter.sendEmail('r@example.com', 'Ověření', '<p>x</p>');

    expect(mockSend.mock.calls[0]![0]).not.toHaveProperty('headers');
  });

  describe('tries again when Resend is busy (QA-A290)', () => {
    const refusal = (
      name: string,
      statusCode: number | null,
      headers: Record<string, string> | null = null,
    ): object => ({
      data: null,
      error: { name, statusCode, message: name },
      headers,
    });

    it('waits as Resend says after the rate limit, with the same idempotency key', async () => {
      mockSend
        .mockClear()
        .mockResolvedValueOnce(
          refusal('rate_limit_exceeded', 429, { 'retry-after': '2' }),
        )
        .mockResolvedValueOnce({
          data: { id: 'm1' },
          error: null,
          headers: null,
        });
      const sleep = jest.fn().mockResolvedValue(undefined);
      const adapter = new ResendAdapter(
        { apiKey: 're', from: 'a@b.cz' },
        sleep,
      );

      await adapter.sendEmail('r@example.com', 'Akce zrušena', '<p>x</p>');

      expect(mockSend).toHaveBeenCalledTimes(2);
      expect(sleep).toHaveBeenCalledWith(2000);
      const keys = mockSend.mock.calls.map((call) => call[1].idempotencyKey);
      expect(keys[0]).toEqual(expect.any(String));
      expect(keys[1]).toBe(keys[0]);
    });

    it('gives up after three tries and says so', async () => {
      mockSend
        .mockClear()
        .mockResolvedValue(refusal('internal_server_error', 500));
      const sleep = jest.fn().mockResolvedValue(undefined);
      const adapter = new ResendAdapter(
        { apiKey: 're', from: 'a@b.cz' },
        sleep,
      );

      await expect(
        adapter.sendEmail('r@example.com', 'Akce', '<p>x</p>'),
      ).rejects.toThrow('Resend delivery failed');
      expect(mockSend).toHaveBeenCalledTimes(3);
      // without retry-after: 1 s, then 2 s
      expect(sleep.mock.calls).toEqual([[1000], [2000]]);
    });

    it('does not try again what would fail the same', async () => {
      mockSend.mockClear().mockResolvedValue(refusal('validation_error', 422));
      const sleep = jest.fn();
      const adapter = new ResendAdapter(
        { apiKey: 're', from: 'a@b.cz' },
        sleep,
      );

      await expect(
        adapter.sendEmail('bad', 'Akce', '<p>x</p>'),
      ).rejects.toThrow('Resend delivery failed');
      expect(mockSend).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    });

    it.each(['daily_quota_exceeded', 'monthly_quota_exceeded'])(
      'does not try again a used-up quota, though it comes as 429 (%s)',
      async (name) => {
        mockSend.mockClear().mockResolvedValue(refusal(name, 429));
        const sleep = jest.fn();
        const adapter = new ResendAdapter(
          { apiKey: 're', from: 'a@b.cz' },
          sleep,
        );

        await expect(
          adapter.sendEmail('r@example.com', 'Akce', '<p>x</p>'),
        ).rejects.toThrow('Resend delivery failed');
        expect(mockSend).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
      },
    );
  });
});
