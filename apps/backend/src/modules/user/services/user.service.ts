import type { PublicEvent } from '@/modules/event/domain/event';
import type { FriendshipState } from '@/modules/friendship/domain/friendship';
import { FriendshipService } from '@/modules/friendship/services/friendship.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import {
  canSee,
  needsOrganizerCheck,
  type ProfileViewer,
} from '@/modules/user/domain/profile-visibility';
import {
  publicProfile,
  visibleDetails,
  type PublicUserProfile,
  type PublicUserRecord,
  type VisibleDetails,
} from '@/modules/user/domain/public-profile';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { Injectable, NotFoundException } from '@nestjs/common';

/** The public profile as its viewer sees it (#179, #307). */
export type PublicUserView = PublicUserProfile &
  VisibleDetails & {
    /** How the viewer stands to the person; null for a visitor. */
    friendship: FriendshipState | null;
    /** „Kam jde“, for a friend only; null for anyone else. */
    upcomingEvents: PublicEvent[] | null;
    /** #608: společní přátelé, only how many and only from two (#473); null for a visitor and on one's own profile. */
    mutualFriendsCount: number | null;
    /** #608: past events together (#555), only how many, never which; null when none, for a visitor and for oneself. */
    sharedEventsCount: number | null;
    /** „Pořádá“ (QA-A013): upcoming public events they organize, for everyone. */
    organizingEvents: PublicEvent[];
    /** #346: whose full name the viewer sees, for the organizers of Kam jde; not in the API. */
    close: ReadonlySet<string>;
  };

@Injectable()
export class UserService {
  constructor(
    private readonly repository: UserRepository,
    private readonly friendships: FriendshipService,
    private readonly personNames: PersonNameService,
  ) {}

  async getPublicProfile(
    userId: string,
    viewerId: string | null = null,
    { isModerator = false }: { isModerator?: boolean } = {},
  ): Promise<PublicUserView> {
    const user = await this.repository.getPublicUser(userId);
    if (!user)
      throw new NotFoundException({
        code: 'PROFILE_NOT_FOUND',
        message: 'Profil není dostupný.',
      });
    const now = new Date();
    const [details, friendship] = await Promise.all([
      this.repository.details(userId, now),
      viewerId ? this.friendships.state(viewerId, userId) : null,
    ]);
    // #346: the person's own full name and those of the organizers who rated them
    const [known, closeToViewer, common] = await Promise.all([
      this.viewer(user, viewerId, friendship),
      this.personNames.closeTo(viewerId, [
        user.id,
        ...details.received.map((row) => row.event.organizer.id),
      ]),
      this.commonGround(userId, viewerId, now),
    ]);
    // the superadmin sees a reported profile whole, with the full name the queue shows
    // (QA-A252); any other profile as anyone else does, so browsing the app reveals nothing
    // somebody chose to keep to their friends (review #702)
    const isReviewing =
      isModerator && (await this.repository.hasOpenReport(user.id));
    const viewer = { ...known, isModerator: isReviewing };
    const close = isReviewing
      ? new Set([...closeToViewer, user.id])
      : closeToViewer;
    // „Kam jde“ is asked for only once friendship is known: nobody else's query sees the events
    const [upcomingEvents, attended, organizingEvents] = await Promise.all([
      viewerId && friendship === 'friends'
        ? this.repository.friendUpcomingEvents(userId, viewerId, now)
        : null,
      // visited events (#64) are loaded only for whom the person shows them
      canSee(user.pastEventsVisibility, viewer)
        ? this.repository.attendedEvents(userId, now, viewerId)
        : null,
      this.repository.organizingEvents(userId, viewerId, now),
    ]);
    const profile = publicProfile(
      user,
      details.received,
      details.personal,
      details.events,
      now,
      close,
    );
    // a group that blocked the viewer (#63, review #610): its events aren't listed, since
    // their detail is 404 for them; the averages still count every rating
    const hidden = viewerId
      ? await this.repository.eventsHiddenFrom(
          viewerId,
          profile.participantRatings.map((rating) => rating.event.id),
        )
      : new Set<string>();
    // each rating names an event they were at: only for whom they show their visited events
    // (QA-A165); the average names nobody and stays for everyone
    const showsEvents = canSee(user.pastEventsVisibility, viewer);
    return {
      ...profile,
      participantRatings: showsEvents
        ? profile.participantRatings.filter(
            (rating) => !hidden.has(rating.event.id),
          )
        : [],
      ...visibleDetails(user, viewer, attended, now),
      friendship,
      ...common,
      upcomingEvents,
      organizingEvents,
      close: await this.personNames.closeTo(
        viewerId,
        peopleIds(
          [...(upcomingEvents ?? []), ...organizingEvents].map(
            (event) => event.organizer,
          ),
        ),
      ),
    };
  }

  /**
   * „Co vás spojuje“ (#608): the same two numbers as on a Najdi parťáka card, for a signed-in
   * viewer looking at someone else. Counts only: the friend list isn't public, so a count of
   * one friend would name them (`shownMutualFriends`), and which events would too (#555).
   */
  private async commonGround(
    userId: string,
    viewerId: string | null,
    now: Date,
  ): Promise<Pick<PublicUserView, 'mutualFriendsCount' | 'sharedEventsCount'>> {
    if (viewerId === null || viewerId === userId) {
      return { mutualFriendsCount: null, sharedEventsCount: null };
    }
    const [mutual, shared] = await Promise.all([
      this.friendships.mutualFriendsCounts(viewerId, [userId]),
      this.repository.sharedEventsCount(viewerId, userId, now),
    ]);
    return {
      mutualFriendsCount: mutual.get(userId) ?? null,
      sharedEventsCount: shared > 0 ? shared : null,
    };
  }

  /** How the viewer stands to the person (B-014, #64); the organizer check only when it matters. */
  private async viewer(
    user: PublicUserRecord,
    viewerId: string | null,
    friendship: FriendshipState | null,
  ): Promise<ProfileViewer> {
    const known = {
      isSelf: viewerId === user.id,
      isFriend: friendship === 'friends',
    };
    const visibilities = [
      user.photoVisibility,
      user.bioVisibility,
      user.pastEventsVisibility,
    ];
    const isOrganizer =
      viewerId !== null &&
      needsOrganizerCheck(visibilities, known) &&
      (await this.repository.isOrganizerFor(viewerId, user.id));
    return { ...known, isOrganizer };
  }
}
