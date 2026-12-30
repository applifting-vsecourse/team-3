import type { PublicEvent } from '@/modules/event/domain/event';
import { EventsService } from '@/modules/event/services/events.service';
import {
  toPerson,
  type Person,
  type PersonNameRow,
} from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import {
  crewOf,
  eventsByMonth,
  firstTimeActivities,
  organizingOf,
  personaOf,
  recapNumbers,
  topActivity,
  topLocality,
  wasHeld,
  type RecapActivity,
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
import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

/** „až 3 lidi“, „2–3 akce“: a card holds this many. */
const SHOWN = 3;
/** Enough for one's surroundings in a year; past it the count says „200“. */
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
  topActivity: { activity: RecapActivity; count: number } | null;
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
  /** Plus: the period before; null on Free and when the account wasn't there yet. */
  previous: RecapNumbers | null;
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

  /** What one can open; the years only while Plus is sold, they belong to it. */
  async periods(
    userId: string,
    now: Date = new Date(),
  ): Promise<{ months: string[]; years: string[] }> {
    const user = await this.requireUser(userId);
    const { months, years } = recapPeriods(user.registeredAt, now);
    return { months, years: this.premium.isEnabled ? years : [] };
  }

  async recap(
    userId: string,
    key: string,
    now: Date = new Date(),
  ): Promise<Recap> {
    const period = parseRecapPeriod(key);
    const user = await this.requireUser(userId);
    if (
      !period ||
      !hasRecap(period, user.registeredAt, now) ||
      (period.kind === 'year' && !this.premium.isEnabled)
    ) {
      throw new NotFoundException({
        code: 'RECAP_NOT_FOUND',
        message: 'Tenhle přehled neexistuje.',
      });
    }
    const plan = await this.premium.planOf(userId, now);
    if (period.kind === 'year' && plan !== 'plus') {
      throw new HttpException(
        {
          code: 'PLUS_REQUIRED',
          message: 'Rok v kostce je součást tarifu Plus.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    return this.compose(userId, user, period, plan, now);
  }

  private async compose(
    userId: string,
    user: RecapUser,
    period: RecapPeriod,
    plan: 'free' | 'plus',
    now: Date,
  ): Promise<Recap> {
    const [booked, organized, before] = await Promise.all([
      this.repository.findEvents(userId, attendedWhere(userId, period, now)),
      this.repository.findEvents(userId, organizedWhere(userId, period, now)),
      this.repository.findEvents(
        userId,
        attendedWhere(userId, { from: new Date(0), to: period.from }, now),
      ),
    ]);
    // below the minimum it didn't take place, so nobody was there
    const attended = booked.filter(wasHeld);
    const known = new Set(
      before.filter(wasHeld).map(({ activity }) => activity.id),
    );
    const liked = [
      ...new Set([
        ...user.interestIds,
        ...known,
        ...attended.map(({ activity }) => activity.id),
      ]),
    ];
    const crew = crewOf(attended);
    const crewIds = crew.map(({ person }) => person.id);
    const place = topLocality(attended);
    const [met, friendIds, missed, next, previous] = await Promise.all([
      this.repository.findAlreadyMet(userId, crewIds, period.from),
      this.repository.findFriendIds(userId, crewIds),
      this.missed(userId, user, liked, period, now),
      this.next(userId, user, liked, place?.id, now),
      plan === 'plus' ? this.previous(userId, user, period, now) : null,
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
      topActivity: topActivity(attended),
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
      byMonth: period.kind === 'year' ? eventsByMonth(attended) : null,
      plan,
    };
  }

  private async previous(
    userId: string,
    user: RecapUser,
    period: RecapPeriod,
    now: Date,
  ): Promise<RecapNumbers | null> {
    const before = previousPeriod(period);
    if (!hasRecap(before, user.registeredAt, now)) return null;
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
    const { home } = user;
    if (!home) return { count: 0, events: [] };
    const events = (
      await this.repository.findEvents(
        userId,
        missedWhere(userId, liked, home, period, now),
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
    const upcoming = await this.events.withViewerRoles(
      await this.events.getPublicEvents(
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
      ),
      userId,
    );
    const open = upcoming.filter(
      (event) => !event.viewerRole && event.startsAt > now,
    );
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
