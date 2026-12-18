import { randomBytes } from 'node:crypto';
import { startOfPragueDayOf } from '@/modules/event/domain/prague-day';
import {
  friendshipState,
  type FriendshipState,
} from '@/modules/friendship/domain/friendship';
import {
  decideInviteAccept,
  INVITE_CODE_BYTES,
  INVITE_CODE_PATTERN,
  inviteClaim,
  inviteCodeOf,
  inviteJoinedFriendship,
  inviteLimitSince,
} from '@/modules/friendship/domain/invite';
import { invitePreviewHtml } from '@/modules/friendship/domain/invite-preview';
import { FriendshipRepository } from '@/modules/friendship/repositories/friendship.repository';
import {
  InviteRepository,
  type Inviter,
} from '@/modules/friendship/repositories/invite.repository';
import { FriendRequestLimitRepository } from '@/modules/friendship/repositories/request-limit.repository';
import { dailyLimit } from '@/modules/friendship/services/friendship.service';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

export type MyInvite = { code: string; url: string; joinedCount: number };

/** Who invites, as the public lookup answers (#554): `Inviter` and a count, no events. */
export type InviterView = Inviter & { upcomingEventsCount: number };

const inviteNotFound = (): HttpException =>
  new NotFoundException({
    code: 'INVITE_NOT_FOUND',
    message: 'Pozvánka neplatí.',
  });

type WriteAction = 'accept' | 'request' | 'resend';

/**
 * Pozvánka od kamaráda (#406, #554). My link, who a code belongs to, and answering the invite
 * in the onboarding. An invalid code and a blocked or deleted inviter are one and the same 404,
 * so the public lookup says nothing about accounts beyond what a public profile shows anyway.
 *
 * Notifications (#86): a newly invited user tells the inviter once (`friend-invite-joined`,
 * with the request when it sent one); any later answer is an ordinary request and tells them
 * like one, or like an acceptance when the inviter asked first.
 */
@Injectable()
export class InviteService {
  constructor(
    private readonly invites: InviteRepository,
    private readonly friendships: FriendshipRepository,
    private readonly notifications: NotificationService,
    private readonly config: Config,
    private readonly limits: FriendRequestLimitRepository,
    private readonly premium: PremiumService,
  ) {}

  /** The CSPRNG; a test may put a fixed one in. */
  random: (size: number) => Uint8Array = randomBytes;

  /** „Pozvi kamaráda“: my link, drawn on the first ask, and how many joined through it. */
  async mine(userId: string): Promise<MyInvite> {
    const [code, joinedCount] = await Promise.all([
      this.codeOf(userId),
      this.invites.countInvited(userId),
    ]);
    return { code, url: this.urlOf(code), joinedCount };
  }

  /** „Vytvořit nový odkaz“: a new code; the old link stops working at once. */
  async regenerate(userId: string): Promise<MyInvite> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = this.draw();
      if (await this.invites.replaceCode(userId, code)) {
        return {
          code,
          url: this.urlOf(code),
          joinedCount: await this.invites.countInvited(userId),
        };
      }
    }
    throw new InternalServerErrorException({
      code: 'INVITE_NOT_CREATED',
      message: 'Odkaz se nepodařilo vytvořit.',
    });
  }

  /**
   * Who invites, for the landing on their profile, the sign-up's banner and the onboarding
   * (#406, #554): their public name and interests, and how many upcoming public events they go
   * to (at most 3) for the blurred „Kam jde“ — a number only, never the events: a visitor
   * isn't their friend. 404 for any code that leads to no one.
   */
  async inviter(code: string, now: Date = new Date()): Promise<InviterView> {
    const inviter = await this.findInviter(code);
    return {
      ...inviter,
      upcomingEventsCount: await this.invites.countUpcomingEvents(
        inviter.id,
        now,
      ),
    };
  }

  /**
   * The link preview's page for crawlers (#475): „{křestní jméno} tě zve na HobbyHub“, or the
   * generic title for any code that leads to no one, so it never answers differently from the
   * public lookup.
   */
  async preview(code: string): Promise<string> {
    const inviter = INVITE_CODE_PATTERN.test(code)
      ? await this.invites.findInviter(code)
      : null;
    return invitePreviewHtml({
      code,
      // #346: the nickname, public anyway
      inviterName: inviter?.nickname ?? null,
      frontendUrl: this.config.frontendUrl,
    });
  }

  /**
   * The onboarding's answer to „{jméno} tě sem zve“ (#554): `befriend` = „Poslat žádost“, else
   * „Teď ne“. „Poslat žádost“ is always an ordinary friend request that the inviter accepts or
   * rejects (`decideInviteAccept`); the invite only decides who hears what. A new account becomes
   * the inviter's invitee once (`inviteClaim`), and the inviter then gets one notice that says
   * who joined and that their request waits (`friend-invite-joined`) instead of the request's
   * own. Answers how the invitee stands to the inviter afterwards.
   */
  async accept(
    inviteeId: string,
    code: string,
    befriend: boolean,
    now: Date = new Date(),
  ): Promise<FriendshipState> {
    const inviter = await this.findInviter(code);
    if (inviter.id === inviteeId)
      throw new BadRequestException({
        code: 'SELF',
        message: 'Tohle je tvoje vlastní pozvánka.',
      });
    const account = await this.invites.findInvitee(inviteeId);
    if (!account) throw inviteNotFound();
    const joinedToday = await this.invites.countInvited(
      inviter.id,
      inviteLimitSince(now),
    );
    // count, then claim: two sign-ups at the very same moment may pass 20 per inviter per day
    // by one, which the limit (against bulk fake accounts, not an exact quota) accepts
    const isNewlyClaimed =
      inviteClaim(account, joinedToday, now) === 'claim' &&
      (await this.invites.claim(inviteeId, inviter.id, now));

    const outcome = befriend
      ? await this.befriend(inviteeId, inviter.id, now)
      : {
          state: await this.stateOf(inviteeId, inviter.id),
          written: null,
          isLimited: false,
        };

    if (isNewlyClaimed) {
      // one notice for the inviter: who joined, and the request with it when there is one
      this.notifications.notify({
        type: 'friend-invite-joined',
        fromId: inviteeId,
        toId: inviter.id,
        friendship: inviteJoinedFriendship(
          outcome.written !== null,
          outcome.state,
        ),
      });
    } else if (outcome.written) {
      this.notifications.notify({
        type:
          outcome.written === 'accept' ? 'friend-accepted' : 'friend-request',
        fromId: inviteeId,
        toId: inviter.id,
      });
    }
    // an ordinary request counts towards today's limit like any other (#84)
    if (outcome.isLimited) throw dailyLimit();
    return outcome.state;
  }

  /** The owner of a code that leads to someone, or the one 404. */
  private async findInviter(code: string): Promise<Inviter> {
    if (!INVITE_CODE_PATTERN.test(code)) throw inviteNotFound();
    const inviter = await this.invites.findInviter(code);
    if (!inviter) throw inviteNotFound();
    return inviter;
  }

  /** „Poslat žádost“: writes what the rules decided, once more from a fresh read if it raced. */
  private async befriend(
    inviteeId: string,
    inviterId: string,
    now: Date,
  ): Promise<{
    state: FriendshipState;
    written: WriteAction | null;
    isLimited: boolean;
  }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const row = await this.friendships.findPair(inviteeId, inviterId);
      const decision = decideInviteAccept(row, inviteeId, inviterId);
      if (!decision.ok || decision.action === 'none')
        return {
          state: decision.ok ? decision.state : 'self',
          written: null,
          isLimited: false,
        };
      const result = await this.write(
        decision.action,
        inviteeId,
        inviterId,
        now,
      );
      if (result === 'limit')
        return {
          state: friendshipState(row, inviteeId, inviterId),
          written: null,
          isLimited: true,
        };
      if (result)
        return {
          state: decision.state,
          written: decision.action,
          isLimited: false,
        };
    }
    // the pair's row kept changing under us: answer with where it is now
    return {
      state: await this.stateOf(inviteeId, inviterId),
      written: null,
      isLimited: false,
    };
  }

  private async stateOf(
    inviteeId: string,
    inviterId: string,
  ): Promise<FriendshipState> {
    return friendshipState(
      await this.friendships.findPair(inviteeId, inviterId),
      inviteeId,
      inviterId,
    );
  }

  private write(
    action: WriteAction,
    inviteeId: string,
    inviterId: string,
    now: Date,
  ): Promise<boolean | 'limit'> {
    if (action === 'accept')
      return this.friendships.accept(inviteeId, inviterId, now);
    // a request (also one sent again) goes through the one daily limit (#84)
    return this.limited(action, inviteeId, inviterId, now);
  }

  private async limited(
    action: 'request' | 'resend',
    inviteeId: string,
    inviterId: string,
    now: Date,
  ): Promise<boolean | 'limit'> {
    const written = await this.limits.limited(
      inviteeId,
      inviterId,
      action === 'request' ? 'create' : 'resend',
      startOfPragueDayOf(now),
      now,
      // the plan raises the limit (#473, #354)
      await this.premium.planOf(inviteeId, now),
    );
    return written === 'limit' ? 'limit' : written === 'written';
  }

  private urlOf(code: string): string {
    // the configured frontend, never the request's Host (OWASP Forgot Password Cheat Sheet)
    return new URL(`/pozvanka/${code}`, this.config.frontendUrl).toString();
  }

  private draw(): string {
    return inviteCodeOf(this.random(INVITE_CODE_BYTES));
  }

  private async codeOf(userId: string): Promise<string> {
    const existing = await this.invites.findCode(userId);
    if (existing) return existing;
    // a collision of 128 random bits won't happen; the loop covers another tab being quicker
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = this.draw();
      if (await this.invites.assignCode(userId, code)) return code;
      const assigned = await this.invites.findCode(userId);
      if (assigned) return assigned;
    }
    throw new InternalServerErrorException({
      code: 'INVITE_NOT_CREATED',
      message: 'Odkaz se nepodařilo vytvořit.',
    });
  }
}
