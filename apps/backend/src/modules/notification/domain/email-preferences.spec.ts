import {
  DEFAULT_EMAIL_PREFERENCES,
  emailAllowed,
  emailGroupOf,
  emailSettingsUrl,
} from './email-preferences';

// The kinds NotificationService e-mailed when the switches came (PO-13); a
// kind added later is sent until somebody puts it in a group.
const KNOWN_TYPES = [
  'request-decided',
  'event-changed',
  'event-cancelled',
  'event-hidden',
  'event-hidden-participants',
  'request-received',
  'participant-joined',
  'participant-left',
  'group-announcement',
  'event-message',
  'group-join-request',
  'group-request-decided',
  'friend-request',
  'friend-accepted',
  'friend-invite-joined',
  'event-repeated',
];

describe('which switch decides an e-mail (PO-13)', () => {
  it.each([
    ['event-reminder-participant', 'emailReminders'],
    ['event-reminder-organizer', 'emailReminders'],
    ['event-reminder-organizer-48h', 'emailReminders'],
    ['event-reminder-organizer-24h', 'emailReminders'],
    ['rating-invitation', 'emailReminders'],
    ['event-changed', 'emailEventUpdates'],
    ['event-cancelled', 'emailEventUpdates'],
    ['participant-removed', 'emailEventUpdates'],
    ['event-hidden-participants', 'emailEventUpdates'],
    ['request-received', 'emailRequests'],
    ['request-decided', 'emailRequests'],
    ['participant-joined', 'emailRequests'],
    ['participant-left', 'emailRequests'],
    ['group-join-request', 'emailRequests'],
    ['group-request-decided', 'emailRequests'],
    ['friend-request', 'emailRequests'],
    ['friend-accepted', 'emailRequests'],
    ['friend-invite-joined', 'emailRequests'],
    ['event-message', 'emailMessages'],
    ['group-announcement', 'emailMessages'],
    // QA-A062: the organizer's word about the next event
    ['event-repeated', 'emailMessages'],
    // #104: its own switch, „Promované akce v okolí“ isn't news of an event I go to
    ['event-promoted', 'emailRecommendations'],
    ['month-recap', 'emailRecap'],
  ])('%s → %s', (type, group) => {
    expect(emailGroupOf(type)).toBe(group);
  });

  it('places every kind NotificationService sends except the superadmin’s word to the organizer', () => {
    const ungrouped = KNOWN_TYPES.filter((type) => emailGroupOf(type) === null);
    expect(ungrouped).toEqual(['event-hidden']);
  });

  it.each(['place-freed', 'rating-received', 'something-new', '', 'toString'])(
    'an unknown or new type „%s“ has no switch and is sent',
    (type) => {
      expect(emailGroupOf(type)).toBeNull();
      expect(
        emailAllowed(type, {
          emailReminders: false,
          emailEventUpdates: false,
          emailRequests: false,
          emailMessages: false,
        }),
      ).toBe(true);
    },
  );

  it('an in-app type is not an e-mail type: the centre is never switched off', () => {
    for (const type of [
      'participant_reminder',
      'organizer_reminder',
      'event_cancelled',
      'request_approved',
      'friend_request',
    ]) {
      expect(emailGroupOf(type)).toBeNull();
    }
  });
});

describe('whether an e-mail may go', () => {
  it('everything goes by default and when a value is missing', () => {
    expect(emailAllowed('event-message', DEFAULT_EMAIL_PREFERENCES)).toBe(true);
    expect(emailAllowed('event-message', {})).toBe(true);
  });

  it('a switch off stops only its own group', () => {
    const prefs = { ...DEFAULT_EMAIL_PREFERENCES, emailMessages: false };
    expect(emailAllowed('event-message', prefs)).toBe(false);
    expect(emailAllowed('group-announcement', prefs)).toBe(false);
    expect(emailAllowed('event-cancelled', prefs)).toBe(true);
    expect(emailAllowed('friend-request', prefs)).toBe(true);
    expect(emailAllowed('event-reminder-participant', prefs)).toBe(true);
  });

  it('the moderation notice to the organizer is never switched off', () => {
    expect(
      emailAllowed('event-hidden', {
        emailReminders: false,
        emailEventUpdates: false,
        emailRequests: false,
        emailMessages: false,
      }),
    ).toBe(true);
  });
});

// #654: the switches moved from Upravit profil to Nastavení; the footer goes where they are
describe('emailSettingsUrl', () => {
  it('leads to Nastavení', () => {
    expect(emailSettingsUrl('https://hobbyhub.test')).toBe(
      'https://hobbyhub.test/profil/nastaveni',
    );
  });
});
