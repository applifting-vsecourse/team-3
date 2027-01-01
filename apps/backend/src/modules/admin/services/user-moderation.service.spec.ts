import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { UserModerationRepository } from '@/modules/admin/repositories/user-moderation.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { UserModerationService } from './user-moderation.service';

// the e-mail's text, not its markup: the template has its own tests
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const now = new Date('2026-11-27T10:00:00.000Z');

describe('UserModerationService (PO 26. 11.)', () => {
  let repository: MockProxy<UserModerationRepository>;
  let notifications: MockProxy<NotificationService>;
  let email: MockProxy<EmailService>;
  let service: UserModerationService;
  let background: BackgroundWork;

  beforeEach(() => {
    repository = mock<UserModerationRepository>();
    notifications = mock<NotificationService>();
    email = mock<EmailService>();
    background = new BackgroundWork();
    repository.blockPreview.mockResolvedValue({
      name: 'Marek Dvořák',
      email: 'marek@example.com',
      upcomingEvents: 2,
      signedUp: 23,
      groups: [],
      openReports: 4,
    });
    service = new UserModerationService(
      repository,
      notifications,
      email,
      {
        frontendUrl: 'https://hobbyhub.test',
      } as Config,
      background,
    );
  });

  const request = (
    reason: string,
    upcoming: 'cancel' | 'deactivate' = 'cancel',
  ): {
    reason: string;
    reasonKind: 'spam';
    upcoming: 'cancel' | 'deactivate';
  } => ({
    reason,
    reasonKind: 'spam' as const,
    upcoming,
  });

  it('blocks with the trimmed reason, decided under the lock', async () => {
    repository.blockUser.mockResolvedValue({ ok: true });

    await service.blockUser('u2', 'admin', request('  spam  '), now);

    expect(repository.blockUser).toHaveBeenCalledWith(
      'u2',
      'admin',
      request('spam'),
      now,
      expect.any(Function),
    );
  });

  it('„Zrušit“: the people of the published events it cancelled get the cancellation, the blocked user the reason (#71)', async () => {
    repository.blockUser.mockResolvedValue({
      ok: true,
      cancelledEventIds: ['e1', 'e2'],
      announcedEventIds: ['e1'],
      hiddenEventIds: [],
    });

    await service.blockUser('u2', 'admin', request('Odkazy na půjčky.'), now);

    // e2 was deactivated already: nobody to tell
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'event-cancelled',
      eventId: 'e1',
    });
    await background.drain();
    expect(email.sendEmail).toHaveBeenCalledWith(
      'marek@example.com',
      'Tvůj účet na HobbyHubu je zablokovaný',
      expect.stringContaining('Spam nebo podvod – Odkazy na půjčky.'),
    );
  });

  it('„Jen deaktivovat“: people at the deactivated events hear it, one notice per event (QA-A025)', async () => {
    repository.blockUser.mockResolvedValue({
      ok: true,
      cancelledEventIds: [],
      announcedEventIds: [],
      hiddenEventIds: ['e1', 'e2'],
    });

    await service.blockUser('u2', 'admin', request('spam', 'deactivate'), now);

    expect(notifications.notify).toHaveBeenCalledTimes(2);
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'event-hidden-participants',
      eventId: 'e1',
    });
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'event-hidden-participants',
      eventId: 'e2',
    });
  });

  it('a refused block notifies and e-mails nobody', async () => {
    repository.blockUser.mockResolvedValue({
      ok: false,
      refusal: 'USER_ALREADY_BLOCKED',
    });

    await expect(
      service.blockUser('u2', 'admin', request('spam'), now),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(notifications.notify).not.toHaveBeenCalled();
    await background.drain();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it("doesn't wait for the e-mail: the mail server may hang", async () => {
    repository.blockUser.mockResolvedValue({ ok: true });
    email.sendEmail.mockReturnValue(new Promise(() => undefined));

    await service.blockUser('u2', 'admin', request('spam'), now);

    await background.drain(50);
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('the block holds when the e-mail fails', async () => {
    repository.blockUser.mockResolvedValue({ ok: true });
    email.sendEmail.mockRejectedValue(new Error('SMTP down'));

    await expect(
      service.blockUser('u2', 'admin', request('spam'), now),
    ).resolves.toBeUndefined();
  });

  it('the preview leaves the e-mail out', async () => {
    await expect(service.blockPreview('u2', now)).resolves.toEqual({
      name: 'Marek Dvořák',
      upcomingEvents: 2,
      signedUp: 23,
      groups: [],
      openReports: 4,
    });
  });

  it('a blank reason never reaches the repository', async () => {
    await expect(
      service.blockUser('u2', 'admin', request('   '), now),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.blockUser).not.toHaveBeenCalled();
  });

  it('an unknown user is 404, a refusal 409 with its code', async () => {
    repository.blockUser.mockResolvedValueOnce(null);
    await expect(
      service.blockUser('nobody', 'admin', request('spam'), now),
    ).rejects.toBeInstanceOf(NotFoundException);

    repository.blockUser.mockResolvedValueOnce({
      ok: false,
      refusal: 'CANNOT_BLOCK_ADMIN',
    });
    const refusal = service.blockUser('a2', 'admin', request('spam'), now);
    await expect(refusal).rejects.toBeInstanceOf(ConflictException);
    await expect(refusal).rejects.toMatchObject({
      response: {
        code: 'CANNOT_BLOCK_ADMIN',
        message: 'Správce HobbyHubu zablokovat nejde.',
      },
    });
  });

  it('unblocks', async () => {
    repository.unblockUser.mockResolvedValue({ ok: true });

    await service.unblockUser('u2', 'admin', now);

    expect(repository.unblockUser).toHaveBeenCalledWith(
      'u2',
      'admin',
      now,
      expect.any(Function),
    );
  });
});
