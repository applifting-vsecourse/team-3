import {
  decideConfirmation,
  DELETE_CONFIRMATION_PHRASE,
  groupsRunAlone,
  isSessionStale,
  ORGANIZER_DELETED_CANCEL_REASON,
  type DeletionRefusal,
} from '@/modules/account/domain/account-deletion';
import {
  exportPeopleIds,
  toAccountExport,
  type AccountExport,
} from '@/modules/account/domain/account-export';
import {
  AccountRepository,
  GroupsRunAloneError,
} from '@/modules/account/repositories/account.repository';
import type { FreedPlace } from '@/modules/event/repositories/assign-freed-places';
import { EventsService } from '@/modules/event/services/events.service';
import { GroupsService } from '@/modules/group/services/groups.service';
import { freedPlaceNews } from '@/modules/notification/domain/place-freed';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import {
  BetterAuth,
  InjectBetterAuth,
} from '@/shared/auth/providers/better-auth.provider';
import {
  sessionFreshAgeSeconds,
  verifyCurrentPassword,
} from '@/shared/auth/utils/reauthentication';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';

export type AccountSummary = {
  /** with a password the dialog asks for it, without one for the phrase */
  hasPassword: boolean;
  confirmationPhrase: string;
  /** the groups that will be deactivated unless the person hands them over first */
  groupsRunAlone: { id: string; name: string }[];
  /** the person's events that will be cancelled */
  upcomingOrganizedCount: number;
  /**
   * Without a password and signed in too long ago: the dialog offers signing
   * in again with Google instead of the phrase it would refuse (QA-A246).
   */
  needsReauthentication: boolean;
};

type SessionRequest = Request & {
  session?: { session?: { createdAt?: unknown } };
};

const sessionCreatedAt = (request: SessionRequest): Date =>
  new Date(
    (request.session?.session?.createdAt as string | Date | undefined) ?? 0,
  );

/** Shown at the field in the dialog (the frontend maps the code to it). */
const REFUSALS: Record<
  DeletionRefusal | 'INVALID_PASSWORD',
  () => HttpException
> = {
  PASSWORD_REQUIRED: () =>
    new BadRequestException({
      code: 'PASSWORD_REQUIRED',
      message: 'Napiš svoje heslo.',
    }),
  INVALID_PASSWORD: () =>
    new BadRequestException({
      code: 'INVALID_PASSWORD',
      message: 'Heslo nesedí. Zkus to znovu.',
    }),
  CONFIRMATION_MISMATCH: () =>
    new BadRequestException({
      code: 'CONFIRMATION_MISMATCH',
      message: `Pro potvrzení napiš „${DELETE_CONFIRMATION_PHRASE}“.`,
    }),
  REAUTHENTICATION_REQUIRED: () =>
    new ForbiddenException({
      code: 'REAUTHENTICATION_REQUIRED',
      message:
        'Kvůli bezpečnosti se odhlas a znovu přihlas přes Google. Pak účet smažeš.',
    }),
};

/** „Stáhnout moje data“ and „Smazat účet“ (B-080, #64). */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly repository: AccountRepository,
    private readonly events: EventsService,
    private readonly groups: GroupsService,
    private readonly notifications: NotificationService,
    @InjectBetterAuth private readonly betterAuth: BetterAuth,
    private readonly personNames: PersonNameService,
  ) {}

  /** The 18+ confirmation after sign-up (the time is the server's, never the client's). */
  confirmAge(userId: string, now = new Date()): Promise<void> {
    return this.repository.confirmAge(userId, now);
  }

  /** What the deletion dialog says will happen, before anything does. */
  async summary(
    userId: string,
    request: SessionRequest,
    now = new Date(),
  ): Promise<AccountSummary> {
    const account = await this.repository.findAccount(userId);
    if (!account)
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });
    const [memberships, upcomingOrganizedCount] = await Promise.all([
      this.repository.findAdminMemberships(userId),
      this.repository.countUpcomingOrganized(userId, now),
    ]);
    return {
      hasPassword: account.hasPassword,
      confirmationPhrase: DELETE_CONFIRMATION_PHRASE,
      groupsRunAlone: groupsRunAlone(memberships),
      upcomingOrganizedCount,
      needsReauthentication:
        !account.hasPassword &&
        isSessionStale({
          sessionCreatedAt: sessionCreatedAt(request),
          now,
          freshAgeSeconds: await sessionFreshAgeSeconds(this.betterAuth),
        }),
    };
  }

  async export(userId: string, now = new Date()): Promise<AccountExport> {
    const rows = await this.repository.exportRows(userId);
    if (!rows)
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });
    // #346: the others by the full name only where the app shows it to me
    const close = await this.personNames.closeTo(userId, exportPeopleIds(rows));
    return toAccountExport(userId, rows, now, close);
  }

  /**
   * Deletes the account (B-080) once the person proved it is them
   * (`decideConfirmation`). In this order, so a failure halfway leaves an
   * account that can try again, never a deleted one with live events:
   * 1. the groups they run alone are deactivated as by „Deaktivovat
   *    skupinu“ (B-051: their upcoming events are cancelled, the
   *    participants told, waiting requests removed);
   * 2. their other upcoming events are cancelled with a reason, the
   *    participants told as by „Zrušit akci“. Their events in the groups of
   *    step 1 are cancelled already, so nobody hears of one twice;
   * 3. the account is anonymized and signed out everywhere, in one
   *    transaction (AccountRepository.deleteAccount);
   * 4. organizers of events they had a place at hear they left, and the
   *    waitlists of those events hear a place is free.
   * Why this order: docs/adr/0004-smazani-uctu.md.
   */
  async delete(
    userId: string,
    input: { password?: string; confirmation?: string },
    request: SessionRequest,
    now = new Date(),
  ): Promise<void> {
    const account = await this.repository.findAccount(userId);
    if (!account)
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });

    const decision = decideConfirmation({
      hasPassword: account.hasPassword,
      password: input.password,
      confirmation: input.confirmation,
      sessionCreatedAt: sessionCreatedAt(request),
      now,
      freshAgeSeconds: account.hasPassword
        ? 0
        : await sessionFreshAgeSeconds(this.betterAuth),
    });
    if (decision.kind === 'refused') throw REFUSALS[decision.refusal]();
    if (
      decision.kind === 'verify-password' &&
      !(await verifyCurrentPassword(
        this.betterAuth,
        request,
        decision.password,
      ))
    ) {
      throw REFUSALS.INVALID_PASSWORD();
    }

    for (const group of groupsRunAlone(
      await this.repository.findAdminMemberships(userId),
    )) {
      await this.groups.deactivateAndNotify(group.id, now, userId);
    }
    await this.events.cancelOrganizedEvents(
      userId,
      ORGANIZER_DELETED_CANCEL_REASON,
      now,
    );
    const freed = await this.deleteWhileGroupsAreCovered(userId, now);
    // deleted meanwhile, e.g. in another tab: the session is gone either way
    if (freed === null)
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });
    for (const place of freed) {
      const { eventId } = place;
      this.scheduleSafely(
        { type: 'participant-left', eventId, participantId: userId },
        eventId,
      );
      // the waitlist gets the place or hears of it, as after leaving the event (PO-08, #79)
      for (const news of freedPlaceNews(place)) {
        this.scheduleSafely(news, eventId);
      }
    }
  }

  /** A failure to schedule neither fails the deletion nor stops the rest. */
  private scheduleSafely(
    notification: Parameters<NotificationService['notify']>[0],
    eventId: string,
  ): void {
    try {
      this.notifications.notify(notification);
    } catch (error) {
      this.logger.warn(
        `${notification.type} for event ${eventId} not scheduled: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }

  /**
   * `deleteAccount`, and when it finds the account is the last admin of a group after all — the
   * other admin got out between the check above and its locks (#594, BE-1) — the group is
   * deactivated as above and the deletion goes once more. At most two retries (three tries in
   * all): it cannot loop on and on, and the last answer is the final one.
   */
  private async deleteWhileGroupsAreCovered(
    userId: string,
    now: Date,
  ): Promise<FreedPlace[] | null> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.repository.deleteAccount(userId, now);
      } catch (error) {
        if (!(error instanceof GroupsRunAloneError) || attempt >= 2)
          throw error;
        for (const groupId of error.groupIds) {
          await this.groups.deactivateAndNotify(groupId, now, userId);
        }
      }
    }
  }
}
