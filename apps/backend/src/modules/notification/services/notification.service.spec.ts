import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import * as messages from '@/modules/notification/domain/messages';
import {
  EventNotification,
  Notification,
  NotifiedEvent,
  Recipient,
} from '@/modules/notification/domain/notification';
import { NotificationRepository } from '@/modules/notification/repositories/notification.repository';
import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Config } from '@/shared/config/config.service';
import { Logger } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { NotificationService } from './notification.service';

// react-email's render needs react-dom loaded dynamically, which jest can't;
// the props are what the e-mail says, so the „html“ here is the props as JSON.
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const frontendUrl = 'https://hobbyhub.example';

const event: NotifiedEvent = {
  id: 'e1',
  title: 'Deskovky ve středu',
  startsAt: new Date('2026-11-11T17:00:00.000Z'),
  endsAt: null,
  address: 'Herna Karlín, Křižíkova 52, Praha 8',
  cancelReason: null,
  approvedCount: 3,
  offAppCount: 0,
  maxParticipants: 6,
  organizerId: 'u1',
  emailOnJoin: false,
};

const organizer: Recipient = {
  id: 'u1',
  name: 'Petra',
  email: 'petra@example.com',
};
const jana: Recipient = { id: 'u2', name: 'Jana', email: 'jana@example.com' };
const tomas: Recipient = {
  id: 'u3',
  name: 'Tomáš',
  email: 'tomas@example.com',
};

const setup = (): {
  repository: MockProxy<NotificationRepository>;
  email: MockProxy<EmailService>;
  service: NotificationService;
  people: MockProxy<PersonRepository>;
} => {
  const repository = mock<NotificationRepository>();
  repository.findEvent.mockResolvedValue(event);
  repository.findRecipients.mockResolvedValue([]);
  repository.findEventManagers.mockResolvedValue([]);
  repository.findAudience.mockResolvedValue([]);
  repository.findSaverIds.mockResolvedValue([]);
  repository.takeCancelledWaitlist.mockResolvedValue([]);
  repository.findWaitlist.mockResolvedValue([]);
  repository.findPersonNames.mockResolvedValue({
    name: 'Jana Nováková',
    nickname: 'Jana Nováková',
  });
  const email = mock<EmailService>();
  email.sendEmail.mockResolvedValue(undefined);
  // #346: by default every recipient is close to the person, so the texts carry the full name
  const people = mock<PersonRepository>();
  people.closeAmong.mockImplementation((_viewer, ids) =>
    Promise.resolve(new Set(ids)),
  );
  people.closeViewers.mockImplementation((_person, viewers) =>
    Promise.resolve(new Set(viewers)),
  );
  const service = new NotificationService(
    repository,
    email,
    {
      frontendUrl,
      backendUrl: frontendUrl,
      betterAuthSecret: 'test-secret',
    } as Config,
    new PersonNameService(people),
    new BackgroundWork(),
  );
  return { repository, email, service, people };
};

const sentTo = (email: MockProxy<EmailService>): string[] =>
  email.sendEmail.mock.calls.map(([to]) => to);

describe('NotificationService.deliver', () => {
  describe('who gets what (B-041)', () => {
    it('an approved request: the applicants, with a link to the event', async () => {
      const { repository, email, service } = setup();
      repository.findRecipients.mockResolvedValue([jana, tomas]);

      await service.deliver({
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2', 'u3'],
        outcome: 'approved',
      });

      expect(repository.findRecipients).toHaveBeenCalledWith(['u2', 'u3']);
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Máš místo na akci: Deskovky ve středu');
      expect(html).toContain(`${frontendUrl}/akce/e1`);
      // „Nastavení e-mailů“ in the footer (PO-13, review #553)
      expect(JSON.parse(html)).toMatchObject({
        settingsUrl: `${frontendUrl}/profil/nastaveni`,
      });
    });

    it('a rejected request: the applicants too, with the other subject', async () => {
      const { repository, email, service } = setup();
      repository.findRecipients.mockResolvedValue([jana]);

      await service.deliver({
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'rejected',
      });

      expect(sentTo(email)).toEqual([jana.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Žádost o účast nebyla přijata: Deskovky ve středu');
      expect(html).toContain(`${frontendUrl}/akce/e1`);
    });

    it('a change of time or place: everyone with a place or a request, but not the organizer', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana, tomas]);

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
      });

      expect(repository.findAudience).toHaveBeenCalledWith('e1', 'u1');
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Změna u akce: Deskovky ve středu');
      expect(html).toContain(`${frontendUrl}/akce/e1`);
      expect(html).toContain('Louvre');
    });

    it('who waits for a place hears of a change too, in words that fit them', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      repository.findWaitlist.mockResolvedValue([tomas]);
      // tomas saved it as well: told once
      repository.findSaverIds.mockResolvedValue([tomas.id]);

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
      });

      expect(repository.findWaitlist).toHaveBeenCalledWith('e1', 'u1');
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      expect(email.sendEmail.mock.calls[0]![2]).toContain('odhlas se z akce');
      expect(email.sendEmail.mock.calls[1]![2]).toContain(
        'Pořád na ní čekáš na místo.',
      );
      expect(repository.createInApp.mock.calls.map(([ids]) => ids)).toEqual([
        [jana.id, tomas.id],
      ]);
    });

    it('a cancellation: the same people, with the reason', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue({
        ...event,
        cancelReason: 'Herna má zavřeno.',
      });
      repository.findAudience.mockResolvedValue([jana, tomas]);

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(repository.findAudience).toHaveBeenCalledWith('e1', 'u1');
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Akce zrušena: Deskovky ve středu');
      expect(html).toContain('Herna má zavřeno.');
      expect(html).toContain(`${frontendUrl}/akce/e1`);
      // each their own „Odhlásit tyhle e-maily“ and List-Unsubscribe (QA-A059)
      const [, , tomasHtml, tomasOptions] = email.sendEmail.mock.calls[1]!;
      expect(html).toContain(
        `${frontendUrl}/odhlasit-emaily/${jana.id}.emailEventUpdates.`,
      );
      expect(tomasHtml).toContain(
        `${frontendUrl}/odhlasit-emaily/${tomas.id}.emailEventUpdates.`,
      );
      expect(tomasOptions?.headers?.['List-Unsubscribe']).toContain(
        `/api/email-unsubscribe/${tomas.id}.emailEventUpdates.`,
      );
    });

    it('who saved the event hears of a change in the centre, without an e-mail (#80)', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      // jana has a place and saved it too: told once; u7 only saved it
      repository.findSaverIds.mockResolvedValue(['u2', 'u7']);

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
      });

      expect(repository.findSaverIds).toHaveBeenCalledWith('e1', 'u1');
      expect(repository.createInApp).toHaveBeenCalledWith(
        ['u2'],
        expect.objectContaining({
          text: 'U akce „Deskovky ve středu“ se změnilo místo.',
        }),
      );
      // their own words (Figma C-07): the line says it is the one they saved
      expect(repository.createInApp).toHaveBeenCalledWith(['u7'], {
        type: 'event_changed',
        targetType: 'event',
        targetId: 'e1',
        text: 'U uložené akce „Deskovky ve středu“ se změnilo místo.',
      });
      expect(sentTo(email)).toEqual([jana.email]);
    });

    it('who saved it is told even when the participants’ upozornění fails to save (review #710)', async () => {
      const { repository, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      repository.findSaverIds.mockResolvedValue(['u7']);
      repository.createInApp.mockRejectedValueOnce(new Error('db down'));

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(repository.createInApp).toHaveBeenLastCalledWith(
        ['u7'],
        expect.objectContaining({
          text: 'Uložená akce „Deskovky ve středu“ byla zrušena.',
        }),
      );
    });

    it('a cancellation reaches who saved it, even with nobody signed up (#80)', async () => {
      const { repository, email, service } = setup();
      repository.findSaverIds.mockResolvedValue(['u7']);

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(repository.createInApp).toHaveBeenCalledWith(['u7'], {
        type: 'event_cancelled',
        targetType: 'event',
        targetId: 'e1',
        text: 'Uložená akce „Deskovky ve středu“ byla zrušena.',
      });
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('a change by a group’s admin: the organizer hears of it, the admin does not (QA-A177)', async () => {
      const { repository, email, service } = setup();
      // tomas (u3) is the admin who changed it; findAudience leaves him out
      repository.findAudience.mockResolvedValue([jana]);
      repository.findRecipients.mockResolvedValue([organizer]);

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
        byUserId: 'u3',
      });

      expect(repository.findAudience).toHaveBeenCalledWith('e1', 'u3');
      expect(repository.findRecipients).toHaveBeenCalledWith(['u1']);
      expect(sentTo(email)).toEqual([organizer.email, jana.email]);
      // the organizer's own copy: who changed it, no hint to sign out of their own event (review #694)
      const [[, , toOrganizer], [, , toParticipant]] = email.sendEmail.mock
        .calls as [string, string, string][];
      expect(toOrganizer).toContain('Změnu udělal správce skupiny');
      expect(toOrganizer).not.toContain('odhlas se z akce');
      expect(toParticipant).toContain('odhlas se z akce');
    });

    it('a cancellation by a group’s admin: the organizer too, once even when signed up (QA-A177)', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([organizer, jana]);
      repository.findRecipients.mockResolvedValue([organizer]);

      await service.deliver({
        type: 'event-cancelled',
        eventId: 'e1',
        byUserId: 'u3',
      });

      expect(repository.findAudience).toHaveBeenCalledWith('e1', 'u3');
      expect(sentTo(email)).toEqual([organizer.email, jana.email]);
    });

    it('the organizer’s own change: nobody asks for the organizer separately', async () => {
      const { repository, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);

      await service.deliver({
        type: 'event-cancelled',
        eventId: 'e1',
        byUserId: 'u1',
      });

      expect(repository.findAudience).toHaveBeenCalledWith('e1', 'u1');
      expect(repository.findRecipients).not.toHaveBeenCalled();
    });

    it('a new request: whoever runs the event, with the applicant and what they wrote', async () => {
      const { repository, email, service } = setup();
      repository.findEventManagers.mockResolvedValue([organizer]);

      await service.deliver({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: 'Hraju rád a pozvu kamaráda.',
      });

      expect(repository.findEventManagers).toHaveBeenCalledWith('e1');
      expect(repository.findPersonNames).toHaveBeenCalledWith('u2');
      expect(sentTo(email)).toEqual([organizer.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Nová žádost o účast: Deskovky ve středu');
      expect(html).toContain('Jana Nováková');
      expect(html).toContain('Hraju rád a pozvu kamaráda.');
      expect(html).toContain(`${frontendUrl}/akce/e1#zadosti`);
    });

    it('the same person asking again within 24 hours: no second upozornění or e-mail (QA-A022)', async () => {
      const { repository, email, service } = setup();
      repository.findEventManagers.mockResolvedValue([organizer]);
      repository.hasUndecidedInAppSince.mockResolvedValue(true);
      const before = Date.now();

      await service.deliver({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: 'znovu',
      });

      const [key, since, decisions] =
        repository.hasUndecidedInAppSince.mock.calls[0]!;
      // asked again after a decision, it is a new request (QA-A207)
      expect(decisions).toEqual(['request_approved', 'request_rejected']);
      expect(key).toEqual({
        type: 'request_received',
        targetId: 'e1',
        actorId: 'u2',
      });
      const hours = (before - since.getTime()) / 3_600_000;
      expect(hours).toBeGreaterThan(23.99);
      expect(hours).toBeLessThan(24.01);
      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
      // still waiting: the bell lights again, without a second e-mail (review #694)
      expect(repository.reopenInApp).toHaveBeenCalledWith(key, since);
    });

    it('a request asked again after a decision on the earlier one reaches the organizer (QA-A207)', async () => {
      const { repository, email, service } = setup();
      repository.findEventManagers.mockResolvedValue([organizer]);
      repository.hasUndecidedInAppSince.mockResolvedValue(false);

      await service.deliver({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: null,
      });

      expect(repository.hasInAppSince).not.toHaveBeenCalled();
      expect(sentTo(email)).toEqual([organizer.email]);
    });

    it('a cancellation is never held back as a repeat', async () => {
      const { repository, service } = setup();
      repository.hasInAppSince.mockResolvedValue(true);

      await service.deliver({
        type: 'event-cancelled',
        eventId: 'e1',
      } as never);

      expect(repository.hasInAppSince).not.toHaveBeenCalled();
    });

    it('a participant leaving: whoever runs the event, with who is still in', async () => {
      const { repository, email, service } = setup();
      repository.findEventManagers.mockResolvedValue([organizer]);

      await service.deliver({
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u2',
      });

      expect(sentTo(email)).toEqual([organizer.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0]!;
      expect(subject).toBe('Odhlášení z akce: Deskovky ve středu');
      expect(html).toContain('Jana Nováková');
      expect(html).toContain('3 z 6');
      expect(html).toContain(`${frontendUrl}/akce/e1#ucastnici`);
    });

    it('a group event: its admins hear of a request too, the applicant never (QA-A330)', async () => {
      const { repository, email, service } = setup();
      const admin = {
        ...organizer,
        id: 'u3',
        name: 'Tomáš',
        email: 'tomas@example.com',
      };
      const applicantAdmin = { ...jana, id: 'u2' };
      repository.findEventManagers.mockResolvedValue([
        organizer,
        applicantAdmin,
        admin,
      ]);

      await service.deliver({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: null,
      });

      expect(sentTo(email).sort()).toEqual(
        [organizer.email, admin.email].sort(),
      );
      expect(repository.createInApp).toHaveBeenCalledWith(
        ['u1', 'u3'],
        expect.objectContaining({ type: 'request_received' }),
      );
    });

    it('a sign-up to an open event stays the organizer’s alone (#86)', async () => {
      const { repository, service } = setup();
      repository.findRecipients.mockResolvedValue([organizer]);

      await service.deliver({
        type: 'participant-joined',
        eventId: 'e1',
        participantId: 'u2',
      });

      expect(repository.findRecipients).toHaveBeenCalledWith(['u1']);
      expect(repository.findEventManagers).not.toHaveBeenCalled();
    });

    it('a removal: only the removed participant (#60)', async () => {
      const { repository, email, service } = setup();
      repository.findRecipients.mockResolvedValue([jana]);

      await service.deliver({
        type: 'participant-removed',
        eventId: 'e1',
        participantId: 'u2',
      });

      expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
      expect(sentTo(email)).toEqual([jana.email]);
      expect(email.sendEmail.mock.calls[0]![1]).toBe(
        'Už nemáš místo na akci: Deskovky ve středu',
      );
    });

    it('the organizer hears nothing of what they did themselves', async () => {
      const { repository, email, service } = setup();

      await service.deliver({
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u1',
      });

      expect(repository.findRecipients).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('a group announcement (#194)', () => {
    const announcement = {
      id: 'an1',
      subject: 'Přes svátky se nehraje',
      body: 'Pauza do 6. 1.',
      senderId: 'u1',
      group: { id: 'g1', name: 'Florbal Podvinný mlýn' },
    };

    it('goes to every active member, the admin who wrote it too, with a link to the group', async () => {
      const { repository, email, service } = setup();
      repository.findAnnouncement.mockResolvedValue(announcement);
      repository.findActiveMembers.mockResolvedValue([organizer, jana, tomas]);

      await service.deliver({
        type: 'group-announcement',
        announcementId: 'an1',
      });

      expect(repository.findActiveMembers).toHaveBeenCalledWith('g1');
      expect(repository.findEvent).not.toHaveBeenCalled();
      expect(sentTo(email)).toEqual([organizer.email, jana.email, tomas.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0];
      expect(subject).toBe('Florbal Podvinný mlýn: Přes svátky se nehraje');
      expect(html).toContain(`${frontendUrl}/skupiny/g1`);
      expect(html).toContain('Pauza do 6. 1.');
    });

    it('one that is gone sends nothing', async () => {
      const { repository, email, service } = setup();
      repository.findAnnouncement.mockResolvedValue(null);

      await service.deliver({
        type: 'group-announcement',
        announcementId: 'an1',
      });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('nobody to write to sends nothing', async () => {
      const { repository, email, service } = setup();
      repository.findAnnouncement.mockResolvedValue(announcement);
      repository.findActiveMembers.mockResolvedValue([]);

      await service.deliver({
        type: 'group-announcement',
        announcementId: 'an1',
      });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('a failed lookup is logged with the announcement id, never thrown', async () => {
      const { repository, service } = setup();
      const error = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      repository.findAnnouncement.mockRejectedValue(new Error('db down'));

      await expect(
        service.deliver({ type: 'group-announcement', announcementId: 'an1' }),
      ).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('oznámení an1'),
      );
      error.mockRestore();
    });
  });

  describe("the organizer's message (#176)", () => {
    const message = {
      id: 'm1',
      subject: 'Sraz u vchodu',
      body: 'Sraz v 17:50 u vchodu.\n\nVezmi si sálovky.',
      senderId: 'u1',
      event: { id: 'e1', title: 'Deskovky ve středu' },
    };

    it('goes to the approved participants, not the organizer, with a link to the event', async () => {
      const { repository, email, service } = setup();
      repository.findEventMessage.mockResolvedValue(message);
      repository.findApprovedParticipants.mockResolvedValue([jana, tomas]);

      await service.deliver({
        type: 'event-message',
        eventId: 'e1',
        messageId: 'm1',
      });

      // the organizer who wrote it is left out by the query
      expect(repository.findApprovedParticipants).toHaveBeenCalledWith(
        'e1',
        'u1',
      );
      expect(repository.findAudience).not.toHaveBeenCalled();
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      const [, subject, html] = email.sendEmail.mock.calls[0];
      expect(subject).toBe('Deskovky ve středu: Sraz u vchodu');
      expect(html).toContain(`${frontendUrl}/akce/e1`);
      expect(html).toContain('Vezmi si sálovky.');
    });

    it('one that is gone sends nothing', async () => {
      const { repository, email, service } = setup();
      repository.findEventMessage.mockResolvedValue(null);

      await service.deliver({
        type: 'event-message',
        eventId: 'e1',
        messageId: 'm1',
      });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('nobody approved yet sends nothing', async () => {
      const { repository, email, service } = setup();
      repository.findEventMessage.mockResolvedValue(message);
      repository.findApprovedParticipants.mockResolvedValue([]);

      await service.deliver({
        type: 'event-message',
        eventId: 'e1',
        messageId: 'm1',
      });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('one failed e-mail is logged and the others still go out', async () => {
      const { repository, email, service } = setup();
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      repository.findEventMessage.mockResolvedValue(message);
      repository.findApprovedParticipants.mockResolvedValue([jana, tomas]);
      email.sendEmail.mockRejectedValueOnce(new Error('smtp down'));

      await expect(
        service.deliver({
          type: 'event-message',
          eventId: 'e1',
          messageId: 'm1',
        }),
      ).resolves.toBeUndefined();
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('zpráva m1'));
      warn.mockRestore();
    });
  });

  describe('a repeated event (QA-A062)', () => {
    it('goes to who went to the past event, named after the new one’s organizer', async () => {
      const { repository, email, service } = setup();
      repository.findPastParticipants.mockResolvedValue([jana, tomas]);
      repository.findPersonNames.mockResolvedValue({
        name: 'Petra Nováková',
        nickname: 'Petra N.',
      });

      await service.deliver({
        type: 'event-repeated',
        eventId: 'e1',
        fromEventId: 'e0',
      });

      // the past event's people, left out those already on the new one
      expect(repository.findPastParticipants).toHaveBeenCalledWith('e0', 'e1');
      expect(repository.findPersonNames).toHaveBeenCalledWith('u1');
      expect(repository.createInApp).toHaveBeenCalledWith(
        ['u2', 'u3'],
        expect.objectContaining({
          type: 'event_repeated',
          targetType: 'event',
          targetId: 'e1',
          text: expect.stringMatching(
            /^Petra Nováková pořádá další termín akce .*Minule to bylo i s tebou\.$/,
          ),
        }),
      );
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
    });

    it('nobody from last time: nothing written or sent', async () => {
      const { repository, email, service } = setup();
      repository.findPastParticipants.mockResolvedValue([]);

      await service.deliver({
        type: 'event-repeated',
        eventId: 'e1',
        fromEventId: 'e0',
      });

      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('when there is nothing to send', () => {
    it('an event that is gone sends nothing', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue(null);

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('nobody to tell sends nothing', async () => {
      const { email, service } = setup();

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(email.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('a failure never breaks anything (B-040)', () => {
    let warn: jest.SpyInstance;
    let error: jest.SpyInstance;
    beforeEach(() => {
      warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    });
    afterEach(() => jest.restoreAllMocks());

    it('a mail that fails is skipped and the others still go out', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana, tomas]);
      email.sendEmail
        .mockRejectedValueOnce(
          Object.assign(new Error('550 no such user jana@example.com'), {
            code: 'EENVELOPE',
          }),
        )
        .mockResolvedValue(undefined);

      await expect(
        service.deliver({ type: 'event-cancelled', eventId: 'e1' }),
      ).resolves.toBeUndefined();

      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      expect(warn).toHaveBeenCalledTimes(1);
      // who it was and what kind of failure, never the address an SMTP error quotes
      const logged = String(warn.mock.calls[0]![0]);
      expect(logged).toContain('u2');
      expect(logged).toContain('EENVELOPE');
      expect(logged).not.toContain('jana@example.com');
    });

    it('never logs arbitrary error names, unknown codes or provider messages', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      email.sendEmail.mockRejectedValue(
        Object.assign(new Error('test-private-provider-message'), {
          name: 'private@example.com',
          code: 'TEST_PRIVATE_TOKEN',
        }),
      );
      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });
      expect(warn).toHaveBeenCalledTimes(1);
      const logged = String(warn.mock.calls[0]![0]);
      expect(logged).toContain('Error');
      expect(logged).not.toMatch(
        /private@example|TEST_PRIVATE_TOKEN|test-private-provider-message/,
      );
    });

    it('a lookup that fails is logged, not thrown', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockRejectedValue(new Error('db down'));

      await expect(
        service.deliver({ type: 'event-cancelled', eventId: 'e1' }),
      ).resolves.toBeUndefined();

      expect(email.sendEmail).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledTimes(1);
    });
  });
});

describe('NotificationService.deliver: the centre (#86)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('writes one upozornění for each person the e-mail goes to, before the mails', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana, tomas]);
    const order: string[] = [];
    repository.createInApp.mockImplementation(async () => {
      order.push('centre');
    });
    email.sendEmail.mockImplementation(async () => {
      order.push('mail');
    });

    await service.deliver({
      type: 'request-decided',
      eventId: 'e1',
      userIds: ['u2', 'u3'],
      outcome: 'approved',
    });

    expect(repository.createInApp).toHaveBeenCalledTimes(1);
    expect(repository.createInApp).toHaveBeenCalledWith(['u2', 'u3'], {
      type: 'request_approved',
      targetType: 'event',
      targetId: 'e1',
      text: 'Tvoje žádost o účast na akci „Deskovky ve středu“ byla schválena.',
    });
    expect(order).toEqual(['centre', 'mail', 'mail']);
  });

  // #464: the organizer with the reason, the participants without it – both by e-mail too (review #507)
  it('a hidden event: the organizer gets the reason by e-mail, the participants an e-mail without it', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([organizer]);
    repository.findAudience.mockResolvedValue([jana, tomas]);

    await service.deliver({
      type: 'event-hidden',
      eventId: 'e1',
      reason: 'Podvodná akce',
    });
    expect(repository.findRecipients).toHaveBeenCalledWith(['u1']);
    expect(sentTo(email)).toEqual([organizer.email]);
    expect(email.sendEmail.mock.calls[0]![2]).toContain('Podvodná akce');

    email.sendEmail.mockClear();
    await service.deliver({ type: 'event-hidden-participants', eventId: 'e1' });
    expect(sentTo(email)).toEqual([jana.email, tomas.email]);
    expect(email.sendEmail.mock.calls[0]![2]).not.toContain('Podvodná akce');
    expect(repository.createInApp).toHaveBeenLastCalledWith(['u2', 'u3'], {
      type: 'event_hidden',
      targetType: 'event',
      targetId: 'e1',
      text: 'Akce „Deskovky ve středu“ už není dostupná.',
    });
  });

  describe('a freed place (PO-08, #547)', () => {
    // the place must still be there when the upozornění goes out, so the event is ahead
    // (with approval nobody gets it by themselves)
    const ahead: NotifiedEvent = {
      ...event,
      approvalMode: 'approval',
      startsAt: new Date('2099-11-11T17:00:00.000Z'),
      approvedCount: 5,
    };

    it('who got the place hears of it, in the centre and by e-mail', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue(ahead);
      repository.findRecipients.mockResolvedValue([jana]);

      await service.deliver({
        type: 'place-assigned',
        eventId: 'e1',
        participantId: 'u2',
      });

      expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
      expect(repository.createInApp).toHaveBeenCalledWith(['u2'], {
        type: 'place_assigned',
        targetType: 'event',
        targetId: 'e1',
        text: 'Máš místo na akci „Deskovky ve středu“, uvolnilo se pro tebe.',
      });
      expect(sentTo(email)).toEqual([jana.email]);
    });

    it('where the places are given by themselves the waitlist is told nothing', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue({
        ...ahead,
        approvalMode: 'open',
      });

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(repository.claimWaitlist).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('everyone on the waitlist hears of it, in the centre and by e-mail', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue(ahead);
      repository.claimWaitlist.mockResolvedValue([jana, tomas]);

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(repository.claimWaitlist).toHaveBeenCalledWith(
        'e1',
        expect.any(Date),
      );
      expect(repository.createInApp).toHaveBeenCalledWith(['u2', 'u3'], {
        type: 'place_freed',
        targetType: 'event',
        targetId: 'e1',
        text: 'Na akci „Deskovky ve středu“ se uvolnilo místo.',
      });
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      // never the participants or the organizer: they have their place
      expect(repository.findAudience).not.toHaveBeenCalled();
    });

    it('no „Nastavení e-mailů“ in it: no switch stops this e-mail (QA-A159)', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue(ahead);
      repository.claimWaitlist.mockResolvedValue([jana]);

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      const [, , html] = email.sendEmail.mock.calls[0]!;
      expect(JSON.parse(html).settingsUrl).toBeUndefined();
    });

    it('taken again before it went out: nobody is told, the waitlist is not even read', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 6 });
      repository.claimWaitlist.mockResolvedValue([jana]);

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(repository.claimWaitlist).not.toHaveBeenCalled();
      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('a started event: nothing to take any more', async () => {
      const { repository, email, service } = setup();
      // the shared fixture starts in the past
      repository.findEvent.mockResolvedValue({ ...event, approvedCount: 5 });
      repository.claimWaitlist.mockResolvedValue([jana]);

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('nobody waits, or all were told of this free place already: nothing is written', async () => {
      const { repository, email, service } = setup();
      repository.findEvent.mockResolvedValue(ahead);
      repository.claimWaitlist.mockResolvedValue([]);

      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('a freed place is never missed, nor told twice (review #550)', () => {
    const ahead: NotifiedEvent = {
      ...event,
      approvalMode: 'approval',
      startsAt: new Date('2099-11-11T17:00:00.000Z'),
      maxParticipants: 6,
    };
    /**
     * The waitlist as the database keeps it: `claimWaitlist` marks who has
     * `notifiedAt` null, `releaseWaitlistClaim` gives the mark back, and the
     * event full again clears it (`EventRepository`, tested there).
     */
    const waitlist = (
      repository: MockProxy<NotificationRepository>,
      waiting: Recipient[],
    ): { fillAgain: () => void } => {
      const notifiedAt = new Map<string, Date | null>(
        waiting.map(({ id }) => [id, null]),
      );
      repository.claimWaitlist.mockImplementation(async (_eventId, at) => {
        const claimed = waiting.filter(({ id }) => notifiedAt.get(id) === null);
        for (const { id } of claimed) notifiedAt.set(id, at);
        return claimed;
      });
      repository.releaseWaitlistClaim.mockImplementation(
        async (_eventId, at, userIds) => {
          for (const [id, mark] of notifiedAt) {
            if (
              mark?.getTime() === at.getTime() &&
              (!userIds || userIds.includes(id))
            ) {
              notifiedAt.set(id, null);
            }
          }
        },
      );
      return {
        fillAgain: (): void => {
          for (const id of notifiedAt.keys()) notifiedAt.set(id, null);
        },
      };
    };

    beforeEach(() => {
      jest.useFakeTimers({
        doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
      });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('10:00 told, 10:01 taken, 10:15 freed again → told again', async () => {
      const { repository, email, service } = setup();
      const { fillAgain } = waitlist(repository, [tomas]);

      jest.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 5 });
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      expect(sentTo(email)).toEqual([tomas.email]);

      // 10:01 somebody joins into it: full again, in the join's transaction
      fillAgain();

      jest.setSystemTime(new Date('2026-11-29T10:15:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      expect(sentTo(email)).toEqual([tomas.email, tomas.email]);
    });

    it('places freed one by one while the first is still free: told once', async () => {
      const { repository, email, service } = setup();
      waitlist(repository, [jana, tomas]);
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 5 });

      jest.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 4 });
      jest.setSystemTime(new Date('2026-11-29T11:30:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      expect(repository.createInApp).toHaveBeenCalledTimes(1);
    });

    it('an e-mail that failed gives that claim back: the next freed place tells them', async () => {
      const { repository, email, service } = setup();
      waitlist(repository, [jana, tomas]);
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 5 });
      email.sendEmail.mockImplementation(async (to) => {
        if (to === jana.email) throw new Error('provider down');
      });

      jest.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      expect(repository.releaseWaitlistClaim).toHaveBeenCalledWith(
        'e1',
        new Date('2026-11-29T10:00:00.000Z'),
        ['u2'],
      );

      email.sendEmail.mockResolvedValue(undefined);
      email.sendEmail.mockClear();
      jest.setSystemTime(new Date('2026-11-29T10:05:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      // Tomáš got it the first time, Jana now
      expect(sentTo(email)).toEqual([jana.email]);
    });

    it('a failure before any e-mail went gives the whole claim back', async () => {
      const { repository, email, service } = setup();
      waitlist(repository, [jana]);
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 5 });
      const render = jest.requireMock<{ renderEmail: jest.Mock }>(
        '@/core/email/render',
      ).renderEmail;
      render.mockRejectedValueOnce(new Error('render failed'));

      jest.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });

      expect(email.sendEmail).not.toHaveBeenCalled();
      expect(repository.releaseWaitlistClaim).toHaveBeenCalledWith(
        'e1',
        new Date('2026-11-29T10:00:00.000Z'),
        undefined,
      );
    });

    it('a message that can’t be composed after the claim gives the claim back', async () => {
      const { repository, email, service } = setup();
      waitlist(repository, [jana]);
      repository.findEvent.mockResolvedValue({ ...ahead, approvedCount: 5 });
      const compose = jest
        .spyOn(messages, 'composeMessage')
        .mockImplementationOnce(() => {
          throw new Error('compose failed');
        });

      jest.setSystemTime(new Date('2026-11-29T10:00:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      compose.mockRestore();

      expect(repository.createInApp).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
      expect(repository.releaseWaitlistClaim).toHaveBeenCalledWith(
        'e1',
        new Date('2026-11-29T10:00:00.000Z'),
        undefined,
      );

      // the next freed place tells her
      jest.setSystemTime(new Date('2026-11-29T10:05:00.000Z'));
      await service.deliver({ type: 'place-freed', eventId: 'e1' });
      expect(sentTo(email)).toEqual([jana.email]);
    });

    it('other notifications never touch the waitlist claims', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      email.sendEmail.mockRejectedValue(new Error('provider down'));

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
      });

      expect(repository.releaseWaitlistClaim).not.toHaveBeenCalled();
    });
  });

  describe('a cancellation tells the waitlist too (PO-08, review #550)', () => {
    it('participants and the waiting hear of it, each once', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      repository.takeCancelledWaitlist.mockResolvedValue([tomas, jana]);

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(repository.takeCancelledWaitlist).toHaveBeenCalledWith('e1');
      expect(sentTo(email)).toEqual([jana.email, tomas.email]);
      expect(repository.createInApp).toHaveBeenCalledWith(
        ['u2', 'u3'],
        expect.objectContaining({ type: 'event_cancelled' }),
      );
    });

    it('the waitlist unreadable: the participants are told anyway', async () => {
      const { repository, email, service } = setup();
      repository.findAudience.mockResolvedValue([jana]);
      repository.takeCancelledWaitlist.mockRejectedValue(new Error('db'));

      await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

      expect(sentTo(email)).toEqual([jana.email]);
    });

    it('a change of time or place is not for the waitlist', async () => {
      const { repository, service } = setup();

      await service.deliver({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: 'Herna', to: 'Louvre' },
          price: null,
        },
      });

      expect(repository.takeCancelledWaitlist).not.toHaveBeenCalled();
    });
  });

  it('the organizer hears of a request with the applicant’s name', async () => {
    const { repository, service } = setup();
    repository.findEventManagers.mockResolvedValue([organizer]);

    await service.deliver({
      type: 'request-received',
      eventId: 'e1',
      applicantId: 'u2',
      message: null,
    });

    expect(repository.createInApp).toHaveBeenCalledWith(['u1'], {
      type: 'request_received',
      targetType: 'event',
      targetId: 'e1',
      text: 'Jana Nováková se chce zúčastnit akce „Deskovky ve středu“.',
      actorId: 'u2',
    });
  });

  it('a group announcement: every member but its author, who still gets the e-mail', async () => {
    const { repository, email, service } = setup();
    repository.findAnnouncement.mockResolvedValue({
      id: 'an1',
      subject: 'Přes svátky se nehraje',
      body: 'Pauza do 6. 1.',
      senderId: 'u1',
      group: { id: 'g1', name: 'Florbal Podvinný mlýn' },
    });
    repository.findActiveMembers.mockResolvedValue([organizer, jana, tomas]);

    await service.deliver({
      type: 'group-announcement',
      announcementId: 'an1',
    });

    expect(repository.createInApp).toHaveBeenCalledWith(['u2', 'u3'], {
      type: 'group_announcement',
      targetType: 'group',
      targetId: 'g1',
      text: 'Nové oznámení ve skupině „Florbal Podvinný mlýn“: Přes svátky se nehraje',
    });
    expect(sentTo(email)).toEqual([organizer.email, jana.email, tomas.email]);
  });

  it('the organizer’s message: the approved participants it is sent to', async () => {
    const { repository, service } = setup();
    repository.findEventMessage.mockResolvedValue({
      id: 'm1',
      subject: 'Sraz u vchodu',
      body: 'Sraz v 17:50 u vchodu.',
      senderId: 'u1',
      event: { id: 'e1', title: 'Deskovky ve středu' },
    });
    repository.findApprovedParticipants.mockResolvedValue([jana]);

    await service.deliver({
      type: 'event-message',
      eventId: 'e1',
      messageId: 'm1',
    });

    expect(repository.createInApp).toHaveBeenCalledWith(['u2'], {
      type: 'event_message',
      targetType: 'event',
      targetId: 'e1',
      text: 'Nová zpráva k akci „Deskovky ve středu“: Sraz u vchodu',
    });
  });

  it('a request to join a group: its active admins, never the applicant', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findGroupAdmins.mockResolvedValue([organizer, jana]);

    await service.deliver({
      type: 'group-join-request',
      groupId: 'g1',
      applicantId: 'u2',
      message: null,
    });

    expect(repository.findGroupAdmins).toHaveBeenCalledWith('g1');
    expect(repository.createInApp).toHaveBeenCalledWith(['u1'], {
      type: 'group_join_request',
      targetType: 'group',
      targetId: 'g1',
      text: 'Jana Nováková chce do skupiny „Florbal“.',
      actorId: 'u2',
    });
    expect(sentTo(email)).toEqual([organizer.email]);
  });

  it('joined through the invite link: the admins, in the centre only, never the newcomer (#352)', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findGroupAdmins.mockResolvedValue([organizer, tomas]);

    await service.deliver({
      type: 'group-invite-joined',
      groupId: 'g1',
      userId: 'u2',
    });

    expect(repository.findGroupAdmins).toHaveBeenCalledWith('g1');
    expect(repository.createInApp).toHaveBeenCalledWith(['u1', 'u3'], {
      type: 'group_invite_joined',
      targetType: 'group',
      targetId: 'g1',
      text: 'Jana Nováková je nově ve skupině „Florbal“ přes pozvánku.',
      actorId: 'u2',
    });
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a decided request to join: the applicant', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findRecipients.mockResolvedValue([jana]);

    await service.deliver({
      type: 'group-request-decided',
      groupId: 'g1',
      userId: 'u2',
      outcome: 'rejected',
    });

    expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2'],
      expect.objectContaining({ type: 'group_request_rejected' }),
    );
    expect(sentTo(email)).toEqual([jana.email]);
  });

  it.each([
    ['removed' as const, 'group_member_removed'],
    ['blocked' as const, 'group_member_blocked'],
  ])(
    'a member the admin %s hears of it in the centre and by e-mail, whatever the switches (#63)',
    async (outcome, type) => {
      const { repository, email, service } = setup();
      repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
      // every switch off: no switch turns this one off (decided 4. 12., as #463)
      repository.findRecipients.mockResolvedValue([
        { ...jana, emailRequests: false, emailEventUpdates: false },
      ]);

      await service.deliver({
        type: 'group-member-removed',
        groupId: 'g1',
        userId: 'u2',
        outcome,
      });

      expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
      expect(repository.createInApp).toHaveBeenCalledWith(
        ['u2'],
        expect.objectContaining({ type, targetType: 'group', targetId: 'g1' }),
      );
      expect(sentTo(email)).toEqual([jana.email]);
      expect(email.sendEmail.mock.calls[0]![1]).toBe(
        outcome === 'blocked'
          ? 'Zablokování ve skupině: Florbal'
          : 'Už nejsi ve skupině: Florbal',
      );
    },
  );

  it('a deactivated group: every active member, admins too, but not who deactivated it (#463)', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findActiveMembers.mockResolvedValue([organizer, jana, tomas]);

    await service.deliver({
      type: 'group-deactivated',
      groupId: 'g1',
      byUserId: 'u1',
    });

    expect(repository.findActiveMembers).toHaveBeenCalledWith('g1');
    expect(repository.createInApp).toHaveBeenCalledWith(['u2', 'u3'], {
      type: 'group_deactivated',
      targetType: 'group',
      targetId: 'g1',
      text: 'Skupina „Florbal“ už není aktivní.',
    });
    expect(sentTo(email)).toEqual([jana.email, tomas.email]);
    expect(email.sendEmail).toHaveBeenCalledWith(
      jana.email,
      'Skupina už není aktivní: Florbal',
      expect.any(String),
    );
  });

  // B-051, Figma E-01 type 10, decided 3. 12. (#598): one e-mail per member is enough
  it('an event cancelled with its group: its members only in the centre, the others by e-mail too', async () => {
    const { repository, email, service } = setup();
    repository.findAudience.mockResolvedValue([jana, tomas]);
    repository.findActiveMembers.mockResolvedValue([organizer, jana]);

    await service.deliver({
      type: 'event-cancelled',
      eventId: 'e1',
      deactivatedGroupId: 'g1',
    });

    expect(repository.findActiveMembers).toHaveBeenCalledWith('g1');
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2', 'u3'],
      expect.objectContaining({ type: 'event_cancelled' }),
    );
    expect(sentTo(email)).toEqual([tomas.email]);
  });

  // the waitlist is taken by then: a failed read must not lose the cancel (review #600)
  it('members that can’t be read: everybody still hears of the cancel, by e-mail too', async () => {
    const { repository, email, service } = setup();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    repository.findAudience.mockResolvedValue([jana, tomas]);
    repository.findActiveMembers.mockRejectedValue(new Error('db down'));

    await service.deliver({
      type: 'event-cancelled',
      eventId: 'e1',
      deactivatedGroupId: 'g1',
    });

    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2', 'u3'],
      expect.objectContaining({ type: 'event_cancelled' }),
    );
    expect(sentTo(email)).toEqual([jana.email, tomas.email]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('skupiny g1'));
    warn.mockRestore();
  });

  it('an organizer’s cancel e-mails the members as before', async () => {
    const { repository, email, service } = setup();
    repository.findAudience.mockResolvedValue([jana]);

    await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

    expect(repository.findActiveMembers).not.toHaveBeenCalled();
    expect(sentTo(email)).toEqual([jana.email]);
  });

  it('a deactivated group with nobody else in it tells nobody (#463)', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findActiveMembers.mockResolvedValue([organizer]);

    await service.deliver({
      type: 'group-deactivated',
      groupId: 'g1',
      byUserId: 'u1',
    });

    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a group that is gone tells nobody', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue(null);

    await service.deliver({
      type: 'group-request-decided',
      groupId: 'g1',
      userId: 'u2',
      outcome: 'approved',
    });

    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a friend request: the one asked, by e-mail and in the centre, naming who asks', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);
    repository.findPersonNames.mockResolvedValue({
      name: 'Petra',
      nickname: 'Petra',
    });

    await service.deliver({ type: 'friend-request', fromId: 'u1', toId: 'u2' });

    expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
    expect(repository.findPersonNames).toHaveBeenCalledWith('u1');
    expect(repository.findEvent).not.toHaveBeenCalled();
    expect(repository.createInApp).toHaveBeenCalledWith(['u2'], {
      type: 'friend_request',
      targetType: 'user',
      targetId: 'u1',
      text: 'Petra ti posílá žádost o přátelství.',
    });
    expect(sentTo(email)).toEqual([jana.email]);
    expect(email.sendEmail.mock.calls[0]![1]).toBe(
      'Žádost o přátelství: Petra',
    );
  });

  // PO 26. 11.: a new rating, in the centre only
  it('a new rating of the event tells its organizer in the centre, by no e-mail', async () => {
    const { repository, email, service } = setup();
    repository.findEvent.mockResolvedValue(event);
    repository.findRecipients.mockResolvedValue([jana]);

    await service.deliver({ type: 'event-rated', eventId: event.id });

    expect(repository.findRecipients).toHaveBeenCalledWith([event.organizerId]);
    expect(repository.createInApp).toHaveBeenCalledWith(
      [jana.id],
      expect.objectContaining({ type: 'event_rated', targetId: event.id }),
    );
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('the rated participants hear of it', async () => {
    const { repository, service } = setup();
    repository.findEvent.mockResolvedValue(event);
    repository.findRecipients.mockResolvedValue([jana]);

    await service.deliver({
      type: 'participant-rated',
      eventId: event.id,
      participantIds: [jana.id],
    });
    expect(repository.findRecipients).toHaveBeenCalledWith([jana.id]);
    expect(repository.createInApp).toHaveBeenCalledWith(
      [jana.id],
      expect.objectContaining({ type: 'participant_rated' }),
    );
  });

  it('a rating of a blocked organizer tells nobody (review #433)', async () => {
    const { repository, email, service } = setup();
    repository.findEvent.mockResolvedValue(event);
    // findRecipients leaves out the blocked and the deleted (`blockedAt`, `deletedAt`)
    repository.findRecipients.mockResolvedValue([]);

    await service.deliver({ type: 'event-rated', eventId: event.id });

    expect(repository.findRecipients).toHaveBeenCalledWith([event.organizerId]);
    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a rating of an event that is gone tells nobody', async () => {
    const { repository, service } = setup();
    repository.findEvent.mockResolvedValue(null);

    await service.deliver({ type: 'event-rated', eventId: 'gone' });

    expect(repository.createInApp).not.toHaveBeenCalled();
  });

  it('joining through an invite: the inviter, by e-mail and in the centre, with the request (#406, #554)', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);
    repository.findPersonNames.mockResolvedValue({
      name: 'Petra',
      nickname: 'Petra',
    });

    await service.deliver({
      type: 'friend-invite-joined',
      fromId: 'u1',
      toId: 'u2',
      friendship: 'requested',
    });

    expect(repository.findRecipients).toHaveBeenCalledWith(['u2']);
    expect(repository.createInApp).toHaveBeenCalledWith(['u2'], {
      type: 'friend_invite_joined_request',
      targetType: 'user',
      targetId: 'u1',
      text: 'Petra je nově na HobbyHubu díky tvé pozvánce a posílá ti žádost o přátelství.',
    });
    expect(sentTo(email)).toEqual([jana.email]);
  });

  it('a friend who can’t be written to (blocked, deleted) gets nothing', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([]);

    await service.deliver({
      type: 'friend-accepted',
      fromId: 'u1',
      toId: 'u2',
    });

    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a sign-up to an open event: the organizer in the centre, no e-mail unless asked for', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([organizer]);

    await service.deliver({
      type: 'participant-joined',
      eventId: 'e1',
      participantId: 'u2',
    });

    expect(repository.createInApp).toHaveBeenCalledWith(['u1'], {
      type: 'participant_joined',
      targetType: 'event',
      targetId: 'e1',
      text: 'Jana Nováková jde na akci „Deskovky ve středu“.',
      actorId: 'u2',
    });
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a sign-up to an open event is e-mailed to an organizer who asked for it', async () => {
    const { repository, email, service } = setup();
    repository.findEvent.mockResolvedValue({ ...event, emailOnJoin: true });
    repository.findRecipients.mockResolvedValue([organizer]);

    await service.deliver({
      type: 'participant-joined',
      eventId: 'e1',
      participantId: 'u2',
    });

    expect(sentTo(email)).toEqual([organizer.email]);
    expect(email.sendEmail.mock.calls[0]![1]).toBe(
      'Nová přihláška: Deskovky ve středu',
    );
  });

  it('the organizer signing up to their own event tells nobody', async () => {
    const { repository, email, service } = setup();

    await service.deliver({
      type: 'participant-joined',
      eventId: 'e1',
      participantId: 'u1',
    });

    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('nobody to tell writes nothing', async () => {
    const { repository, service } = setup();

    await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

    expect(repository.createInApp).not.toHaveBeenCalled();
  });

  it('a centre that can’t be written is logged and the e-mails still go', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { repository, email, service } = setup();
    repository.findAudience.mockResolvedValue([jana]);
    repository.createInApp.mockRejectedValue(new Error('db down'));

    await expect(
      service.deliver({ type: 'event-cancelled', eventId: 'e1' }),
    ).resolves.toBeUndefined();

    expect(sentTo(email)).toEqual([jana.email]);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain('centra');
  });
});

describe('e-mail settings (PO-13)', () => {
  it('a switched-off group gets no e-mail, but the upozornění in the centre stays', async () => {
    const { repository, email, service } = setup();
    repository.findAudience.mockResolvedValue([
      { ...jana, emailEventUpdates: false },
      { ...tomas, emailMessages: false },
    ]);

    await service.deliver({ type: 'event-cancelled', eventId: 'e1' });

    expect(sentTo(email)).toEqual([tomas.email]);
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2', 'u3'],
      expect.objectContaining({ type: 'event_cancelled' }),
    );
  });

  it('nobody left to e-mail: still the centre, no rendering', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([
      { ...jana, emailRequests: false },
    ]);

    await service.deliver({
      type: 'request-decided',
      eventId: 'e1',
      userIds: ['u2'],
      outcome: 'approved',
    });

    expect(email.sendEmail).not.toHaveBeenCalled();
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2'],
      expect.objectContaining({ type: 'request_approved' }),
    );
  });

  it('the superadmin’s notice to the organizer ignores the switches', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([
      {
        ...organizer,
        emailReminders: false,
        emailEventUpdates: false,
        emailRequests: false,
        emailMessages: false,
      },
    ]);

    await service.deliver({
      type: 'event-hidden',
      eventId: 'e1',
      reason: 'Spam',
    });

    expect(sentTo(email)).toEqual([organizer.email]);
  });

  // decided with the team (#463): a one-off that the group is over, no switch silences it
  it('the e-mail that the group is no longer active ignores the switches', async () => {
    const { repository, email, service } = setup();
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findActiveMembers.mockResolvedValue([
      {
        ...jana,
        emailReminders: false,
        emailEventUpdates: false,
        emailRequests: false,
        emailMessages: false,
      },
    ]);

    await service.deliver({
      type: 'group-deactivated',
      groupId: 'g1',
      byUserId: 'u1',
    });

    expect(sentTo(email)).toEqual([jana.email]);
  });
});

describe('NotificationService.notify', () => {
  const flush = (): Promise<void> =>
    new Promise((resolve) => setImmediate(resolve));
  const cancelled: Notification = { type: 'event-cancelled', eventId: 'e1' };

  it('returns at once; the mails go out afterwards', async () => {
    const { repository, email, service } = setup();
    repository.findAudience.mockResolvedValue([jana]);

    expect(service.notify(cancelled)).toBeUndefined();
    expect(email.sendEmail).not.toHaveBeenCalled();

    await flush();
    await flush();
    expect(sentTo(email)).toEqual([jana.email]);
  });

  it('never throws, and nothing is left unhandled when everything fails', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { repository, service } = setup();
    repository.findEvent.mockRejectedValue(new Error('db down'));

    expect(() => service.notify(cancelled)).not.toThrow();
    await flush();
    await flush();
    expect(repository.findEvent).toHaveBeenCalledWith('e1');
    jest.restoreAllMocks();
  });
});

// #465, review #506: for the job with its own send log, failures surface
describe('NotificationService.deliverOrThrow', () => {
  const expired: EventNotification = {
    type: 'request-decided',
    eventId: 'e1',
    userIds: ['u2'],
    outcome: 'expired',
  };

  it('writes the upozornění, then sends the e-mail', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);

    await expect(
      service.deliverOrThrow(expired, { inApp: true }),
    ).resolves.toBe(true);

    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2'],
      expect.objectContaining({ type: 'request_expired' }),
    );
    expect(sentTo(email)).toEqual([jana.email]);
    expect(JSON.parse(email.sendEmail.mock.calls[0]![2])).toMatchObject({
      settingsUrl: `${frontendUrl}/profil/nastaveni`,
    });
    expect(repository.createInApp.mock.invocationCallOrder[0]).toBeLessThan(
      email.sendEmail.mock.invocationCallOrder[0]!,
    );
  });

  it('inApp: false sends only the e-mail', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);

    await service.deliverOrThrow(expired, { inApp: false });

    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(sentTo(email)).toEqual([jana.email]);
  });

  it('a centre that can’t be written throws, and no e-mail goes', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);
    repository.createInApp.mockRejectedValue(new Error('db down'));

    await expect(
      service.deliverOrThrow(expired, { inApp: true }),
    ).rejects.toThrow('db down');
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a failed e-mail throws', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([jana]);
    email.sendEmail.mockRejectedValue(new Error('smtp'));

    await expect(
      service.deliverOrThrow(expired, { inApp: true }),
    ).rejects.toThrow('smtp');
  });

  it('„Žádosti a přátelé“ off: the upozornění, no e-mail, done', async () => {
    const { repository, email, service } = setup();
    repository.findRecipients.mockResolvedValue([
      { ...jana, emailRequests: false },
    ]);

    await expect(
      service.deliverOrThrow(expired, { inApp: true }),
    ).resolves.toBe(true);
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2'],
      expect.objectContaining({ type: 'request_expired' }),
    );
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('nobody to tell: false, nothing written', async () => {
    const { repository, email, service } = setup();

    await expect(
      service.deliverOrThrow(expired, { inApp: true }),
    ).resolves.toBe(false);
    expect(repository.createInApp).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });
});

describe('NotificationService: whose name the e-mail says (#346)', () => {
  it('a friend request from somebody not close yet names them by the nickname', async () => {
    const { repository, email, service, people } = setup();
    repository.findRecipients.mockResolvedValue([jana]);
    repository.findPersonNames.mockResolvedValue({
      name: 'Petra Nováková',
      nickname: 'Petra N.',
    });
    people.closeViewers.mockResolvedValue(new Set());

    await service.deliver({ type: 'friend-request', fromId: 'u1', toId: 'u2' });

    const [, subject, html] = email.sendEmail.mock.calls[0]!;
    expect(subject).toBe('Žádost o přátelství: Petra N.');
    expect(html).not.toContain('Petra Nováková');
    expect(repository.createInApp).toHaveBeenCalledWith(
      ['u2'],
      expect.objectContaining({
        text: 'Petra N. ti posílá žádost o přátelství.',
      }),
    );
  });

  it('an application names the applicant by the full name to the organizer, who is close', async () => {
    const { repository, email, service, people } = setup();
    repository.findEventManagers.mockResolvedValue([organizer]);
    repository.findPersonNames.mockResolvedValue({
      name: 'Jana Nováková',
      nickname: 'Jana N.',
    });

    await service.deliver({
      type: 'request-received',
      eventId: 'e1',
      applicantId: 'u2',
      message: null,
    });

    // one lookup: to which recipients is the applicant close
    expect(people.closeViewers).toHaveBeenCalledWith('u2', ['u1']);
    expect(email.sendEmail.mock.calls[0]![2]).toContain('Jana Nováková');
  });
});

describe('NotificationService: one lookup for all recipients (review #601)', () => {
  it('a request to a group with two admins asks once whom the applicant is close to', async () => {
    const { repository, service, people } = setup();
    const admin2 = { id: 'u3', name: 'Tomáš', email: 'tomas@example.com' };
    repository.findGroup.mockResolvedValue({ id: 'g1', name: 'Florbal' });
    repository.findGroupAdmins.mockResolvedValue([organizer, admin2]);

    await service.deliver({
      type: 'group-join-request',
      groupId: 'g1',
      applicantId: 'u2',
      message: null,
    });

    expect(people.closeViewers).toHaveBeenCalledTimes(1);
    expect(people.closeViewers).toHaveBeenCalledWith('u2', ['u1', 'u3']);
    expect(people.closeAmong).not.toHaveBeenCalled();
  });
});
