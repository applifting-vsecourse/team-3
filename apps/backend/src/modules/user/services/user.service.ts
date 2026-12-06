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
  ): Promise<PublicUserView> {
    const user = await this.repository.getPublicUser(userId);
    if (!user) throw new NotFoundException('Profil není dostupný.');
    const now = new Date();
    const [details, friendship] = await Promise.all([
      this.repository.details(userId, now),
      viewerId ? this.friendships.state(viewerId, userId) : null,
    ]);
    // #346: the person's own full name and those of the organizers who rated them
    const [viewer, close] = await Promise.all([
      this.viewer(user, viewerId, friendship),
      this.personNames.closeTo(viewerId, [
        user.id,
        ...details.received.map((row) => row.event.organizer.id),
      ]),
    ]);
    // visited events (#64) are for whom the person shows them: the events an organizer rated
    // them at are the same list (#594, BE-3), so the ratings follow the same setting
    const mayListVisited = canSee(user.pastEventsVisibility, viewer);
    // „Kam jde“ is asked for only once friendship is known: nobody else's query sees the events
    const [upcomingEvents, attended] = await Promise.all([
      viewerId && friendship === 'friends'
        ? this.repository.friendUpcomingEvents(userId, viewerId, now)
        : null,
      // loaded only for whom the person shows them
      mayListVisited
        ? this.repository.attendedEvents(userId, now, viewerId)
        : null,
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
    // The ratings from organizers name the event they were given at, so who may not see the
    // visited events gets only the average (`participantSummary`, still every rating): never
    // the list, not even the ratings of public events, as „Navštívené akce: nikdo“ says (#594).
    const listed = mayListVisited ? profile.participantRatings : [];
    const hidden =
      viewerId && listed.length > 0
        ? await this.repository.eventsHiddenFrom(
            viewerId,
            listed.map((rating) => rating.event.id),
          )
        : new Set<string>();
    return {
      ...profile,
      participantRatings: listed.filter(
        (rating) => !hidden.has(rating.event.id),
      ),
      ...visibleDetails(user, viewer, attended, now),
      friendship,
      upcomingEvents,
      close: await this.personNames.closeTo(
        viewerId,
        peopleIds((upcomingEvents ?? []).map((event) => event.organizer)),
      ),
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
