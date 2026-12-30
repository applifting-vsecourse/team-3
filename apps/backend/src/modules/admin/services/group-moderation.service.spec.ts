import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { GroupModerationRepository } from '@/modules/admin/repositories/group-moderation.repository';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { GroupModerationService } from './group-moderation.service';

// the e-mail's text, not its markup: the template has its own tests
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const now = new Date('2026-12-07T10:00:00.000Z');

describe('GroupModerationService (#71)', () => {
  let repository: MockProxy<GroupModerationRepository>;
  let email: MockProxy<EmailService>;
  let service: GroupModerationService;
  let background: BackgroundWork;

  beforeEach(() => {
    repository = mock<GroupModerationRepository>();
    email = mock<EmailService>();
    background = new BackgroundWork();
    service = new GroupModerationService(
      repository,
      email,
      {
        frontendUrl: 'https://hobbyhub.test',
      } as Config,
      background,
    );
  });

  it('deactivates with the trimmed reason and e-mails each admin why', async () => {
    repository.hideGroup.mockResolvedValue({
      decision: { ok: true },
      hidden: {
        name: 'Běžci z Letné',
        adminEmails: ['a@example.com', 'b@example.com'],
        upcomingCount: 1,
      },
    });

    await service.hideGroup('g1', 'admin', '  Spam  ', now);

    expect(repository.hideGroup).toHaveBeenCalledWith(
      'g1',
      'admin',
      'Spam',
      now,
      expect.any(Function),
    );
    await background.drain();
    expect(email.sendEmail).toHaveBeenCalledTimes(2);
    expect(email.sendEmail).toHaveBeenCalledWith(
      'a@example.com',
      'Skupina deaktivovaná správcem: Běžci z Letné',
      expect.stringContaining('Spam'),
    );
  });

  it("doesn't wait for the e-mails: the mail server may hang", async () => {
    repository.hideGroup.mockResolvedValue({
      decision: { ok: true },
      hidden: { name: 'X', adminEmails: ['a@example.com'], upcomingCount: 0 },
    });
    email.sendEmail.mockReturnValue(new Promise(() => undefined));

    await service.hideGroup('g1', 'admin', 'Spam', now);

    await background.drain(50);
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('keeps the deactivation when an e-mail fails', async () => {
    repository.hideGroup.mockResolvedValue({
      decision: { ok: true },
      hidden: { name: 'X', adminEmails: ['a@example.com'], upcomingCount: 0 },
    });
    email.sendEmail.mockRejectedValue(new Error('SMTP down'));

    await expect(
      service.hideGroup('g1', 'admin', 'Spam', now),
    ).resolves.toBeUndefined();
  });

  it('a blank reason is 400 and writes nothing', async () => {
    await expect(
      service.hideGroup('g1', 'admin', '   ', now),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.hideGroup).not.toHaveBeenCalled();
  });

  it('409 for a group its admin deactivated, and nobody is e-mailed', async () => {
    repository.hideGroup.mockResolvedValue({
      decision: { ok: false, refusal: 'GROUP_INACTIVE' },
      hidden: null,
    });

    await expect(
      service.hideGroup('g1', 'admin', 'Spam', now),
    ).rejects.toBeInstanceOf(ConflictException);
    await background.drain();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('404 for no such group', async () => {
    repository.hideGroup.mockResolvedValue(null);
    await expect(
      service.hideGroup('g1', 'admin', 'Spam', now),
    ).rejects.toBeInstanceOf(NotFoundException);

    repository.unhideGroup.mockResolvedValue(null);
    await expect(
      service.unhideGroup('g1', 'admin', now),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 with the reason for a group without an admin (review #706)', async () => {
    repository.unhideGroup.mockResolvedValue({
      ok: false,
      refusal: 'GROUP_WITHOUT_ADMIN',
    });

    await expect(service.unhideGroup('g1', 'admin', now)).rejects.toMatchObject(
      {
        status: 409,
        response: {
          code: 'GROUP_WITHOUT_ADMIN',
          message: 'Skupinu obnovit nejde: nemá žádného správce.',
        },
      },
    );
  });

  it('restores without telling anyone', async () => {
    repository.unhideGroup.mockResolvedValue({ ok: true });

    await service.unhideGroup('g1', 'admin', now);

    expect(repository.unhideGroup).toHaveBeenCalledWith(
      'g1',
      'admin',
      now,
      expect.any(Function),
    );
    await background.drain();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });
});
