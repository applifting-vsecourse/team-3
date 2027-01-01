import type { PublicEvent } from '@/modules/event/domain/event';
import { NO_NEW_REQUEST_STATUSES } from '@/modules/event/domain/participation';
import { EventsService } from '@/modules/event/services/events.service';
import {
  toPerson,
  type Person,
  type PersonNameRow,
} from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import {
  activityCounts,
  crewOf,
  eventDays,
  eventsByMonth,
  firstTimeActivities,
  organizingOf,
  personaOf,
  recapNumbers,
  topLocality,
  wasHeld,
  type RecapActivity,
  type RecapActivityCount,
  type RecapEventRecord,
  type RecapNumbers,
  type RecapOrganizing,
  type RecapPersona,
} from '@/modules/recap/domain/recap';
import {
  hasRecap,
  parseRecapPeriod,
  previousPeriod,
  recapPeriods,
  type RecapPeriod,
} from '@/modules/recap/domain/recap-period';
import {
  attendedWhere,
  missedWhere,
  organizedWhere,
  RECAP_RADIUS_KM,
} from '@/modules/recap/domain/recap-where';
import {
  RecapRepository,
  type RecapUser,
} from '@/modules/recap/repositories/recap.repository';
import { distanceKm } from '@/shared/geo/distance';
import { Injectable, NotFoundException } from '@nestjs/common';

/** „až 3 lidi“, „2–3 akce“: a card holds this many. */
const SHOWN = 3;
/** The photos of a month: one for each corner of the logo. */
const ACTIVITIES_SHOWN = 4;
/** The latest this many near me; a busy city has more in a year, then it counts these. */
const MISSED_SCAN = 200;
/** The tips are picked from this many nearest in time, friends first. */
const NEXT_SCAN = 50;

export type RecapTip = {
  id: string;
  title: string;
  startsAt: Date;
  activity: RecapActivity;
  localityName: string;
  /** From my home locality, whole km; null without one. */
  distanceKm: number | null;
};
export type RecapMissed = RecapTip & { people: number };
export type RecapNext = RecapTip & {
  approvalMode: 'open' | 'approval';
  missingToMin: number;
  friends: Person[];
};

/** Before the viewer's names are resolved (`toPerson`). */
type UnnamedNext = Omit<RecapNext, 'friends'> & { friends: PersonNameRow[] };

export type Recap = {
  period: string;
  kind: 'month' | 'year';
  persona: RecapPersona;
  /** Signed up in this very period and hasn't been anywhere: a welcome, not a joke. */
  isNewcomer: boolean;
  numbers: RecapNumbers;
  /** The most frequent ones, the first is the month's main one; `numbers` say how many there were. */
  activities: RecapActivityCount[];
  firstTimes: RecapActivity[];
  crew: {
    friends: { person: Person; together: number }[];
    /** Everyone else, only how many. */
    others: number;
    newPeople: number;
  };
  topPlace: {
    id: string;
    slug: string;
    name: string;
    count: number;
  } | null;
  /** One way as the crow flies, from my home locality; null without one. */
  travelledKm: number | null;
  missed: { count: number; events: RecapMissed[] };
  next: RecapNext[];
  /** Null for whoever organized nothing. */
  organizing: RecapOrganizing | null;
  /** The period before; null when the account wasn't there yet. */
  previous: RecapNumbers | null;
  /** Whether there is a period before to compare with. */
  hasPrevious: boolean;
  /** A month: the days I was somewhere. */
  days: number[] | null;
  /** Rok v kostce: events of each month, January first. */
  byMonth: number[] | null;
  plan: 'free' | 'plus';
};

@Injectable()
export class RecapService {
  constructor(
    private readonly repository: RecapRepository,
    private readonly events: EventsService,
    private readonly personNames: PersonNameService,
    private readonly premium: PremiumService,
  ) {}

  /** What one can open: the months and the years, for everybody signed in. */
  async periods(
    userId: string,
    now: Date = new Date(),
  ): Promise<{ months: string[]; years: string[] }> {
    const user = await this.requireUser(userId);
    return recapPeriods(user.registeredAt, now);
  }

  async recap(
    userId: string,
    key: string,
    now: Date = new Date(),
  ): Promise<Recap> {
    const period = parseRecapPeriod(key);
    const user = await this.requireUser(userId);
    if (!period || !hasRecap(period, user.registeredAt, now)) {
      throw new NotFoundException({
        code: 'RECAP_NOT_FOUND',
        message: 'Tenhle přehled neexistuje.',
      });
    }
    // the plan only says whether the last card offers Plus; nothing here is locked by it
    const plan = await this.premium.planOf(userId, now);
    return this.compose(userId, user, period, plan, now);
  }

  private async compose(
    userId: string,
    user: RecapUser,
    period: RecapPeriod,
    plan: 'free' | 'plus',
    now: Date,
  ): Promise<Recap> {
    const [booked, organized, known] = await Promise.all([
      this.repository.findEvents(userId, attendedWhere(userId, period, now)),
      this.repository.findEvents(userId, organizedWhere(userId, period, now)),
      this.repository.findActivityIds(
        attendedWhere(userId, { from: new Date(0), to: period.from }, now),
      ),
    ]);
    // below the minimum it didn't take place, so nobody was there
    const attended = booked.filter(wasHeld);
    const liked = [
      ...new Set([
        ...user.interestIds,
        ...known,
        ...attended.map(({ activity }) => activity.id),
      ]),
    ];
    const before = previousPeriod(period);
    const hasPrevious = hasRecap(before, user.registeredAt, now);
    const crew = crewOf(attended);
    const crewIds = crew.map(({ person }) => person.id);
    const place = topLocality(attended);
    const [met, friendIds, missed, next, previous] = await Promise.all([
      this.repository.findAlreadyMet(userId, crewIds, period.from),
      this.repository.findFriendIds(userId, crewIds),
      this.missed(userId, user, liked, period, now),
      this.next(userId, user, liked, place?.id, now),
      hasPrevious ? this.previous(userId, before, now) : null,
    ]);
    const friends = crew
      .filter(({ person }) => friendIds.has(person.id))
      .slice(0, SHOWN);
    const close = await this.personNames.closeTo(userId, [
      ...friends.map(({ person }) => person.id),
      ...next.flatMap((event) => event.friends.map(({ id }) => id)),
    ]);
    const organizing = organizingOf(organized);
    return {
      period: period.key,
      kind: period.kind,
      persona: personaOf(attended, organizing),
      isNewcomer:
        user.registeredAt >= period.from &&
        attended.length === 0 &&
        organized.length === 0,
      numbers: recapNumbers(attended),
      activities: activityCounts(attended).slice(0, ACTIVITIES_SHOWN),
      firstTimes: firstTimeActivities(attended, known),
      crew: {
        friends: friends.map(({ person, together }) => ({
          person: toPerson(person, close),
          together,
        })),
        others: crew.length - friends.length,
        newPeople: crewIds.filter((id) => !met.has(id)).length,
      },
      topPlace: place,
      travelledKm: travelledKm(attended, user),
      missed,
      next: next.map((event) => ({
        ...event,
        friends: event.friends.map((friend) => toPerson(friend, close)),
      })),
      organizing: organized.length > 0 ? organizing : null,
      previous,
      hasPrevious,
      days: period.kind === 'month' ? eventDays(attended) : null,
      byMonth: period.kind === 'year' ? eventsByMonth(attended) : null,
      plan,
    };
  }

  private async previous(
    userId: string,
    before: RecapPeriod,
    now: Date,
  ): Promise<RecapNumbers> {
    const events = await this.repository.findEvents(
      userId,
      attendedWhere(userId, before, now),
    );
    return recapNumbers(events.filter(wasHeld));
  }

  /** „Tohle ti uteklo“: how many took place near me, and those with the most people. */
  private async missed(
    userId: string,
    user: RecapUser,
    liked: string[],
    period: RecapPeriod,
    now: Date,
  ): Promise<Recap['missed']> {
    const { home, registeredAt } = user;
    if (!home) return { count: 0, events: [] };
    // what took place before I signed up didn't slip by me
    const from = registeredAt > period.from ? registeredAt : period.from;
    const events = (
      await this.repository.findLatestEvents(
        userId,
        missedWhere(userId, liked, home, { from, to: period.to }, now),
        MISSED_SCAN,
      )
    )
      .filter(wasHeld)
      // the database only narrows it to the circle's box
      .filter((event) => distanceKm(home, event) <= RECAP_RADIUS_KM);
    return {
      count: events.length,
      events: events
        .map((event) => ({
          ...toTip(event, user),
          people: event.approvedCount + event.offAppCount,
        }))
        .sort((a, b) => b.people - a.people)
        .slice(0, SHOWN),
    };
  }

  /** „Příští měsíc“: what I can still join, first where my friends go, then the soonest. */
  private async next(
    userId: string,
    user: RecapUser,
    liked: string[],
    placeId: string | undefined,
    now: Date,
  ): Promise<UnnamedNext[]> {
    const upcoming = await this.events.getPublicEvents(
      {
        activityIds: liked.length > 0 ? liked : undefined,
        capacity: 'free',
        viewerId: userId,
        // without a home the place I went to most
        ...(user.home
          ? { point: user.home, radiusKm: RECAP_RADIUS_KM }
          : { localityId: placeId }),
      },
      { limit: NEXT_SCAN },
      now,
    );
    const statuses = await this.repository.findParticipationStatuses(
      userId,
      upcoming.map(({ id }) => id),
    );
    const open = upcoming.filter(({ id, organizer, startsAt }) => {
      if (organizer.id === userId || startsAt <= now) return false;
      const status = statuses.get(id);
      return !status || !NO_NEW_REQUEST_STATUSES.includes(status);
    });
    const going = await this.repository.findFriendsGoing(
      userId,
      open.map(({ id }) => id),
    );
    return open
      .map((event) => ({
        ...toTip(toPlaced(event), user),
        approvalMode: event.approvalMode,
        missingToMin: event.capacity.missingToMin,
        friends: going.get(event.id) ?? [],
      }))
      .sort((a, b) => b.friends.length - a.friends.length)
      .slice(0, SHOWN);
  }

  private async requireUser(userId: string): Promise<RecapUser> {
    const user = await this.repository.findUser(userId);
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Účet není dostupný.',
      });
    }
    return user;
  }
}

type PlacedEvent = Pick<
  RecapEventRecord,
  'id' | 'title' | 'startsAt' | 'activity' | 'locality' | 'lat' | 'lng'
>;

/** Only what the tip needs: the public event carries the activity's search words too. */
const toPlaced = (event: PublicEvent): PlacedEvent => ({
  ...event,
  activity: {
    id: event.activity.id,
    slug: event.activity.slug,
    name: event.activity.name,
    category: {
      slug: event.activity.category.slug,
      icon: event.activity.category.icon,
    },
  },
});

const toTip = (event: PlacedEvent, { home }: RecapUser): RecapTip => ({
  id: event.id,
  title: event.title,
  startsAt: event.startsAt,
  activity: event.activity,
  localityName: event.locality.name,
  distanceKm: home && Math.round(distanceKm(home, event)),
});

const travelledKm = (
  events: RecapEventRecord[],
  { home }: RecapUser,
): number | null =>
  home &&
  Math.round(events.reduce((sum, event) => sum + distanceKm(home, event), 0));
