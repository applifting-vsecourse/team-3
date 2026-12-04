import {
  exportFriendshipSelect,
  exportOrganizedEventSelect,
  exportParticipantRatingGivenSelect,
  exportPartnerSkipSelect,
  exportProfileSelect,
  exportRatingReceivedSelect,
  exportReportSelect,
  toAccountExport,
  type AccountExportRows,
} from './account-export';

const now = new Date('2026-11-23T12:00:00Z');
const at = new Date('2026-10-01T10:00:00Z');
const event = { id: 'e1', title: 'Deskovky v Karlíně', startsAt: at };

const rows = (): AccountExportRows => ({
  profile: {
    id: 'me',
    name: 'Jana Nová',
    email: 'jana@example.com',
    emailVerified: true,
    username: null,
    image: null,
    bio: 'Hraju deskovky.',
    photoImageKey: 'photo-1',
    role: 'user',
    createdAt: at,
    ageConfirmedAt: at,
    termsAcceptedAt: at,
    onboardingCompletedAt: null,
    photoVisibility: 'everyone',
    bioVisibility: 'everyone',
    pastEventsVisibility: 'nobody',
    partnerDiscoverable: true,
    emailReminders: false,
    emailEventUpdates: true,
    emailRequests: true,
    emailMessages: false,
    emailRecommendations: false,
    inviteCode: 'kod123',
    invitedAt: at,
    invitedBy: { name: 'Petr' },
    _count: { invitedUsers: 2 },
    homeLocality: { name: 'Praha 8' },
    interests: [{ activity: { name: 'Deskové hry' } }],
    accounts: [
      { providerId: 'credential', createdAt: at },
      { providerId: 'google', createdAt: at },
    ],
    subscription: null,
  },
  participations: [
    {
      status: 'approved',
      message: 'Beru Carcassonne.',
      approvedAt: at,
      createdAt: at,
      event,
      rating: { stars: 5, comment: 'Super parťák.', createdAt: at },
    },
  ],
  waitlist: [
    {
      createdAt: at,
      notifiedAt: null,
      event: { id: 'e7', title: 'Volejbal na Štvanici' },
    },
  ],
  organizedEvents: [],
  groupMemberships: [
    {
      role: 'admin',
      status: 'active',
      message: null,
      createdAt: at,
      group: { id: 'g1', name: 'Běžci' },
    },
  ],
  ratingsGiven: [
    {
      eventStars: 4,
      organizerStars: 5,
      comment: null,
      createdAt: at,
      deletedAt: at,
      event,
    },
  ],
  ratingsReceivedAsOrganizer: [
    {
      eventStars: 5,
      organizerStars: 5,
      comment: 'Díky!',
      createdAt: at,
      event,
      user: { name: 'Petr' },
    },
  ],
  participantRatingsGiven: [
    {
      stars: 4,
      comment: 'Spolehlivý spoluhráč.',
      createdAt: at,
      deletedAt: null,
      event,
      participation: { user: { name: 'Ondra' } },
    },
  ],
  friendships: [
    {
      status: 'accepted',
      createdAt: at,
      acceptedAt: at,
      requesterId: 'me',
      requester: { name: 'Jana Nová' },
      addressee: { name: 'Eva' },
    },
    {
      status: 'pending',
      createdAt: at,
      acceptedAt: null,
      requesterId: 'other',
      requester: { name: 'Karel' },
      addressee: { name: 'Jana Nová' },
    },
  ],
  notifications: [
    {
      type: 'friend_request',
      text: 'Karel ti poslal žádost.',
      createdAt: at,
      readAt: null,
    },
  ],
  partnerSkips: [{ createdAt: at, skipped: { name: 'Ondra' } }],
  friendRequestsLogged: [{ createdAt: at }],
  emailsSent: [
    {
      type: 'event-reminder',
      sentAt: at,
      event: { id: 'e1', title: 'Deskovky v Karlíně' },
    },
  ],
  eventMessages: [],
  groupAnnouncements: [],
  payments: [],
  reports: [
    {
      targetType: 'participant_rating',
      reason: 'inappropriate',
      comment: null,
      targetSnapshot: { stars: 1, organizerStars: null, comment: 'Lenoch.' },
      status: 'open',
      createdAt: at,
    },
    {
      targetType: 'event',
      reason: 'spam',
      comment: 'Prodává permanentky.',
      targetSnapshot: null,
      status: 'resolved',
      createdAt: at,
    },
  ],
  savedEvents: [
    { createdAt: at, event: { id: 'e9', title: 'Deskovky v klubovně' } },
  ],
  eventPromotions: [
    {
      source: 'plan',
      period: '2026-11',
      startsAt: at,
      endsAt: at,
      refundedAt: null,
      createdAt: at,
      event: { id: 'e5', title: 'Volejbal na Ladronce' },
    },
  ],
});

describe('account export (B-080, GDPR art. 20)', () => {
  it('has every part of the account, with a format and a date', () => {
    const data = toAccountExport('me', rows(), now);
    expect(Object.keys(data).sort()).toEqual([
      'emailsSent',
      'eventMessagesSent',
      'eventPromotions',
      'exportedAt',
      'format',
      'friendRequestsSentAt',
      'friendships',
      'groupAnnouncementsSent',
      'groupMemberships',
      'notifications',
      'organizedEvents',
      'participantRatingsGiven',
      'participations',
      'partnerSkips',
      'payments',
      'profile',
      'ratingsGiven',
      'ratingsReceivedAsOrganizer',
      'reportsFiled',
      'savedEvents',
      'version',
      'waitlist',
    ]);
    expect(data.exportedAt).toBe(now);
    expect(data.profile).toMatchObject({
      email: 'jana@example.com',
      homeLocality: 'Praha 8',
      interests: ['Deskové hry'],
      signInMethods: [
        { provider: 'password', since: at },
        { provider: 'google', since: at },
      ],
    });
    expect(data.profile).toMatchObject({
      partnerDiscoverable: true,
      invite: {
        code: 'kod123',
        invitedBy: 'Petr',
        invitedAt: at,
        invitedCount: 2,
      },
    });
    expect(data.partnerSkips).toEqual([{ person: 'Ondra', skippedAt: at }]);
    expect(data.friendRequestsSentAt).toEqual([at]);
    expect(data.emailsSent).toHaveLength(1);
    expect(data.participations[0].ratingReceived).toMatchObject({ stars: 5 });
    // čekací listina (#550, #547)
    expect(data.waitlist).toEqual([
      {
        eventId: 'e7',
        title: 'Volejbal na Štvanici',
        joinedAt: at,
        notifiedAt: null,
      },
    ]);
    expect(data.ratingsGiven[0]).toMatchObject({ removedByModeration: true });
    expect(data.ratingsReceivedAsOrganizer[0]).toMatchObject({
      author: 'Petr',
    });
    // Uložené (#546, review #549)
    expect(data.savedEvents).toEqual([
      { eventId: 'e9', title: 'Deskovky v klubovně', savedAt: at },
    ]);
  });

  // #64: what the profile shows and to whom — bio, photo and who sees them
  it('has the bio, the photo and who sees the photo, bio and visited events', () => {
    const data = toAccountExport('me', rows(), now);
    expect(data.profile).toMatchObject({
      bio: 'Hraju deskovky.',
      photo: '/api/images/photo-1',
      visibility: { photo: 'everyone', bio: 'everyone', pastEvents: 'nobody' },
    });
    expect(exportProfileSelect).toMatchObject({
      bio: true,
      photoImageKey: true,
      photoVisibility: true,
      bioVisibility: true,
      pastEventsVisibility: true,
    });
  });

  // #556, review #566: the people off the app next to the limits and the practical info (#543)
  it('has the organized events with the people off the app and the practical info', () => {
    expect(exportOrganizedEventSelect).toMatchObject({
      minParticipants: true,
      maxParticipants: true,
      offAppCount: true,
      priceCzk: true,
      level: true,
      whatToBring: true,
    });
    const organized = {
      id: 'e2',
      title: 'Volejbal na Ládví',
      description: null,
      startsAt: at,
      endsAt: null,
      address: 'Ládví 1, Praha 8',
      minParticipants: 4,
      maxParticipants: 12,
      offAppCount: 3,
      priceCzk: 80,
      level: 'beginner',
      whatToBring: 'Pití',
      approvalMode: 'open',
      visibility: 'public',
      status: 'published',
      cancelReason: null,
      createdAt: at,
      activity: { name: 'Volejbal' },
      locality: { name: 'Praha 8' },
      group: null,
    } satisfies AccountExportRows['organizedEvents'][number];
    const data = toAccountExport(
      'me',
      { ...rows(), organizedEvents: [organized] },
      now,
    );
    expect(data.organizedEvents).toEqual([
      expect.objectContaining({
        offAppCount: 3,
        maxParticipants: 12,
        priceCzk: 80,
        activity: 'Volejbal',
        group: null,
      }),
    ]);
  });

  it('says no photo when there is none', () => {
    const base = rows();
    const data = toAccountExport(
      'me',
      { ...base, profile: { ...base.profile, photoImageKey: null } },
      now,
    );
    expect(data.profile.photo).toBeNull();
  });

  // review #514: what the person wrote about the participants of their events
  it('has the ratings given to participants as organizer, the participant by name', () => {
    expect(toAccountExport('me', rows(), now).participantRatingsGiven).toEqual([
      {
        stars: 4,
        comment: 'Spolehlivý spoluhráč.',
        createdAt: at,
        event,
        participant: 'Ondra',
        removedByModeration: false,
      },
    ]);
  });

  // review #553: the e-mail settings are the person's own data too
  it('has the e-mail settings (PO-13)', () => {
    expect(toAccountExport('me', rows(), now).profile.emailPreferences).toEqual(
      {
        reminders: false,
        eventUpdates: true,
        requests: true,
        messages: false,
        recommendations: false,
      },
    );
    expect(exportProfileSelect).toMatchObject({
      emailReminders: true,
      emailEventUpdates: true,
      emailRequests: true,
      emailMessages: true,
      emailRecommendations: true,
    });
  });

  it('has the promotions of my events (#104)', () => {
    expect(toAccountExport('me', rows(), now).eventPromotions).toEqual([
      expect.objectContaining({
        source: 'plan',
        event: { id: 'e5', title: 'Volejbal na Ladronce' },
      }),
    ]);
  });

  it('names the other person of a friendship and which way it went', () => {
    expect(toAccountExport('me', rows(), now).friendships).toEqual([
      expect.objectContaining({ person: 'Eva', direction: 'sent' }),
      expect.objectContaining({ person: 'Karel', direction: 'received' }),
    ]);
  });

  it("doesn't tell the sender that the addressee quietly said no (#307)", () => {
    const data = rows();
    data.friendships[0].status = 'rejected';
    expect(toAccountExport('me', data, now).friendships[0].status).toBe(
      'pending',
    );
    data.friendships[1].status = 'rejected';
    expect(toAccountExport('me', data, now).friendships[1].status).toBe(
      'rejected',
    );
  });

  it('has what I reported, a rating as I saw it when reporting it (#67)', () => {
    expect(toAccountExport('me', rows(), now).reportsFiled).toEqual([
      {
        targetType: 'participant_rating',
        reason: 'inappropriate',
        comment: null,
        reportedRating: { stars: 1, organizerStars: null, comment: 'Lenoch.' },
        status: 'open',
        createdAt: at,
      },
      {
        targetType: 'event',
        reason: 'spam',
        comment: 'Prodává permanentky.',
        reportedRating: null,
        status: 'resolved',
        createdAt: at,
      },
    ]);
    // the reporter's export only: nobody else's report is read (reporterId, AccountRepository)
    expect(exportReportSelect).not.toHaveProperty('reporter');
    expect(exportReportSelect).not.toHaveProperty('targetId');
  });

  it("carries no other person's e-mail or id, and no sign-in secret", () => {
    const text = JSON.stringify(toAccountExport('me', rows(), now));
    expect(text).not.toContain('requesterId');
    expect(text).not.toContain('other');
    expect(text.match(/@/g)).toEqual(['@']); // only the person's own address
  });

  it('selects other people by name only and no secrets from the sign-in accounts', () => {
    expect(exportFriendshipSelect.requester).toEqual({
      select: { name: true },
    });
    expect(exportFriendshipSelect.addressee).toEqual({
      select: { name: true },
    });
    expect(exportRatingReceivedSelect.user).toEqual({ select: { name: true } });
    expect(exportParticipantRatingGivenSelect.participation).toEqual({
      select: { user: { select: { name: true } } },
    });
    expect(exportPartnerSkipSelect.skipped).toEqual({
      select: { name: true },
    });
    expect(exportProfileSelect.invitedBy).toEqual({ select: { name: true } });
    expect(exportProfileSelect.accounts).toEqual({
      select: { providerId: true, createdAt: true },
    });
  });
});
