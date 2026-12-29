import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  eventReminderKey,
  ReminderEvent,
} from '@/modules/notification/domain/event-reminder';
import { EventReminderRepository } from '@/modules/notification/repositories/event-reminder.repository';
import {
  reminderEvent,
  reminderParticipation,
  reminderUser,
} from '@/modules/notification/testing/event-reminder.fixture';
import { Config } from '@/shared/config/config.service';
import { Logger } from '@nestjs/common';
import { mockDeep } from 'jest-mock-extended';
import { EventReminderService } from './event-reminder.service';

jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn().mockResolvedValue('<html>reminder</html>'),
}));

// 23 hours before the fixture's start: participants and the 24 h overview
const now = new Date('2026-11-27T18:00:00Z');
const aliceKey = 'event-reminder:participant:event-1:alice:2026-11-28';
const subject = 'Zítra v 18:00: Večer u deskovek · Herna Karlín, Praha';
const inApp = `${subject}. Chceš na akci jít i s kamarádem? Pozvi ho.`;
const organizerKey = (kind: string): string =>
  `event-reminder:${kind}:event-1:organizer:2026-11-28`;
/** The fixture with its minimum reached: the organizer's „Zítra pořádáš“ (#552). */
const reached = (): ReminderEvent => ({
  ...reminderEvent(),
  minParticipants: 2,
});
const config = {
  frontendUrl: 'https://hobbyhub.test',
  backendUrl: 'https://hobbyhub.test',
  betterAuthSecret: 'test-secret',
  premiumEnabled: false,
} as Config;

const setup = (): {
  repository: ReturnType<typeof mockDeep<EventReminderRepository>>;
  email: ReturnType<typeof mockDeep<EmailService>>;
  service: EventReminderService;
} => {
  const repository = mockDeep<EventReminderRepository>();
  const email = mockDeep<EmailService>();
  const service = new EventReminderService(
    repository,
    email,
    config,
    new BackgroundWork(),
  );
  repository.findUnavailableKeys.mockResolvedValue(new Set());
  repository.findEventIds.mockImplementation((_now, after) =>
    Promise.resolve(after ? [] : [{ id: 'event-1' }]),
  );
  repository.findEvent.mockImplementation(() =>
    Promise.resolve(reminderEvent()),
  );
  repository.claim.mockResolvedValue('owner');
  repository.markSent.mockResolvedValue(undefined);
  repository.release.mockResolvedValue(undefined);
  repository.createInApp.mockResolvedValue(undefined);
  email.sendEmail.mockResolvedValue(undefined);
  return { repository, email, service };
};

const recipients = (
  email: ReturnType<typeof mockDeep<EmailService>>,
): string[] => email.sendEmail.mock.calls.map(([to]) => to);

describe('scheduled reminders before an event', () => {
  let warning: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    warning = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    jest.mocked(renderEmail).mockResolvedValue('<html>reminder</html>');
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('a deploy during the batch: the e-mail on its way is recorded, the rest waits for the next start', async () => {
    const { repository, email } = setup();
    const background = new BackgroundWork();
    email.sendEmail.mockImplementationOnce(async () => {
      background.onModuleDestroy();
    });

    await new EventReminderService(repository, email, config, background).run();

    expect(recipients(email)).toEqual(['alice@example.test']);
    const claimed = repository.claim.mock.calls.map(([event, target]) =>
      eventReminderKey(event, target),
    );
    expect(claimed[claimed.length - 1]).toBe(aliceKey);
    expect(repository.markSent.mock.calls.map(([key]) => key)).toEqual(claimed);
    expect(repository.release).not.toHaveBeenCalled();
  });

  it('a deploy during the batch ends it: the next event is not even read', async () => {
    const { repository, email } = setup();
    const background = new BackgroundWork();
    repository.findEventIds.mockImplementation((_now, after) =>
      Promise.resolve(after ? [] : [{ id: 'event-1' }, { id: 'event-2' }]),
    );
    email.sendEmail.mockImplementationOnce(async () => {
      background.onModuleDestroy();
    });

    await new EventReminderService(repository, email, config, background).run();

    expect(email.sendEmail).toHaveBeenCalledTimes(1);
    const read = repository.findEvent.mock.calls.map(([id]) => id);
    expect(read).toContain('event-1');
    expect(read).not.toContain('event-2');
  });

  it('sends the participants and the organizer their e-mail and records each', async () => {
    const { service, repository, email } = setup();
    await service.run();
    expect(email.sendEmail.mock.calls.map((call) => call.slice(0, 3))).toEqual([
      ['alice@example.test', subject, '<html>reminder</html>'],
      ['bob@example.test', subject, '<html>reminder</html>'],
      [
        'organizer@example.test',
        'Do minima chybí 2 lidé: Večer u deskovek',
        '<html>reminder</html>',
      ],
    ]);
    // the mail client's „Odhlásit“ turns off „Připomínky akcí“ (QA-A059)
    expect(
      email.sendEmail.mock.calls[0][3]?.headers?.['List-Unsubscribe'],
    ).toMatch(
      /^<https:\/\/hobbyhub\.test\/api\/email-unsubscribe\/alice\.emailReminders\./,
    );
    // „Nastavení e-mailů“ in the footer of each (PO-13, review #553)
    expect(
      jest
        .mocked(renderEmail)
        .mock.calls.slice(-3)
        .map(([, props]) => props),
    ).toEqual(
      Array(3).fill(
        expect.objectContaining({
          settingsUrl: 'https://hobbyhub.test/profil/nastaveni',
        }),
      ),
    );
    // and the three upozornění in the centre (PO-13, #552)
    expect(repository.markSent).toHaveBeenCalledTimes(6);
    expect(repository.markSent).toHaveBeenCalledWith(aliceKey, 'owner', now);
  });

  it('writes each participant the upozornění in the centre, leading to the event (PO-13)', async () => {
    const { service, repository } = setup();
    await service.run();
    expect(repository.createInApp.mock.calls).toEqual([
      [
        'alice',
        {
          type: 'participant_reminder',
          targetType: 'event',
          targetId: 'event-1',
          text: inApp,
        },
      ],
      ['bob', expect.objectContaining({ text: inApp })],
      // the overview below the minimum also goes to the centre (#552)
      [
        'organizer',
        {
          type: 'organizer_reminder',
          targetType: 'event',
          targetId: 'event-1',
          text: 'Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · Zítra',
        },
      ],
    ]);
    expect(repository.markSent).toHaveBeenCalledWith(
      'event-reminder:participant-in-app:event-1:alice:2026-11-28',
      'owner',
      now,
    );
  });

  it('with „Připomínky akcí“ off the participant gets only the centre (PO-13)', async () => {
    const { service, repository, email } = setup();
    repository.findEvent.mockImplementation(() => {
      const event = reminderEvent();
      event.participations[0].user.emailReminders = false;
      return Promise.resolve(event);
    });
    await service.run();
    expect(recipients(email)).toEqual([
      'bob@example.test',
      'organizer@example.test',
    ]);
    expect(repository.createInApp.mock.calls.map(([userId]) => userId)).toEqual(
      ['alice', 'bob', 'organizer'],
    );
  });

  it('skips keys already sent or out of attempts before claiming', async () => {
    const { service, repository, email } = setup();
    repository.findUnavailableKeys.mockResolvedValue(new Set([aliceKey]));
    await service.run();
    expect(repository.claim).toHaveBeenCalledTimes(5);
    expect(recipients(email)).toEqual([
      'bob@example.test',
      'organizer@example.test',
    ]);
  });

  it('sends each e-mail once, across runs, restarts and processes', async () => {
    const { service, repository, email } = setup();
    const sent = new Set<string>();
    repository.claim.mockImplementation((event, target) =>
      Promise.resolve(
        sent.has(eventReminderKey(event, target)) ? null : 'owner',
      ),
    );
    repository.markSent.mockImplementation((key) => {
      sent.add(key);
      return Promise.resolve();
    });
    const restarted = new EventReminderService(
      repository,
      email,
      config,
      new BackgroundWork(),
    );
    await service.run();
    jest.setSystemTime(new Date(now.getTime() + 15 * 60_000));
    await service.run();
    await restarted.run();
    expect(email.sendEmail).toHaveBeenCalledTimes(3);
    expect(repository.createInApp).toHaveBeenCalledTimes(3);
    expect(sent.size).toBe(6);
  });

  it('a provider failure releases the claim, logs no address and retries next tick', async () => {
    const { service, repository, email } = setup();
    const sent = new Set<string>();
    repository.claim.mockImplementation((event, target) =>
      Promise.resolve(
        sent.has(eventReminderKey(event, target)) ? null : 'owner',
      ),
    );
    repository.markSent.mockImplementation((key) => {
      sent.add(key);
      return Promise.resolve();
    });
    email.sendEmail.mockRejectedValueOnce(
      new Error('secret alice@example.test token=secret'),
    );
    await service.run();
    expect(repository.release).toHaveBeenCalledWith(aliceKey, 'owner');
    expect(JSON.stringify(warning.mock.calls)).not.toMatch(/secret|@example/);
    jest.setSystemTime(new Date(now.getTime() + 15 * 60_000));
    await service.run();
    expect(recipients(email)).toEqual([
      'alice@example.test',
      'bob@example.test',
      'organizer@example.test',
      'alice@example.test',
    ]);
    // the retried e-mail doesn't write the upozornění again
    expect(repository.createInApp).toHaveBeenCalledTimes(3);
    expect(sent.size).toBe(6);
  });

  it('keeps the claim when the mail was accepted but recording it failed', async () => {
    const { service, repository, email } = setup();
    repository.markSent.mockRejectedValueOnce(new Error('DB unavailable'));
    await service.run();
    expect(email.sendEmail).toHaveBeenCalledTimes(3);
    expect(repository.release).not.toHaveBeenCalled();
  });

  it('keeps the claim when the upozornění was written but recording it failed', async () => {
    const { service, repository } = setup();
    repository.markSent.mockRejectedValueOnce(new Error('DB unavailable'));
    await service.run();
    expect(repository.createInApp).toHaveBeenCalledTimes(3);
    expect(repository.release).not.toHaveBeenCalled();
  });

  it('a failed write to the centre releases the claim for the next tick', async () => {
    const { service, repository, email } = setup();
    repository.createInApp.mockRejectedValueOnce(new Error('DB unavailable'));
    await service.run();
    expect(repository.release).toHaveBeenCalledWith(
      'event-reminder:participant-in-app:event-1:alice:2026-11-28',
      'owner',
    );
    expect(email.sendEmail).toHaveBeenCalledTimes(3);
  });

  it('rechecks the event after claiming: a cancellation sends nothing', async () => {
    const { service, repository, email } = setup();
    repository.findEvent.mockResolvedValueOnce(reminderEvent());
    repository.findEvent.mockResolvedValue({
      ...reminderEvent(),
      status: 'cancelled',
    });
    await service.run();
    expect(email.sendEmail).not.toHaveBeenCalled();
    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(repository.release).toHaveBeenCalledTimes(6);
  });

  it('no overview when the minimum was reached meanwhile', async () => {
    const { service, repository, email } = setup();
    repository.findEvent.mockResolvedValueOnce(reminderEvent());
    repository.findEvent.mockResolvedValue({
      ...reminderEvent(),
      minParticipants: 2,
    });
    await service.run();
    expect(recipients(email)).toEqual([
      'alice@example.test',
      'bob@example.test',
    ]);
  });

  it('a moved event does not get the reminder for its old date', async () => {
    const { service, repository, email } = setup();
    repository.findEvent.mockResolvedValueOnce(reminderEvent());
    repository.findEvent.mockResolvedValue({
      ...reminderEvent(),
      startsAt: new Date('2026-12-05T17:00:00Z'),
    });
    await service.run();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('nothing outside the windows', async () => {
    const { service, email } = setup();
    jest.setSystemTime(new Date('2026-11-27T05:00:00Z'));
    await service.run();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a database failure is contained and the next tick retries', async () => {
    const { service, repository, email } = setup();
    repository.findEventIds.mockRejectedValueOnce(new Error('DB unavailable'));
    await expect(service.run()).resolves.toBeUndefined();
    await service.run();
    expect(email.sendEmail).toHaveBeenCalledTimes(3);
  });

  it('the startup run cannot overlap another tick in the same process', async () => {
    const { service, repository, email } = setup();
    const run = service.run();
    service.onApplicationBootstrap();
    await service.run();
    await run;
    expect(repository.findEventIds).toHaveBeenCalledTimes(2); // one page + end
    expect(email.sendEmail).toHaveBeenCalledTimes(3);
  });

  describe('the overview below the minimum in the centre (#552)', () => {
    const organizerTexts = (
      repository: ReturnType<typeof mockDeep<EventReminderRepository>>,
    ): string[] =>
      repository.createInApp.mock.calls
        .filter(([userId]) => userId === 'organizer')
        .map(([, message]) => message.text);

    it('with „Připomínky akcí“ off: only the centre', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => {
        const event = reminderEvent();
        event.organizer = { ...event.organizer, emailReminders: false };
        return Promise.resolve(event);
      });
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
      expect(organizerTexts(repository)).toEqual([
        'Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · Zítra',
      ]);
      expect(repository.markSent).toHaveBeenCalledWith(
        organizerKey('organizer-24h-in-app'),
        'owner',
        now,
      );
    });

    it('with an unverified address: only the centre', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => {
        const event = reminderEvent();
        event.organizer = { ...event.organizer, emailVerified: false };
        return Promise.resolve(event);
      });
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
      expect(organizerTexts(repository)).toHaveLength(1);
    });

    it('two days before: e-mail and centre, „za 2 dny“', async () => {
      const { service, repository, email } = setup();
      jest.setSystemTime(new Date('2026-11-26T18:00:00Z'));
      await service.run();
      expect(recipients(email)).toEqual(['organizer@example.test']);
      expect(organizerTexts(repository)).toEqual([
        'Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · za 2 dny',
      ]);
    });

    it('written once across runs and restarts, even when the e-mail keeps failing', async () => {
      const { service, repository, email } = setup();
      const sent = new Set<string>();
      repository.claim.mockImplementation((event, target) =>
        Promise.resolve(
          sent.has(eventReminderKey(event, target)) ? null : 'owner',
        ),
      );
      repository.markSent.mockImplementation((key) => {
        sent.add(key);
        return Promise.resolve();
      });
      email.sendEmail.mockImplementation((to) =>
        to === 'organizer@example.test'
          ? Promise.reject(new Error('provider down'))
          : Promise.resolve(),
      );
      await service.run();
      jest.setSystemTime(new Date(now.getTime() + 15 * 60_000));
      await service.run();
      await new EventReminderService(
        repository,
        email,
        config,
        new BackgroundWork(),
      ).run();
      expect(organizerTexts(repository)).toHaveLength(1);
      expect(repository.release).toHaveBeenCalledWith(
        organizerKey('organizer-24h'),
        'owner',
      );
    });

    it('no „Zítra pořádáš“ after the overview went only to the centre', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => Promise.resolve(reached()));
      repository.findUnavailableKeys.mockResolvedValue(
        new Set([organizerKey('organizer-24h-in-app')]),
      );
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
      expect(organizerTexts(repository)).toEqual([]);
    });
  });

  describe("the organizer's „Zítra pořádáš“ (#552)", () => {
    it('once the minimum is reached: the e-mail and the centre instead of the overview', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => Promise.resolve(reached()));
      await service.run();
      expect(
        email.sendEmail.mock.calls.map((call) => call.slice(0, 3)),
      ).toEqual([
        ['alice@example.test', subject, '<html>reminder</html>'],
        ['bob@example.test', subject, '<html>reminder</html>'],
        [
          'organizer@example.test',
          'Zítra pořádáš: Večer u deskovek',
          '<html>reminder</html>',
        ],
      ]);
      expect(repository.createInApp).toHaveBeenCalledWith('organizer', {
        type: 'organizer_reminder',
        targetType: 'event',
        targetId: 'event-1',
        text: 'Zítra pořádáš: Večer u deskovek · v 18:00 · Herna Karlín, Praha · obsazenost 2 z 8',
      });
      expect(repository.markSent).toHaveBeenCalledWith(
        organizerKey('organizer'),
        'owner',
        now,
      );
      expect(repository.markSent).toHaveBeenCalledWith(
        organizerKey('organizer-in-app'),
        'owner',
        now,
      );
    });

    it('below the minimum only the overview, no „Zítra pořádáš“', async () => {
      const { service, repository, email } = setup();
      await service.run();
      expect(recipients(email)).toEqual([
        'alice@example.test',
        'bob@example.test',
        'organizer@example.test',
      ]);
      expect(email.sendEmail.mock.calls[2][1]).toMatch(/^Do minima chybí/);
      expect(
        repository.createInApp.mock.calls
          .filter(([userId]) => userId === 'organizer')
          .map(([, message]) => message.text),
      ).toEqual(['Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · Zítra']);
    });

    it('not after the overview went, even when the minimum was reached since', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => Promise.resolve(reached()));
      repository.findUnavailableKeys.mockResolvedValue(
        new Set([organizerKey('organizer-24h')]),
      );
      await service.run();
      expect(recipients(email)).toEqual([
        'alice@example.test',
        'bob@example.test',
      ]);
      expect(
        repository.createInApp.mock.calls.map(([userId]) => userId),
      ).toEqual(['alice', 'bob']);
    });

    it('no overview after „Zítra pořádáš“ went, even when somebody left since', async () => {
      const { service, repository, email } = setup();
      repository.findUnavailableKeys.mockResolvedValue(
        new Set([organizerKey('organizer'), organizerKey('organizer-in-app')]),
      );
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
    });

    it('sends it once across runs and restarts', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => Promise.resolve(reached()));
      const sent = new Set<string>();
      repository.claim.mockImplementation((event, target) =>
        Promise.resolve(
          sent.has(eventReminderKey(event, target)) ? null : 'owner',
        ),
      );
      repository.markSent.mockImplementation((key) => {
        sent.add(key);
        return Promise.resolve();
      });
      await service.run();
      jest.setSystemTime(new Date(now.getTime() + 15 * 60_000));
      await service.run();
      await new EventReminderService(
        repository,
        email,
        config,
        new BackgroundWork(),
      ).run();
      expect(
        recipients(email).filter((to) => to === 'organizer@example.test'),
      ).toHaveLength(1);
      expect(
        repository.createInApp.mock.calls.filter(
          ([userId]) => userId === 'organizer',
        ),
      ).toHaveLength(1);
    });

    it('a failed e-mail releases its claim; the centre is not written again', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => Promise.resolve(reached()));
      email.sendEmail.mockImplementation((to) =>
        to === 'organizer@example.test'
          ? Promise.reject(new Error('provider down'))
          : Promise.resolve(),
      );
      await service.run();
      expect(repository.release).toHaveBeenCalledWith(
        organizerKey('organizer'),
        'owner',
      );
      expect(repository.markSent).toHaveBeenCalledWith(
        organizerKey('organizer-in-app'),
        'owner',
        now,
      );
    });

    it('with „Připomínky akcí“ off: only the centre', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => {
        const event = reached();
        event.organizer = { ...event.organizer, emailReminders: false };
        return Promise.resolve(event);
      });
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
      expect(repository.createInApp).toHaveBeenCalledWith(
        'organizer',
        expect.objectContaining({ type: 'organizer_reminder' }),
      );
    });

    it('an organizer signed up for their own event gets only the organizer variant', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => {
        const event = { ...reminderEvent(), minParticipants: 3 };
        event.participations = [
          ...event.participations,
          reminderParticipation(reminderUser('organizer')),
        ];
        return Promise.resolve(event);
      });
      await service.run();
      expect(
        email.sendEmail.mock.calls
          .filter(([to]) => to === 'organizer@example.test')
          .map(([, subjectLine]) => subjectLine),
      ).toEqual(['Zítra pořádáš: Večer u deskovek']);
      expect(
        repository.createInApp.mock.calls
          .filter(([userId]) => userId === 'organizer')
          .map(([, message]) => message.type),
      ).toEqual(['organizer_reminder']);
    });

    it('a blocked organizer gets nothing', async () => {
      const { service, repository, email } = setup();
      repository.findEvent.mockImplementation(() => {
        const event = reached();
        event.organizer = { ...event.organizer, blockedAt: new Date() };
        return Promise.resolve(event);
      });
      await service.run();
      expect(recipients(email)).not.toContain('organizer@example.test');
      expect(
        repository.createInApp.mock.calls.map(([userId]) => userId),
      ).not.toContain('organizer');
    });
  });

  it("a members-only event's reminder invites no friend (#552)", async () => {
    const { service, repository } = setup();
    repository.findEvent.mockImplementation(() =>
      Promise.resolve({ ...reminderEvent(), visibility: 'members' as const }),
    );
    await service.run();
    expect(repository.createInApp).toHaveBeenCalledWith(
      'alice',
      expect.objectContaining({ text: subject }),
    );
  });

  it('scans past a full page instead of dropping later events', async () => {
    const { service, repository } = setup();
    repository.findEventIds
      .mockResolvedValueOnce([{ id: 'first' }])
      .mockResolvedValueOnce([{ id: 'second' }])
      .mockResolvedValueOnce([]);
    repository.findEvent.mockResolvedValue(null);
    await service.run();
    expect(
      repository.findEventIds.mock.calls.map(([, after]) => after),
    ).toEqual([undefined, 'first', 'second']);
  });
});
