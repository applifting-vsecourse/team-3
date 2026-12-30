import { Prisma } from '@/generated/prisma/client';
import { toRatingSnapshot } from '@/modules/report/domain/report';

/**
 * „Stáhnout moje data“ (B-080, #64; GDPR art. 20: structured, machine-readable).
 * Everything the app keeps about the person, and nothing about anyone else
 * beyond what the app shows them anyway: other people appear by name only,
 * never by e-mail or id. Explicit selects, never a spread: sign-in secrets
 * (password hashes, tokens) and moderation notes can't leak in.
 */

export const ACCOUNT_EXPORT_VERSION = 1;

/**
 * Another person, as the app shows them (#346): the full name when they are close to the person
 * exporting, else the nickname (`exportedName`).
 */
const person = { select: { id: true, name: true, nickname: true } } as const;

type ExportedPerson = { id: string; name: string; nickname: string };

/** #346: how the export names another person: as the app names them to the one exporting. */
const exportedName = (
  other: ExportedPerson,
  close: ReadonlySet<string>,
): string => (close.has(other.id) ? other.name : other.nickname);

/** #346: everyone the export names, for one PersonNameService.closeTo over all of them. */
export function exportPeopleIds(rows: AccountExportRows): string[] {
  return [
    ...(rows.profile.invitedBy ? [rows.profile.invitedBy.id] : []),
    ...rows.ratingsReceivedAsOrganizer.map(({ user }) => user.id),
    ...rows.participantRatingsGiven.map(
      ({ participation }) => participation.user.id,
    ),
    ...rows.friendships.flatMap(({ requester, addressee }) => [
      requester.id,
      addressee.id,
    ]),
    ...rows.partnerSkips.map(({ skipped }) => skipped.id),
  ];
}
const eventRef = {
  select: { id: true, title: true, startsAt: true },
} as const;

export const exportProfileSelect = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  nickname: true,
  email: true,
  emailVerified: true,
  username: true,
  image: true,
  bio: true,
  photoImageKey: true,
  role: true,
  createdAt: true,
  ageConfirmedAt: true,
  termsAcceptedAt: true,
  onboardingCompletedAt: true,
  photoVisibility: true,
  bioVisibility: true,
  pastEventsVisibility: true,
  partnerDiscoverable: true,
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
  emailRecommendations: true,
  inviteCode: true,
  invitedAt: true,
  invitedBy: person,
  _count: { select: { invitedUsers: true } },
  homeLocality: { select: { name: true } },
  interests: {
    select: { activity: { select: { name: true } } },
    orderBy: { activity: { name: 'asc' } },
  },
  accounts: { select: { providerId: true, createdAt: true } },
  subscription: { select: { validUntil: true, createdAt: true } },
  starterMembersOnlyUsed: true,
} satisfies Prisma.UserSelect;

export const exportParticipationSelect = {
  status: true,
  message: true,
  approvedAt: true,
  createdAt: true,
  event: eventRef,
  rating: { select: { stars: true, comment: true, createdAt: true } },
} satisfies Prisma.ParticipationSelect;

/** Čekací listina (#550): where I wait for a place, since when, and whether I was told one freed up. */
export const exportWaitlistSelect = {
  createdAt: true,
  notifiedAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.EventWaitlistSelect;

export const exportOrganizedEventSelect = {
  id: true,
  title: true,
  description: true,
  startsAt: true,
  endsAt: true,
  address: true,
  minParticipants: true,
  maxParticipants: true,
  // people going outside the app (#556), entered by the organizer
  offAppCount: true,
  priceCzk: true,
  level: true,
  whatToBring: true,
  approvalMode: true,
  visibility: true,
  status: true,
  cancelReason: true,
  createdAt: true,
  activity: { select: { name: true } },
  locality: { select: { name: true } },
  group: { select: { name: true } },
} satisfies Prisma.EventSelect;

export const exportMembershipSelect = {
  role: true,
  status: true,
  message: true,
  createdAt: true,
  group: { select: { id: true, name: true } },
} satisfies Prisma.GroupMemberSelect;

export const exportRatingGivenSelect = {
  eventStars: true,
  organizerStars: true,
  comment: true,
  createdAt: true,
  deletedAt: true,
  event: eventRef,
} satisfies Prisma.RatingSelect;

/** Ratings of the person's events: who gave them is shown in the app, so the name. */
export const exportRatingReceivedSelect = {
  eventStars: true,
  organizerStars: true,
  comment: true,
  createdAt: true,
  event: eventRef,
  user: person,
} satisfies Prisma.RatingSelect;

/**
 * Stars and comments the person gave the participants of their events as
 * organizer (#180, review #514). ParticipantRating has no author column: the
 * author is the event's organizer. The participant by name only.
 */
export const exportParticipantRatingGivenSelect = {
  stars: true,
  comment: true,
  createdAt: true,
  deletedAt: true,
  event: eventRef,
  participation: { select: { user: person } },
} satisfies Prisma.ParticipantRatingSelect;

export const exportFriendshipSelect = {
  status: true,
  createdAt: true,
  acceptedAt: true,
  requesterId: true,
  requester: person,
  addressee: person,
} satisfies Prisma.FriendshipSelect;

export const exportNotificationSelect = {
  type: true,
  text: true,
  createdAt: true,
  readAt: true,
} satisfies Prisma.NotificationSelect;

/** „Teď ne“ in Najdi parťáka (#84): whom I skipped. Who skipped me is theirs, never told. */
export const exportPartnerSkipSelect = {
  createdAt: true,
  skipped: person,
} satisfies Prisma.PartnerSkipSelect;

/** When I sent friend requests (the daily limit, #84); the log keeps no names. */
export const exportFriendRequestLogSelect = {
  createdAt: true,
} satisfies Prisma.FriendRequestLogSelect;

/** The e-mails the app sent me on its own: reminders, rating invitations (B-043, #405). */
export const exportEmailLogSelect = {
  type: true,
  sentAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.NotificationLogSelect;

export const exportMessageSelect = {
  subject: true,
  body: true,
  createdAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.EventMessageSelect;

export const exportAnnouncementSelect = {
  subject: true,
  body: true,
  createdAt: true,
  group: { select: { id: true, name: true } },
} satisfies Prisma.GroupAnnouncementSelect;

export const exportPaymentSelect = {
  type: true,
  amount: true,
  status: true,
  createdAt: true,
  confirmedAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.PaymentSelect;

/**
 * Promoting my events (#104): which, when, from the plan or bought, whether it was given back.
 * Who was told is theirs: their upozornění and e-mails are in their own exports.
 */
export const exportPromotionSelect = {
  source: true,
  period: true,
  startsAt: true,
  endsAt: true,
  refundedAt: true,
  createdAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.EventPromotionSelect;

/** Topping my events (#69): which, when, from the plan or bought, whether it was given back. */
export const exportToppingSelect = {
  source: true,
  period: true,
  startsAt: true,
  endsAt: true,
  refundedAt: true,
  createdAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.ToppingSelect;

/** Uložené (#546): what I saved for later, and when; the organizer never sees it. */
export const exportSavedEventSelect = {
  createdAt: true,
  event: { select: { id: true, title: true } },
} satisfies Prisma.SavedEventSelect;

/**
 * What I reported (#542, #67). A reported rating with its stars and comment as I saw them when
 * reporting it (`targetSnapshot`): the app showed me them, quoted in the dialog. Its author is not
 * named, and their own export doesn't say it was reported (#67: the reported never learns of the
 * reporter). Once the author deletes their account the snapshot is gone from here too.
 */
export const exportReportSelect = {
  targetType: true,
  reason: true,
  comment: true,
  targetSnapshot: true,
  status: true,
  createdAt: true,
} satisfies Prisma.ReportSelect;

export type AccountExportRows = {
  profile: Prisma.UserGetPayload<{ select: typeof exportProfileSelect }>;
  participations: Prisma.ParticipationGetPayload<{
    select: typeof exportParticipationSelect;
  }>[];
  waitlist: Prisma.EventWaitlistGetPayload<{
    select: typeof exportWaitlistSelect;
  }>[];
  organizedEvents: Prisma.EventGetPayload<{
    select: typeof exportOrganizedEventSelect;
  }>[];
  groupMemberships: Prisma.GroupMemberGetPayload<{
    select: typeof exportMembershipSelect;
  }>[];
  ratingsGiven: Prisma.RatingGetPayload<{
    select: typeof exportRatingGivenSelect;
  }>[];
  ratingsReceivedAsOrganizer: Prisma.RatingGetPayload<{
    select: typeof exportRatingReceivedSelect;
  }>[];
  participantRatingsGiven: Prisma.ParticipantRatingGetPayload<{
    select: typeof exportParticipantRatingGivenSelect;
  }>[];
  friendships: Prisma.FriendshipGetPayload<{
    select: typeof exportFriendshipSelect;
  }>[];
  notifications: Prisma.NotificationGetPayload<{
    select: typeof exportNotificationSelect;
  }>[];
  partnerSkips: Prisma.PartnerSkipGetPayload<{
    select: typeof exportPartnerSkipSelect;
  }>[];
  friendRequestsLogged: Prisma.FriendRequestLogGetPayload<{
    select: typeof exportFriendRequestLogSelect;
  }>[];
  emailsSent: Prisma.NotificationLogGetPayload<{
    select: typeof exportEmailLogSelect;
  }>[];
  eventMessages: Prisma.EventMessageGetPayload<{
    select: typeof exportMessageSelect;
  }>[];
  groupAnnouncements: Prisma.GroupAnnouncementGetPayload<{
    select: typeof exportAnnouncementSelect;
  }>[];
  payments: Prisma.PaymentGetPayload<{ select: typeof exportPaymentSelect }>[];
  reports: Prisma.ReportGetPayload<{ select: typeof exportReportSelect }>[];
  savedEvents: Prisma.SavedEventGetPayload<{
    select: typeof exportSavedEventSelect;
  }>[];
  eventPromotions: Prisma.EventPromotionGetPayload<{
    select: typeof exportPromotionSelect;
  }>[];
  toppings: Prisma.ToppingGetPayload<{
    select: typeof exportToppingSelect;
  }>[];
};

/** The file's content, as `GET /api/me/export` sends it. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- the shape is the projection below
export function toAccountExport(
  userId: string,
  rows: AccountExportRows,
  now: Date,
  /** #346: whose full name the one exporting sees */
  close: ReadonlySet<string>,
) {
  const { profile } = rows;
  return {
    format: 'hobbyhub-account-export',
    version: ACCOUNT_EXPORT_VERSION,
    exportedAt: now,
    profile: {
      id: profile.id,
      name: profile.name,
      firstName: profile.firstName,
      lastName: profile.lastName,
      nickname: profile.nickname,
      email: profile.email,
      emailVerified: profile.emailVerified,
      username: profile.username,
      image: profile.image,
      bio: profile.bio,
      // the uploaded profile photo (#64): where to download it while the account exists
      photo: profile.photoImageKey
        ? `/api/images/${profile.photoImageKey}`
        : null,
      role: profile.role,
      createdAt: profile.createdAt,
      ageConfirmedAt: profile.ageConfirmedAt,
      termsAcceptedAt: profile.termsAcceptedAt,
      onboardingCompletedAt: profile.onboardingCompletedAt,
      homeLocality: profile.homeLocality?.name ?? null,
      interests: profile.interests.map(({ activity }) => activity.name),
      visibility: {
        photo: profile.photoVisibility,
        bio: profile.bioVisibility,
        pastEvents: profile.pastEventsVisibility,
      },
      // „Ukazovat mě v Najdi parťáka“ (#84)
      partnerDiscoverable: profile.partnerDiscoverable,
      // Nastavení e-mailů (PO-13, #552): which groups of e-mails I get
      emailPreferences: {
        reminders: profile.emailReminders,
        eventUpdates: profile.emailEventUpdates,
        requests: profile.emailRequests,
        messages: profile.emailMessages,
        recommendations: profile.emailRecommendations,
      },
      // Pozvánka od kamaráda (#406): my link's code, who invited me, how many I invited
      invite: {
        code: profile.inviteCode,
        invitedBy: profile.invitedBy
          ? exportedName(profile.invitedBy, close)
          : null,
        invitedAt: profile.invitedAt,
        invitedCount: profile._count.invitedUsers,
      },
      // how one signs in, never the secrets of it
      signInMethods: profile.accounts.map((account) => ({
        provider:
          account.providerId === 'credential' ? 'password' : account.providerId,
        since: account.createdAt,
      })),
      subscription: profile.subscription,
      // members-only events founded without Plus: what the limit on the account counts
      starterMembersOnlyUsed: profile.starterMembersOnlyUsed,
    },
    participations: rows.participations.map((row) => ({
      event: row.event,
      status: row.status,
      message: row.message,
      createdAt: row.createdAt,
      approvedAt: row.approvedAt,
      // how the organizer rated one as a participant (#180)
      ratingReceived: row.rating,
    })),
    waitlist: rows.waitlist.map(({ event, createdAt, notifiedAt }) => ({
      eventId: event.id,
      title: event.title,
      joinedAt: createdAt,
      notifiedAt,
    })),
    organizedEvents: rows.organizedEvents.map((event) => ({
      ...event,
      activity: event.activity.name,
      locality: event.locality.name,
      group: event.group?.name ?? null,
    })),
    groupMemberships: rows.groupMemberships,
    ratingsGiven: rows.ratingsGiven.map(({ deletedAt, ...rating }) => ({
      ...rating,
      removedByModeration: deletedAt !== null,
    })),
    ratingsReceivedAsOrganizer: rows.ratingsReceivedAsOrganizer.map(
      ({ user, ...rating }) => ({
        ...rating,
        author: exportedName(user, close),
      }),
    ),
    participantRatingsGiven: rows.participantRatingsGiven.map(
      ({ deletedAt, participation, ...rating }) => ({
        ...rating,
        participant: exportedName(participation.user, close),
        removedByModeration: deletedAt !== null,
      }),
    ),
    friendships: rows.friendships.map((row) => {
      const sent = row.requesterId === userId;
      return {
        person: exportedName(sent ? row.addressee : row.requester, close),
        direction: sent ? 'sent' : 'received',
        // a quiet „no“ is the addressee's: the sender keeps seeing „Žádost odeslána“ (#307)
        status: sent && row.status === 'rejected' ? 'pending' : row.status,
        createdAt: row.createdAt,
        acceptedAt: row.acceptedAt,
      };
    }),
    notifications: rows.notifications,
    partnerSkips: rows.partnerSkips.map(({ skipped, createdAt }) => ({
      person: exportedName(skipped, close),
      skippedAt: createdAt,
    })),
    friendRequestsSentAt: rows.friendRequestsLogged.map(
      ({ createdAt }) => createdAt,
    ),
    // the e-mails about a promoted event (#104, type `event-promoted`) are here too: the weekly
    // limit's log
    emailsSent: rows.emailsSent,
    eventMessagesSent: rows.eventMessages,
    groupAnnouncementsSent: rows.groupAnnouncements,
    payments: rows.payments,
    eventPromotions: rows.eventPromotions,
    toppings: rows.toppings,
    reportsFiled: rows.reports.map(({ targetSnapshot, ...report }) => ({
      ...report,
      reportedRating: toRatingSnapshot(targetSnapshot),
    })),
    savedEvents: rows.savedEvents.map(({ event, createdAt }) => ({
      eventId: event.id,
      title: event.title,
      savedAt: createdAt,
    })),
  };
}

export type AccountExport = ReturnType<typeof toAccountExport>;
