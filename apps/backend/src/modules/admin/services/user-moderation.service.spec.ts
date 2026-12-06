import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { UserModerationRepository } from '@/modules/admin/repositories/user-moderation.repository';
import { EventsService } from '@/modules/event/services/events.service';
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
  let events: MockProxy<EventsService>;
  let email: MockProxy<EmailService>;
  let service: UserModerationService;

  beforeEach(() => {
    repository = mock<UserModerationRepository>();
    events = mock<EventsService>();
    email = mock<EmailService>();
    repository.blockPreview.mockResolvedValue({
      name: 'Marek Dvořák',
      email: 'marek@example.com',
      upcomingEvents: 2,
      signedUp: 23,
      groups: [],
      openReports: 4,
    });
    service = new UserModerationService(repository, events, email, {
      frontendUrl: 'https://hobbyhub.test',
    } as Config);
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

  it('„Zrušit“ cancels the upcoming events after the block, and the blocked user is e-mailed the reason (#71)', async () => {
    repository.blockUser.mockResolvedValue({ ok: true });

    await service.blockUser('u2', 'admin', request('Odkazy na půjčky.'), now);

    expect(events.cancelOrganizedEvents).toHaveBeenCalledWith(
      'u2',
      'Akci zrušil správce HobbyHubu.',
      now,
    );
    expect(email.sendEmail).toHaveBeenCalledWith(
      'marek@example.com',
      'Tvůj účet na HobbyHubu je zablokovaný',
      expect.stringContaining('Spam nebo podvod – Odkazy na půjčky.'),
    );
  });

  it('„Jen deaktivovat“ cancels nothing; a refused block e-mails nobody', async () => {
    repository.blockUser.mockResolvedValueOnce({ ok: true });
    await service.blockUser('u2', 'admin', request('spam', 'deactivate'), now);
    expect(events.cancelOrganizedEvents).not.toHaveBeenCalled();

    email.sendEmail.mockClear();
    repository.blockUser.mockResolvedValueOnce({
      ok: false,
      refusal: 'USER_ALREADY_BLOCKED',
    });
    await expect(
      service.blockUser('u2', 'admin', request('spam'), now),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(email.sendEmail).not.toHaveBeenCalled();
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
