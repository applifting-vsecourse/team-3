import { seedMailer } from './seed-mailer';

const link =
  '<a href="https://hobbyhub.example/api/auth/verify-email?token=secret-token">Ověřit</a>';

const logged = (): string =>
  jest.mocked(console.log).mock.calls.flat().join('\n');

describe('seedMailer', () => {
  beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('logs only a static event when seeding accounts in production', async () => {
    await seedMailer({ nodeEnv: 'production' }).sendEmail(
      'petra.novakova@example.com',
      'Ověř si e-mail v HobbyHubu',
      link,
    );

    expect(logged()).toBe(JSON.stringify({ event: 'email_console_transport' }));
  });

  it('locally logs the whole e-mail', async () => {
    await seedMailer({ nodeEnv: 'development' }).sendEmail(
      'petra.novakova@example.com',
      'Ověř si e-mail v HobbyHubu',
      link,
    );

    expect(logged()).toContain('secret-token');
  });
});
