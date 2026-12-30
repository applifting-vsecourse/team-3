import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  EmailClaim,
  PromotionNotificationRepository,
} from '@/modules/notification/repositories/promotion-notification.repository';
import { Config } from '@/shared/config/config.service';
import { Logger } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { PromotionNotificationService } from './promotion-notification.service';

jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async () => '<html>mail</html>'),
}));

const now = new Date('2026-12-01T10:00:00.000Z');
const daysAgo = (days: number): Date =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

const event = {
  id: 'e1',
  title: 'Volejbal na Ladronce',
  startsAt: new Date('2026-12-05T16:00:00.000Z'),
  address: 'Ladronka',
  activityName: 'Volejbal',
};

/**
 * The repository over an in-memory weekly log: `claimEmail` hands the last promotion e-mail
 * of the user to the service's rule, as the real one does under the user's lock.
 */
const setup = ({
  enabled = true,
  lastSent = new Map<string, Date>(),
}: { enabled?: boolean; lastSent?: Map<string, Date> } = {}): {
  repository: MockProxy<PromotionNotificationRepository>;
  email: MockProxy<EmailService>;
  service: PromotionNotificationService;
  background: BackgroundWork;
} => {
  const repository = mock<PromotionNotificationRepository>();
  const email = mock<EmailService>();
  repository.findDue.mockResolvedValue([
    { id: 'pr1', eventId: 'e1', notifiedAt: null },
  ]);
  repository.notifyAudience.mockResolvedValue(3);
  repository.findEvent.mockResolvedValue(event);
  repository.findEmailRecipients.mockResolvedValue([
    { id: 'u1', email: 'u1@x.cz', emailRecommendations: true },
    { id: 'u2', email: 'u2@x.cz', emailRecommendations: false },
    { id: 'u3', email: 'u3@x.cz', emailRecommendations: true },
  ]);
  repository.isEmailSettled.mockResolvedValue(false);
  repository.isDue.mockResolvedValue(true);
  repository.claimEmail.mockImplementation(
    async ({ userId }, at, allowed): Promise<EmailClaim> =>
      allowed(lastSent.get(userId) ?? null)
        ? { kind: 'claimed', claimToken: `t-${userId}` }
        : { kind: 'limited' },
  );
  email.sendEmail.mockResolvedValue(undefined);
  const background = new BackgroundWork();
  const service = new PromotionNotificationService(
    repository,
    email,
    {
      premiumEnabled: enabled,
      frontendUrl: 'https://hobbyhub.test',
      backendUrl: 'https://hobbyhub.test',
      betterAuthSecret: 'test-secret',
    } as Config,
    background,
  );
  return { repository, email, service, background };
};

describe('PromotionNotificationService (#104)', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('tells the audience once, then e-mails those with the switch on', async () => {
    const { repository, email, service } = setup();

    await service.run(() => now);

    expect(repository.notifyAudience).toHaveBeenCalledWith('pr1', now);
    expect(repository.findEmailRecipients).toHaveBeenCalledWith('e1', now);
    expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual([
      'u1@x.cz',
      'u3@x.cz',
    ]);
    expect(email.sendEmail).toHaveBeenCalledWith(
      'u1@x.cz',
      'Promovaná akce podle tvých zájmů kousek od tebe: Volejbal na Ladronce',
      '<html>mail</html>',
      // a commercial message: one click turns these off (QA-A059, § 7 of 480/2004)
      {
        headers: {
          'List-Unsubscribe': expect.stringMatching(
            /^<https:\/\/hobbyhub\.test\/api\/email-unsubscribe\/u1\.emailRecommendations\./,
          ) as string,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      },
    );
    expect(repository.markSent).toHaveBeenCalledWith(
      'event-promoted:pr1:u1',
      't-u1',
      now,
    );
    expect(repository.markEmailed).toHaveBeenCalledWith('pr1', now);
  });

  it('at most one promotion e-mail a week: who got one 3 days ago gets only the upozornění', async () => {
    const { email, service } = setup({
      lastSent: new Map([
        ['u1', daysAgo(3)],
        ['u3', daysAgo(8)],
      ]),
    });

    await service.run(() => now);

    expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual(['u3@x.cz']);
  });

  it('a deploy during the batch: the promotion stays unfinished, so the rest goes after the start', async () => {
    const { repository, email, service, background } = setup();
    email.sendEmail.mockImplementationOnce(async () => {
      background.onModuleDestroy();
    });

    await service.run(() => now);

    expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual(['u1@x.cz']);
    expect(repository.markSent).toHaveBeenCalledTimes(1);
    expect(repository.markEmailed).not.toHaveBeenCalled();
  });

  it('a deploy during one promotion: the next one is not even started', async () => {
    const { repository, email, service, background } = setup();
    repository.findDue.mockResolvedValue([
      { id: 'pr1', eventId: 'e1', notifiedAt: null },
      { id: 'pr2', eventId: 'e2', notifiedAt: null },
    ]);
    email.sendEmail.mockImplementationOnce(async () => {
      background.onModuleDestroy();
    });

    await service.run(() => now);

    expect(repository.notifyAudience.mock.calls.map(([id]) => id)).toEqual([
      'pr1',
    ]);
  });

  it('a failed e-mail is released for the next tick and the promotion stays unfinished', async () => {
    const { repository, email, service } = setup();
    email.sendEmail.mockRejectedValueOnce(new Error('smtp down'));

    await service.run(() => now);

    expect(repository.release).toHaveBeenCalledWith(
      'event-promoted:pr1:u1',
      't-u1',
    );
    expect(email.sendEmail).toHaveBeenCalledTimes(2);
    expect(repository.markEmailed).not.toHaveBeenCalled();
  });

  it('already told (a restart, a retry): no second upozornění, only the e-mails left', async () => {
    const { repository, email, service } = setup();
    repository.findDue.mockResolvedValue([
      { id: 'pr1', eventId: 'e1', notifiedAt: daysAgo(0.01) },
    ]);
    repository.isEmailSettled.mockImplementation(async (key) =>
      key.endsWith(':u1'),
    );

    await service.run(() => now);

    expect(repository.notifyAudience).not.toHaveBeenCalled();
    expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual(['u3@x.cz']);
  });

  it('the event cancelled during the batch: the rest doesn’t go', async () => {
    const { repository, email, service } = setup();
    repository.isDue.mockResolvedValue(false);

    await service.run(() => now);

    expect(email.sendEmail).not.toHaveBeenCalled();
    expect(repository.markEmailed).not.toHaveBeenCalled();
  });

  it('told by another instance meanwhile: nothing here', async () => {
    const { repository, email, service } = setup();
    repository.notifyAudience.mockResolvedValue(null);

    await service.run(() => now);

    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('PREMIUM_ENABLED off: nothing looked for, nothing sent', async () => {
    const { repository, email, service } = setup({ enabled: false });

    await service.run(() => now);

    expect(repository.findDue).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });
});
