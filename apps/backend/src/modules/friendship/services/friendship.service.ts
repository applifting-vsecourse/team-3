import {
  pragueDayOf,
  startOfNextPragueDay,
  startOfPragueDayOf,
} from '@/modules/event/domain/prague-day';
import {
  friendLists,
  type FriendLists,
} from '@/modules/friendship/domain/friend-list';
import {
  decideReject,
  decideRemove,
  decideRequest,
  friendshipState,
  type FriendshipRefusal,
  type FriendshipState,
} from '@/modules/friendship/domain/friendship';
import {
  countMutualFriends,
  shownMutualFriends,
} from '@/modules/friendship/domain/mutual-friends';
import {
  deckRequestQuota,
  friendRequestLimit,
  type FriendRequestLimit,
} from '@/modules/friendship/domain/request-limit';
import { FriendshipRepository } from '@/modules/friendship/repositories/friendship.repository';
import { FriendRequestLimitRepository } from '@/modules/friendship/repositories/request-limit.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

const REFUSALS: Record<FriendshipRefusal, () => HttpException> = {
  SELF: () =>
    new BadRequestException({
      code: 'SELF',
      message: 'Sám sebe do přátel nepřidáš.',
    }),
  ALREADY_FRIENDS: () =>
    new ConflictException({
      code: 'ALREADY_FRIENDS',
      message: 'Už jste přátelé.',
    }),
  ALREADY_REQUESTED: () =>
    new ConflictException({
      code: 'ALREADY_REQUESTED',
      message: 'Žádost už je odeslaná.',
    }),
  NO_REQUEST: () =>
    new ConflictException({
      code: 'NO_REQUEST',
      message: 'Žádná žádost o přátelství tu nečeká.',
    }),
  NO_FRIENDSHIP: () =>
    new NotFoundException({
      code: 'NO_FRIENDSHIP',
      message: 'Nejste přátelé a tvoje žádost tu nečeká.',
    }),
};

/**
 * 429 on `POST /api/friends/:userId`, on „Přidat“ in Najdi parťáka (#84) and on an invite's
 * „Přidat do přátel“ that ends up an ordinary request (#406) alike.
 */
export const FRIEND_REQUEST_DAILY_LIMIT = 'FRIEND_REQUEST_DAILY_LIMIT';
export const dailyLimit = (): HttpException =>
  new HttpException(
    {
      code: FRIEND_REQUEST_DAILY_LIMIT,
      message: 'Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra.',
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );

const userNotFound = (): HttpException =>
  new NotFoundException({
    code: 'USER_NOT_FOUND',
    message: 'Profil není dostupný.',
  });

/**
 * Friends (B-017, #307). Each action reads the pair's row, lets the domain rules decide and
 * writes on the condition of that state. When the state changed meanwhile (another tab, both
 * asking at once), the action is decided once more from a fresh read. Each answers with how the
 * viewer stands to the other afterwards, for the profile's button.
 *
 * Notifications (#86): a new request (also one sent again) tells the other, an acceptance tells
 * the one who asked, in the centre and by e-mail; a rejection and a removal stay silent
 * (decided 18. 11.).
 */
@Injectable()
export class FriendshipService {
  constructor(
    private readonly repository: FriendshipRepository,
    private readonly notifications: NotificationService,
    private readonly limits: FriendRequestLimitRepository,
    private readonly premium: PremiumService,
    private readonly personNames: PersonNameService,
  ) {}

  /**
   * „Přidat do přátel“: a request, or accepting the other's (one row per pair). With
   * `intent: 'accept'` („Přijmout“) only accepting: a request withdrawn meanwhile is 409
   * NO_REQUEST, not a new request the viewer never meant to send (QA-A109).
   */
  async request(
    viewerId: string,
    otherId: string,
    now: Date = new Date(),
    {
      source = 'other',
      intent,
    }: {
      /** Najdi parťáka has the plan's daily quota (#354); a profile or an invite doesn't. */
      source?: 'deck' | 'other';
      intent?: 'accept';
    } = {},
  ): Promise<FriendshipState> {
    if (viewerId !== otherId && !(await this.repository.isAvailable(otherId)))
      throw userNotFound();
    for (let attempt = 0; attempt < 2; attempt++) {
      const row = await this.repository.findPair(viewerId, otherId);
      const decision = decideRequest(row, viewerId, otherId);
      if (!decision.ok) throw REFUSALS[decision.refusal]();
      if (intent === 'accept' && decision.action !== 'accept') {
        throw REFUSALS.NO_REQUEST();
      }
      // a new request (also one sent again) only while today's limit lasts (#84); accepting always
      let done: boolean;
      if (decision.action === 'accept') {
        done = await this.repository.accept(viewerId, otherId, now);
      } else {
        const plan = await this.premium.planOf(viewerId, now);
        const written = await this.limits.limited(
          viewerId,
          otherId,
          decision.action,
          startOfPragueDayOf(now),
          now,
          plan,
          // Najdi parťáka has the quota of the plan (#354); a profile or an invite doesn't
          source === 'deck'
            ? { quota: deckRequestQuota(plan, this.premium.isEnabled) }
            : undefined,
        );
        if (written === 'limit') throw dailyLimit();
        done = written === 'written';
      }
      if (done) {
        // only the write that happened tells the other, after it is written (#86)
        this.notifications.notify({
          type:
            decision.action === 'accept' ? 'friend-accepted' : 'friend-request',
          fromId: viewerId,
          toId: otherId,
        });
        return decision.action === 'accept' ? 'friends' : 'outgoing';
      }
    }
    // the state kept changing under us: answer with where it is now
    return this.state(viewerId, otherId);
  }

  /**
   * „Dnes ještě 5 přidání“: where today's limit stands (#84) — left, of how many, until the
   * next Prague midnight, on which plan (#473: Plus 50, Free 20; Free for all while
   * PREMIUM_ENABLED is off, #354).
   */
  async requestLimit(
    viewerId: string,
    now: Date = new Date(),
    source: 'deck' | 'other' = 'other',
  ): Promise<FriendRequestLimit> {
    const since = startOfPragueDayOf(now);
    const [sentToday, deckSentToday, plan] = await Promise.all([
      this.limits.sentSince(viewerId, since),
      source === 'deck'
        ? this.limits.sentSince(viewerId, since, undefined, true)
        : Promise.resolve(0),
      this.premium.planOf(viewerId, now),
    ]);
    return friendRequestLimit(
      sentToday,
      plan,
      startOfNextPragueDay(pragueDayOf(now)),
      source === 'deck'
        ? {
            sentToday: deckSentToday,
            quota: deckRequestQuota(plan, this.premium.isEnabled),
          }
        : undefined,
    );
  }

  /**
   * Společní přátelé (#473) for each of `otherIds`: how many, null below two — never who.
   */
  async mutualFriendsCounts(
    viewerId: string,
    otherIds: readonly string[],
  ): Promise<Map<string, number | null>> {
    const { myFriendIds, pairs } = await this.repository.mutualFriendships(
      viewerId,
      otherIds,
    );
    const counts = countMutualFriends(myFriendIds, pairs, otherIds);
    return new Map(
      [...counts].map(([id, count]) => [id, shownMutualFriends(count)]),
    );
  }

  /** „Odmítnout“: quietly, the other still sees „Žádost odeslána“. */
  async reject(viewerId: string, otherId: string): Promise<FriendshipState> {
    const row = await this.repository.findPair(viewerId, otherId);
    const decision = decideReject(row, viewerId, otherId);
    if (!decision.ok) throw REFUSALS[decision.refusal]();
    if (!(await this.repository.reject(viewerId, otherId)))
      throw REFUSALS.NO_REQUEST();
    return 'none';
  }

  /**
   * „Zrušit žádost“ or „Odebrat z přátel“; then a request may be sent again. `intent` is what
   * the button meant (QA-A108): „Zrušit žádost“ on a request accepted meanwhile is 409
   * ALREADY_FRIENDS, never a friendship ended without „Odebrat z přátel?“.
   */
  async remove(
    viewerId: string,
    otherId: string,
    intent?: 'cancel' | 'unfriend',
  ): Promise<FriendshipState> {
    const row = await this.repository.findPair(viewerId, otherId);
    const decision = decideRemove(row, viewerId, otherId);
    if (!decision.ok) throw REFUSALS[decision.refusal]();
    if (intent && decision.action !== intent) {
      throw decision.action === 'unfriend'
        ? REFUSALS.ALREADY_FRIENDS()
        : REFUSALS.NO_FRIENDSHIP();
    }
    if (!(await this.repository.remove(viewerId, otherId, decision.action)))
      throw REFUSALS.NO_FRIENDSHIP();
    return 'none';
  }

  /** How the viewer stands to the other (their profile's button, #179). */
  async state(viewerId: string, otherId: string): Promise<FriendshipState> {
    return friendshipState(
      await this.repository.findPair(viewerId, otherId),
      viewerId,
      otherId,
    );
  }

  /** „Lidé, které znám“: friends, requests waiting for me, my requests. */
  async lists(viewerId: string): Promise<FriendLists> {
    const rows = await this.repository.list(viewerId);
    // #346: whose full name the viewer sees among those of the requests
    const close = await this.personNames.closeTo(
      viewerId,
      rows.map((row) =>
        row.requesterId === viewerId ? row.addresseeId : row.requesterId,
      ),
    );
    return friendLists(rows, viewerId, close);
  }
}
