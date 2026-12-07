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
    );
    expect(mockSend.mock.calls[0]![0].text).toContain('Ověř si e-mail');
  });
});
