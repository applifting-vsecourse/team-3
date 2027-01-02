import { pragueDayOf } from '@/modules/event/domain/prague-day';
import {
  DEFAULT_EMAIL_PREFERENCES,
  EMAIL_GROUPS,
  EmailPreferences,
} from '@/modules/notification/domain/email-preferences';
import {
  InAppType,
  notificationPath,
} from '@/modules/notification/domain/in-app';
import { Merged, mergeSimilar } from '@/modules/notification/domain/merge';
import { TextPart } from '@/modules/notification/domain/sentence';
import {
  ListPosition,
  NotificationCenterRepository,
  StoredNotification,
} from '@/modules/notification/repositories/notification-center.repository';
import { NotificationWaitingRepository } from '@/modules/notification/repositories/notification-waiting.repository';
import { PersonPhotoService } from '@/modules/person/services/person-photo.service';
import { Injectable, NotFoundException } from '@nestjs/common';

/** How many rows the centre shows at once, and a page of the history; merged ones are one row. */
export const NOTIFICATION_LIST_LIMIT = 20;

/** How many are read at once while the rows of a page are put together. */
export const LIST_BATCH = 100;

const DAY_WITH_TIME_CHANGE_MS = 25 * 60 * 60 * 1000;

/** One row of the centre: one upozornění, or several that say the same (`mergeSimilar`). */
export type CentreItem = {
  /** The newest one's; the page after this row starts from it. */
  id: string;
  type: InAppType;
  /** The sentence in pieces, the names in it marked. */
  parts: TextPart[];
  /** Whom it is about, with the photo when they show it to the user; null for a thing. */
  person: { name: string; photoKey: string | null } | null;
  /** Where a click leads in the frontend (`notificationPath`); null = nowhere. */
  path: string | null;
  createdAt: Date;
  /** All the unread in the row: opening it reads them. None = the row is read. */
  unreadIds: string[];
};

export type Centre = {
  items: CentreItem[];
  unreadCount: number;
  /** Older ones follow: ask again with `before` = the last item's id. */
  hasMore: boolean;
  /**
   * „Čeká na tebe“ (N13, #596): every upozornění still waiting for the user, newest first, never
   * merged, as each is decided on its own. On the first page only; `items` leave them out.
   */
  waiting: CentreItem[];
  /** The bell's number: how many of `waiting` are unread. */
  waitingUnreadCount: number;
};

const countUnread = (rows: StoredNotification[]): number =>
  rows.filter((row) => row.readAt === null).length;

/** The bell (#596): its number counts what waits for the user, „Označit vše“ every unread. */
export type BellCounts = { waitingUnread: number; unread: number };

type Row = Merged<StoredNotification>;

/** The person a row's picture shows: who did it, for a friendship whom it leads to. */
const personIdOf = ({ rows: [newest], name }: Row): string | null => {
  if (name === null) return null;
  return newest.type.startsWith('friend_') ? newest.targetId : newest.actorId;
};

const isOlder = (row: ListPosition, than: ListPosition): boolean => {
  const difference = row.createdAt.getTime() - than.createdAt.getTime();
  return difference < 0 || (difference === 0 && row.id < than.id);
};

/** The centre of upozornění (#86, B-044): always the signed-in user's own. */
@Injectable()
export class NotificationCenterService {
  constructor(
    private readonly repository: NotificationCenterRepository,
    private readonly waitingRepository: NotificationWaitingRepository,
    private readonly personPhotos: PersonPhotoService,
  ) {}

  /**
   * The newest rows, or with `beforeId` the ones after that row (the history), and how many of
   * all the upozornění are unread (more may be unread than listed).
   */
  async list(
    userId: string,
    beforeId?: string,
    now: Date = new Date(),
  ): Promise<Centre> {
    const [stored, unreadCount] = await Promise.all([
      this.waitingRepository.findWaiting(userId, now),
      this.repository.countUnread(userId),
    ]);
    const { rows, hasMore } = await this.page(
      userId,
      new Set(stored.map(({ id }) => id)),
      beforeId,
    );
    // the first page has them already
    const waiting = beforeId
      ? []
      : stored.flatMap((notification) => mergeSimilar([notification]));
    const photos = await this.personPhotos.photosFor(
      userId,
      [...waiting, ...rows]
        .map(personIdOf)
        .filter((id): id is string => id !== null),
    );
    const toItem = (row: Row): CentreItem => {
      const [{ id, type, targetId, createdAt }] = row.rows;
      return {
        id,
        type,
        parts: row.parts,
        person:
          row.name === null
            ? null
            : {
                name: row.name,
                photoKey: photos.get(personIdOf(row) ?? '') ?? null,
              },
        path: notificationPath(type, targetId),
        createdAt,
        unreadIds: row.rows.flatMap((one) => (one.readAt ? [] : [one.id])),
      };
    };
    return {
      items: rows.map(toItem),
      unreadCount,
      hasMore,
      waiting: waiting.map(toItem),
      waitingUnreadCount: beforeId ? 0 : countUnread(stored),
    };
  }

  /**
   * A page of rows, each whole: as upozornění merge within a day, the day of the page's last row
   * is read to its end, and the next page reads the day it starts in from its beginning, so that
   * a row shown above doesn't come back with what is left of it.
   */
  private async page(
    userId: string,
    waitingIds: ReadonlySet<string>,
    beforeId?: string,
  ): Promise<{ rows: Row[]; hasMore: boolean }> {
    const before = beforeId
      ? await this.repository.findPosition(userId, beforeId)
      : undefined;
    // cleaned up meanwhile, or not theirs: no page after it
    if (before === null) return { rows: [], hasMore: false };
    const until =
      before && new Date(before.createdAt.getTime() + DAY_WITH_TIME_CHANGE_MS);
    const loaded: StoredNotification[] = [];
    for (;;) {
      const batch = await this.repository.list(userId, LIST_BATCH, {
        after: loaded[loaded.length - 1],
        until,
      });
      loaded.push(...batch);
      const rows = mergeSimilar(
        loaded.filter(({ id }) => !waitingIds.has(id)),
      ).filter((row) => !before || isOlder(row.rows[0], before));
      const isWhole =
        rows.length > NOTIFICATION_LIST_LIMIT &&
        pragueDayOf(rows[NOTIFICATION_LIST_LIMIT - 1].rows[0].createdAt) !==
          pragueDayOf(loaded[loaded.length - 1].createdAt);
      if (isWhole || batch.length < LIST_BATCH) {
        return {
          rows: rows.slice(0, NOTIFICATION_LIST_LIMIT),
          hasMore: rows.length > NOTIFICATION_LIST_LIMIT,
        };
      }
    }
  }

  /** For the bell, asked for often: counts, no list. */
  async bellCounts(
    userId: string,
    now: Date = new Date(),
  ): Promise<BellCounts> {
    const [waiting, unread] = await Promise.all([
      this.waitingRepository.findWaiting(userId, now),
      this.repository.countUnread(userId),
    ]);
    return {
      waitingUnread: countUnread(waiting),
      unread,
    };
  }

  /**
   * Opening a row reads all that is in it. 404 when none of them is the user's: somebody else's
   * is never confirmed to exist.
   */
  async markRead(
    userId: string,
    ids: string[],
    now: Date = new Date(),
  ): Promise<void> {
    if (!(await this.repository.markRead(userId, ids, now))) {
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
