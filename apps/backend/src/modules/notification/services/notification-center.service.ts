import {
  DEFAULT_EMAIL_PREFERENCES,
  EMAIL_GROUPS,
  EmailPreferences,
} from '@/modules/notification/domain/email-preferences';
import {
  InAppType,
  notificationPath,
} from '@/modules/notification/domain/in-app';
import { WaitingDecision } from '@/modules/notification/domain/waiting';
import {
  NotificationCenterRepository,
  StoredNotification,
} from '@/modules/notification/repositories/notification-center.repository';
import {
  NotificationWaitingRepository,
  WaitingNotification,
} from '@/modules/notification/repositories/notification-waiting.repository';
import { Person, toPerson } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Injectable, NotFoundException } from '@nestjs/common';

/** How many the centre shows at once, and a page of the history (docs/navrh-upozorneni.md › Chování centra). */
export const NOTIFICATION_LIST_LIMIT = 50;

export type CentreItem = {
  id: string;
  type: InAppType;
  text: string;
  /** Where a click leads in the frontend (`notificationPath`). */
  path: string;
  createdAt: Date;
  readAt: Date | null;
};

export type Centre = {
  items: CentreItem[];
  unreadCount: number;
  /** Older ones follow: ask again with `before` = the last item's id. */
  hasMore: boolean;
  /**
   * „Čeká na tebe“ (N13, #596): every upozornění still waiting for the user, newest first,
   * whether it is among `items` or older. On the first page only: a page of the history has none.
   */
  waiting: WaitingItem[];
  /** The bell's number: how many of `waiting` are unread. */
  waitingUnreadCount: number;
};

/** A „Čeká na tebe“ row: what its buttons decide (N13, #596); null = only a link. */
export type WaitingItem = CentreItem & {
  decision: CentreDecision | null;
};

/**
 * Whose request, to what. Who asked as the user may see them (#346): the nickname, the full name
 * only when close — a friend-to-be isn't yet. `recruitingPaused`: a rejected applicant to a group
 * may ask again only once it recruits (#606).
 */
export type CentreDecision = Omit<WaitingDecision, 'userId'> & {
  person: Person;
  recruitingPaused: boolean;
};

/** The bell (#596): its number counts what waits for the user, „Označit vše“ every unread. */
export type BellCounts = { waitingUnread: number; unread: number };

const toItem = ({ targetId, ...row }: StoredNotification): CentreItem => ({
  ...row,
  path: notificationPath(row.type, targetId),
});

/** The centre of upozornění (#86, B-044): always the signed-in user's own. */
@Injectable()
export class NotificationCenterService {
  constructor(
    private readonly repository: NotificationCenterRepository,
    private readonly waitingRepository: NotificationWaitingRepository,
    private readonly personNames: PersonNameService,
  ) {}

  /**
   * The newest 50, or with `beforeId` the 50 before that one (the history), and how many of all
   * of them are unread (more may be unread than listed).
   */
  async list(
    userId: string,
    beforeId?: string,
    now: Date = new Date(),
  ): Promise<Centre> {
    const [rows, unreadCount, waiting] = await Promise.all([
      // one more than shown, to know whether there is a next page
      this.repository.list(userId, NOTIFICATION_LIST_LIMIT + 1, beforeId),
      this.repository.countUnread(userId),
      // a page of the history doesn't show them: the first page has them already
      beforeId
        ? ([] as WaitingNotification[])
        : this.waitingRepository.findWaiting(userId, now),
    ]);
    const close = await this.personNames.closeTo(
      userId,
      waiting.flatMap(({ decision }) => (decision ? [decision.person.id] : [])),
    );
    return {
      items: rows.slice(0, NOTIFICATION_LIST_LIMIT).map(toItem),
      unreadCount,
      hasMore: rows.length > NOTIFICATION_LIST_LIMIT,
      waiting: waiting.map(({ decision, ...row }) => ({
        ...toItem(row),
        decision: decision && {
          kind: decision.kind,
          targetId: decision.targetId,
          person: toPerson(decision.person, close),
          recruitingPaused: decision.recruitingPaused,
        },
      })),
      waitingUnreadCount: waiting.filter((row) => row.readAt === null).length,
    };
  }

  /** For the bell, asked for often: counts, no list. */
  async bellCounts(
    userId: string,
    now: Date = new Date(),
  ): Promise<BellCounts> {
    const [waiting, unread] = await Promise.all([
      // only counted: without who asked and the paused groups (review #705)
      this.waitingRepository.findWaiting(userId, now, { withDecisions: false }),
      this.repository.countUnread(userId),
    ]);
    return {
      waitingUnread: waiting.filter((row) => row.readAt === null).length,
      unread,
    };
  }

  /** 404 when the user has no such upozornění: somebody else's is never confirmed to exist. */
  async markRead(
    userId: string,
    id: string,
    now: Date = new Date(),
  ): Promise<void> {
    if (!(await this.repository.markRead(userId, id, now))) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Upozornění neexistuje.',
      });
    }
  }

  markAllRead(userId: string, now: Date = new Date()): Promise<number> {
    return this.repository.markAllRead(userId, now);
  }

  /** The e-mail settings (PO-13), the defaults until switched. */
  async emailPreferences(userId: string): Promise<EmailPreferences> {
    return (
      (await this.repository.findEmailPreferences(userId)) ?? {
        ...DEFAULT_EMAIL_PREFERENCES,
      }
    );
  }

  /** Only the switches sent change; anything else in the body is ignored. */
  updateEmailPreferences(
    userId: string,
    changes: Partial<EmailPreferences>,
  ): Promise<EmailPreferences> {
    const known = Object.fromEntries(
      EMAIL_GROUPS.filter((group) => typeof changes[group] === 'boolean').map(
        (group) => [group, changes[group]],
      ),
    ) as Partial<EmailPreferences>;
    return this.repository.updateEmailPreferences(userId, known);
  }
}
