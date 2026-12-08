import { DEFAULT_EMAIL_PREFERENCES } from '@/modules/notification/domain/email-preferences';
import { signUnsubscribe } from '@/modules/notification/domain/unsubscribe';
import { NotificationCenterRepository } from '@/modules/notification/repositories/notification-center.repository';
import { Config } from '@/shared/config/config.service';
import { NotFoundException } from '@nestjs/common';
import { mockDeep } from 'jest-mock-extended';
import { EmailUnsubscribeService } from './email-unsubscribe.service';

const secret = 'test-secret-that-is-long-enough';

const setup = (): {
  repository: ReturnType<typeof mockDeep<NotificationCenterRepository>>;
  service: EmailUnsubscribeService;
} => {
  const repository = mockDeep<NotificationCenterRepository>();
  const service = new EmailUnsubscribeService(repository, {
    betterAuthSecret: secret,
  } as Config);
  return { repository, service };
};

describe('EmailUnsubscribeService (QA-A059)', () => {
  const token = signUnsubscribe(
    { userId: 'u1', group: 'emailMessages' },
    secret,
  );

  it('turns off only the switch of the link, and back on with „Vrátit“', async () => {
    const { repository, service } = setup();
    repository.findEmailPreferences.mockResolvedValue(
      DEFAULT_EMAIL_PREFERENCES,
    );
    repository.updateEmailPreferences.mockImplementation((_id, changes) =>
      Promise.resolve({ ...DEFAULT_EMAIL_PREFERENCES, ...changes }),
    );

    await expect(service.set(token, false)).resolves.toEqual({
      group: 'emailMessages',
      isSubscribed: false,
    });
    expect(repository.updateEmailPreferences).toHaveBeenCalledWith('u1', {
      emailMessages: false,
    });
    await expect(service.set(token, true)).resolves.toEqual({
      group: 'emailMessages',
      isSubscribed: true,
    });
  });

  it('reads where the switch stands without changing it', async () => {
    const { repository, service } = setup();
    repository.findEmailPreferences.mockResolvedValue({
      ...DEFAULT_EMAIL_PREFERENCES,
      emailMessages: false,
    });

    await expect(service.state(token)).resolves.toEqual({
      group: 'emailMessages',
      isSubscribed: false,
    });
    expect(repository.updateEmailPreferences).not.toHaveBeenCalled();
  });

  it('a forged link or a deleted account: 404, nothing changes', async () => {
    const { repository, service } = setup();
    // the repository's answer for a deleted account (`deletedAt`) as for a missing one
    repository.findEmailPreferences.mockResolvedValue(null);

    await expect(service.set('u1.emailMessages.forged', false)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.set(token, false)).rejects.toThrow(NotFoundException);
    await expect(service.state(token)).rejects.toThrow(NotFoundException);
    expect(repository.updateEmailPreferences).not.toHaveBeenCalled();
  });
});
