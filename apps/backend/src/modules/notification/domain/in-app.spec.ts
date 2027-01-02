import {
  composeAnnouncementInApp,
  composeEventInApp,
  composeEventMessageInApp,
  composeFriendInApp,
  composeGroupDeactivatedInApp,
  composeGroupInviteJoinedInApp,
  composeGroupMemberRemovedInApp,
  composeGroupRequestInApp,
  composePromotionInApp,
  composeRatingInApp,
  InAppType,
  notificationPath,
} from './in-app';
import {
  composeFriendMessage,
  composeGroupDeactivatedMessage,
  composeGroupRequestMessage,
  composeMessage,
} from './messages';
import {
  EventNotification,
  GroupRequestNotification,
  NotifiedEvent,
} from './notification';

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
const jana = { name: 'Jana Nováková' };
const when = {
  from: { startsAt: event.startsAt, endsAt: null },
  to: { startsAt: new Date('2026-11-12T17:00:00.000Z'), endsAt: null },
};

describe('composeEventInApp', () => {
  it.each<[EventNotification, string, string]>([
    [
      {
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: null,
      },
      'request_received',
      'Jana Nováková se chce zúčastnit akce „Deskovky ve středu“.',
    ],
    [
      { type: 'participant-joined', eventId: 'e1', participantId: 'u2' },
      'participant_joined',
      'Jana Nováková jde na akci „Deskovky ve středu“.',
    ],
    [
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      'participant_left',
      'Jana Nováková už na akci „Deskovky ve středu“ nejde.',
    ],
    // QA-A077: the group's admins took the place, they didn't leave
    [
      {
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u2',
        reason: 'removed',
      },
      'participant_left',
      'Jana Nováková: přihlášku na akci „Deskovky ve středu“ odebrala správa skupiny.',
    ],
    [
      { type: 'participant-removed', eventId: 'e1', participantId: 'u2' },
      'participant_removed',
      'Tvoje přihláška na akci „Deskovky ve středu“ byla odebrána.',
    ],
    [
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'approved',
      },
      'request_approved',
      'Tvoje žádost o účast na akci „Deskovky ve středu“ byla schválena.',
    ],
    [
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'rejected',
      },
      'request_rejected',
      'Tvoje žádost o účast na akci „Deskovky ve středu“ nebyla přijata.',
    ],
    [
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'expired',
      },
      'request_expired',
      'Akce „Deskovky ve středu“ začala dřív, než byla tvoje žádost vyřízená.',
    ],
    [
      { type: 'event-hidden', eventId: 'e1', reason: 'Podvodná akce' },
      'event_hidden_organizer',
      'Akce „Deskovky ve středu“ je skrytá správou HobbyHubu. Důvod: Podvodná akce',
    ],
    [
      { type: 'event-hidden-participants', eventId: 'e1' },
      'event_hidden',
      'Akce „Deskovky ve středu“ už není dostupná.',
    ],
    [
      { type: 'place-freed', eventId: 'e1' },
      'place_freed',
      'Na akci „Deskovky ve středu“ se uvolnilo místo.',
    ],
    [
      { type: 'place-assigned', eventId: 'e1', participantId: 'u2' },
      'place_assigned',
      'Máš místo na akci „Deskovky ve středu“, uvolnilo se pro tebe.',
    ],
    [
      {
        type: 'event-changed',
        eventId: 'e1',
        change: { when, place: null, price: null },
      },
      'event_changed',
      'U akce „Deskovky ve středu“ se změnil termín.',
    ],
    [
      { type: 'event-cancelled', eventId: 'e1' },
      'event_cancelled',
      'Akce „Deskovky ve středu“ byla zrušena.',
    ],
  ])('%j says one short line about the event', (notification, type, text) => {
    // B-080: the rows that name somebody carry their id, for deleting their account
    const named = [
      'request_received',
      'participant_joined',
      'participant_left',
    ].includes(type);
    expect(composeEventInApp(notification, event, jana)).toEqual({
      type,
      targetType: 'event',
      targetId: 'e1',
      text,
      ...(named ? { actorId: 'u2' } : {}),
    });
  });

  it('the next event to who went last time names who organizes it (QA-A062)', () => {
    const message = composeEventInApp(
      { type: 'event-repeated', eventId: 'e1', fromEventId: 'e0' },
      event,
      jana,
    );

    expect(message).toMatchObject({
      type: 'event_repeated',
      targetType: 'event',
      targetId: 'e1',
      // the picture, and deleting their account deletes the name with it
      actorId: event.organizerId,
    });
    expect(message.text).toMatch(
      /^Jana .* pořádá další termín akce „Deskovky ve středu“, .+\. Minule to bylo i s tebou\.$/,
    );
    expect(notificationPath('event_repeated', 'e1')).toBe('/akce/e1');
  });

  it('is the first line of the matching e-mail, so the two read as one', () => {
    const kinds: EventNotification[] = [
      {
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: 'Ahoj',
      },
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      { type: 'participant-joined', eventId: 'e1', participantId: 'u2' },
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'approved',
      },
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'rejected',
      },
      {
        type: 'event-changed',
        eventId: 'e1',
        change: { when, place: { from: 'A', to: 'B' }, price: null },
      },
      { type: 'event-cancelled', eventId: 'e1' },
    ];
    for (const notification of kinds) {
      const email = composeMessage(notification, {
        event,
        person: jana,
        frontendUrl: 'https://hobbyhub.example/',
      });
      expect(composeEventInApp(notification, event, jana).text).toBe(
        email.email.preview,
      );
    }
  });

  it('names „Někdo“ when the person is gone', () => {
    const { text } = composeEventInApp(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      event,
      null,
    );
    expect(text).toBe('Někdo už na akci „Deskovky ve středu“ nejde.');
  });
});

describe('composeEventMessageInApp and composeAnnouncementInApp', () => {
  it('the organizer’s message names its event and subject and leads to the event', () => {
    expect(
      composeEventMessageInApp({
        id: 'm1',
        subject: 'Změna haly',
        body: 'Hrajeme ve vedlejší hale.',
        senderId: 'u1',
        event: { id: 'e1', title: 'Deskovky ve středu' },
      }),
    ).toEqual({
      type: 'event_message',
      targetType: 'event',
      targetId: 'e1',
      text: 'Nová zpráva k akci „Deskovky ve středu“: Změna haly',
    });
  });

  it('a group announcement names its group and subject and leads to the group', () => {
    expect(
      composeAnnouncementInApp({
        id: 'a1',
        subject: 'Turnaj v sobotu',
        body: 'Přijďte všichni.',
        senderId: 'u1',
        group: { id: 'g1', name: 'Volejbal Pankrác' },
      }),
    ).toEqual({
      type: 'group_announcement',
      targetType: 'group',
      targetId: 'g1',
      text: 'Nové oznámení ve skupině „Volejbal Pankrác“: Turnaj v sobotu',
    });
  });
});

describe('composeGroupRequestInApp (#86)', () => {
  const group = { id: 'g1', name: 'Volejbal Pankrác' };

  it.each<[GroupRequestNotification, string, string]>([
    [
      {
        type: 'group-join-request',
        groupId: 'g1',
        applicantId: 'u2',
        message: null,
      },
      'group_join_request',
      'Jana Nováková chce do skupiny „Volejbal Pankrác“.',
    ],
    [
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'approved',
      },
      'group_request_approved',
      'Tvoje žádost o vstup do skupiny „Volejbal Pankrác“ byla schválena.',
    ],
    [
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'rejected',
      },
      'group_request_rejected',
      'Tvoje žádost o vstup do skupiny „Volejbal Pankrác“ nebyla přijata.',
    ],
    // #466, review #509: the member the group was handed over to
    [
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'admin',
      },
      'group_admin_granted',
      'Jsi teď správce skupiny „Volejbal Pankrác“.',
    ],
    // QA-A097: the group was deactivated with the request waiting, nobody decided it
    [
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'ended',
      },
      'group_request_rejected',
      'Skupina „Volejbal Pankrác“ skončila, tvoje žádost o vstup se zrušila.',
    ],
  ])(
    '%j says one line about the group, the e-mail’s first',
    (notification, type, text) => {
      expect(composeGroupRequestInApp(notification, group, jana)).toEqual({
        type,
        targetType: 'group',
        targetId: 'g1',
        text,
        // B-080: a request names the applicant, deleting their account deletes it
        ...(type === 'group_join_request' ? { actorId: 'u2' } : {}),
      });
      expect(
        composeGroupRequestMessage(
          notification,
          group,
          jana,
          'https://hobbyhub.example/',
        ).email.preview,
      ).toBe(text);
    },
  );
});

describe('composeGroupInviteJoinedInApp (#352)', () => {
  it('tells the admins who joined through the invite link, leading to the management', () => {
    expect(
      composeGroupInviteJoinedInApp(
        { type: 'group-invite-joined', groupId: 'g1', userId: 'u1' },
        { id: 'g1', name: 'Volejbal Pankrác' },
        { name: 'Jana Nováková' },
      ),
    ).toEqual({
      type: 'group_invite_joined',
      targetType: 'group',
      targetId: 'g1',
      text: 'Jana Nováková je nově ve skupině „Volejbal Pankrác“ přes pozvánku.',
      actorId: 'u1',
    });
  });
});

describe('composeGroupMemberRemovedInApp (#63)', () => {
  const group = { id: 'g1', name: 'Volejbal Pankrác' };

  it.each([
    [
      'removed' as const,
      'group_member_removed',
      'Správa skupiny tě odebrala ze skupiny „Volejbal Pankrác“.',
    ],
    [
      'blocked' as const,
      'group_member_blocked',
      'Správa skupiny „Volejbal Pankrác“ tě zablokovala. Akce skupiny už neuvidíš.',
    ],
  ])('%s: leads to the group, which says the rest', (outcome, type, text) => {
    expect(
      composeGroupMemberRemovedInApp(
        { type: 'group-member-removed', groupId: 'g1', userId: 'u1', outcome },
        group,
      ),
    ).toEqual({ type, targetType: 'group', targetId: 'g1', text });
  });
});

describe('composeGroupDeactivatedInApp (#463)', () => {
  it('says the group is no longer active, the e-mail’s first line, at the group', () => {
    const group = { id: 'g1', name: 'Volejbal Pankrác' };
    const text = 'Skupina „Volejbal Pankrác“ už není aktivní.';
    expect(composeGroupDeactivatedInApp(group)).toEqual({
      type: 'group_deactivated',
      targetType: 'group',
      targetId: 'g1',
      text,
    });
    expect(
      composeGroupDeactivatedMessage(group, 'https://hobbyhub.example/').email
        .preview,
    ).toBe(text);
  });
});

describe('composeFriendInApp (#307)', () => {
  const petr = { id: 'u7', name: 'Petr Malý' };

  it('a request names who asks and is the e-mail’s first line', () => {
    const notification = {
      type: 'friend-request',
      fromId: 'u7',
      toId: 'u1',
    } as const;
    const inApp = composeFriendInApp(notification, petr);
    expect(inApp).toEqual({
      type: 'friend_request',
      targetType: 'user',
      targetId: 'u7',
      text: 'Petr Malý ti posílá žádost o přátelství.',
    });
    expect(
      composeFriendMessage(notification, petr, 'https://hobbyhub.example/')
        .email.preview,
    ).toBe(inApp.text);
  });

  it('an acceptance names who accepted and is the e-mail’s first line', () => {
    const notification = {
      type: 'friend-accepted',
      fromId: 'u7',
      toId: 'u1',
    } as const;
    const inApp = composeFriendInApp(notification, petr);
    expect(inApp).toEqual({
      type: 'friend_accepted',
      targetType: 'user',
      targetId: 'u7',
      text: 'Petr Malý a ty jste teď přátelé.',
    });
    expect(
      composeFriendMessage(notification, petr, 'https://hobbyhub.example/')
        .email.preview,
    ).toBe(inApp.text);
  });

  it.each([
    [
      'requested',
      'Petr Malý je nově na HobbyHubu díky tvé pozvánce a posílá ti žádost o přátelství.',
    ],
    [
      'friends',
      'Petr Malý je nově na HobbyHubu díky tvé pozvánce. Jste přátelé.',
    ],
    [null, 'Petr Malý je nově na HobbyHubu díky tvé pozvánce.'],
  ] as const)(
    'joining through the invite (friendship: %p) names who joined in one notice (#406, #554)',
    (friendship, text) => {
      const notification = {
        type: 'friend-invite-joined',
        fromId: 'u7',
        toId: 'u1',
        friendship,
      } as const;
      const inApp = composeFriendInApp(notification, petr);
      expect(inApp).toEqual({
        // with the request its own type, so deciding it deletes the notice (review #564)
        type:
          friendship === 'requested'
            ? 'friend_invite_joined_request'
            : 'friend_invite_joined',
        targetType: 'user',
        targetId: 'u7',
        text,
      });
      expect(
        composeFriendMessage(notification, petr, 'https://hobbyhub.example/')
          .email.preview,
      ).toBe(text);
    },
  );
});

// PO 26. 11.: „Když mě někdo ohodnotil, nepřišla mi k tomu notifikace.“
describe('composeRatingInApp', () => {
  const rated = { id: 'e1', title: 'Florbal' };

  it('the organizer hears the event got a rating, without who gave it', () => {
    expect(
      composeRatingInApp({ type: 'event-rated', eventId: 'e1' }, rated),
    ).toEqual({
      type: 'event_rated',
      targetType: 'event',
      targetId: 'e1',
      text: 'Tvoje akce „Florbal“ má nové hodnocení.',
    });
  });

  it('a participant hears the organizer rated them', () => {
    expect(
      composeRatingInApp(
        { type: 'participant-rated', eventId: 'e1', participantIds: ['u1'] },
        rated,
      ),
    ).toEqual({
      type: 'participant_rated',
      targetType: 'event',
      targetId: 'e1',
      text: 'Máš nové hodnocení od organizátora akce „Florbal“.',
    });
  });
});

describe('composePromotionInApp (#104)', () => {
  it('says why it came — the interest, near — when, and names nobody', () => {
    expect(
      composePromotionInApp({
        id: 'e1',
        title: 'Volejbal na Ladronce',
        // Saturday 5. 12. 17:00 in Prague
        startsAt: new Date('2026-12-05T16:00:00.000Z'),
      }),
    ).toEqual({
      type: 'event_promoted',
      targetType: 'event',
      targetId: 'e1',
      text: 'Promovaná akce podle tvých zájmů kousek od tebe: „Volejbal na Ladronce“, so 5. 12. v 17:00',
    });
  });
});

describe('notificationPath', () => {
  it.each<[InAppType, string | null]>([
    // the event is the superadmin's only now: nothing to open
    ['event_hidden', null],
    ['event_hidden_organizer', null],
    // the detail's „Správa akce“, at the right list (#557)
    ['request_received', '/akce/e1#zadosti'],
    ['participant_joined', '/akce/e1#ucastnici'],
    ['participant_left', '/akce/e1#ucastnici'],
    ['participant_removed', '/akce/e1'],
    ['request_approved', '/akce/e1'],
    ['request_rejected', '/akce/e1'],
    ['event_changed', '/akce/e1'],
    ['event_cancelled', '/akce/e1'],
    ['event_message', '/akce/e1'],
    ['participant_reminder', '/akce/e1'],
    ['organizer_reminder', '/akce/e1'],
    ['place_freed', '/akce/e1'],
    ['place_assigned', '/akce/e1'],
    ['event_promoted', '/akce/e1'],
    ['group_join_request', '/skupiny/e1/sprava'],
    ['group_admin_granted', '/skupiny/e1/sprava'],
    ['group_request_approved', '/skupiny/e1'],
    ['group_request_rejected', '/skupiny/e1'],
    ['group_announcement', '/skupiny/e1'],
    // its page says „Skupina už není aktivní“ (#463)
    ['group_deactivated', '/skupiny/e1'],
    // its page offers „Přidat se“ again, or says they can't (#63)
    ['group_invite_joined', '/skupiny/e1/sprava'],
    ['group_member_removed', '/skupiny/e1'],
    ['group_member_blocked', '/skupiny/e1'],
    // who asks is seen, and decided, on their profile
    ['friend_request', '/uzivatele/e1'],
    ['friend_accepted', '/uzivatele/e1'],
    ['event_rated', '/akce/e1#hodnoceni'],
    ['participant_rated', '/profil'],
    ['friend_invite_joined', '/uzivatele/e1'],
    ['friend_invite_joined_request', '/uzivatele/e1'],
  ])('%s leads to %s', (type, path) => {
    expect(notificationPath(type, 'e1')).toBe(path);
  });

  it('an id can never leave its path segment', () => {
    expect(notificationPath('event_changed', '../admin')).toBe(
      '/akce/..%2Fadmin',
    );
  });
});
