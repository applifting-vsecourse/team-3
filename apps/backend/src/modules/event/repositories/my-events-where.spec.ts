import { Prisma } from '@/generated/prisma/client';
import {
  eventNotOverWhere,
  eventOverWhere,
} from '@/modules/event/domain/event-over';
import { NO_NEW_REQUEST_STATUSES } from '@/modules/event/domain/participation';
import { buildMyEventsWhere } from './my-events-where';

const now = new Date('2026-10-23T08:00:00.000Z');

const UPCOMING_NOT_HIDDEN: Prisma.EventWhereInput = {
  status: { in: ['published', 'cancelled'] },
  // not over yet (#272): an event going on right now stays until it ends
  ...eventNotOverWhere(now),
};

describe('buildMyEventsWhere', () => {
  it('attending: a place, a waiting request or a waitlist entry – the last two only until the event starts (#465, PO-08 #547)', () => {
    expect(buildMyEventsWhere('attending', 'u1', now)).toEqual({
      AND: [
        UPCOMING_NOT_HIDDEN,
        {
          OR: [
            { participations: { some: { userId: 'u1', status: 'approved' } } },
            {
              startsAt: { gt: now },
              participations: { some: { userId: 'u1', status: 'pending' } },
            },
            {
              status: 'published',
              startsAt: { gt: now },
              waitlist: { some: { userId: 'u1' } },
            },
          ],
        },
      ],
    });
  });

  it('attending: a started event is no longer one to wait for a place at (review #550)', () => {
    const where = buildMyEventsWhere('attending', 'u1', now) as {
      AND: [unknown, { OR: Prisma.EventWhereInput[] }];
    };
    const waitBranch = where.AND[1].OR.find((branch) => 'waitlist' in branch);
    expect(waitBranch).toMatchObject({
      status: 'published',
      startsAt: { gt: now },
    });
  });

  it('past: waiting for a place is no history (PO-08)', () => {
    expect(JSON.stringify(buildMyEventsWhere('past', 'u1', now))).not.toContain(
      'waitlist',
    );
  });

  it('organizing: events the user created, whether they joined them or not, and the events of groups they are an active admin of', () => {
    expect(buildMyEventsWhere('organizing', 'u1', now)).toEqual({
      AND: [
        UPCOMING_NOT_HIDDEN,
        {
          OR: [
            { organizerUserId: 'u1' },
            {
              group: {
                members: {
                  some: { userId: 'u1', role: 'admin', status: 'active' },
                },
              },
            },
          ],
        },
      ],
    });
  });

  it('past: events that are over where the user had an approved place or that they ran, cancelled ones too (#367, PO 26. 11.)', () => {
    expect(buildMyEventsWhere('past', 'u1', now)).toEqual({
      AND: [
        { status: { in: ['published', 'cancelled'] }, ...eventOverWhere(now) },
        {
          OR: [
            { participations: { some: { userId: 'u1', status: 'approved' } } },
            // an organizer without a place no longer loses the event once it is over
            { organizerUserId: 'u1' },
            {
              group: {
                members: {
                  some: { userId: 'u1', role: 'admin', status: 'active' },
                },
              },
            },
          ],
        },
      ],
    });
  });

  // Past events are Proběhlé (#367); hidden and deleted never leave the API;
  // a withdrawn, rejected or removed participation doesn't put the event in Přihlášen.
  it.each(['attending', 'organizing'] as const)(
    '%s keeps only upcoming published or cancelled events',
    (tab) => {
      const [visibility] = buildMyEventsWhere(tab, 'u1', now)
        .AND as Prisma.EventWhereInput[];
      expect(visibility).toEqual(UPCOMING_NOT_HIDDEN);
    },
  );
});

describe('buildMyEventsWhere › groups (Z mých skupin, #304)', () => {
  const [when, open, notOwn, mine, notGoing, notWaiting] = buildMyEventsWhere(
    'groups',
    'u1',
    now,
  ).AND as Prisma.EventWhereInput[];

  it('upcoming published events only: nothing to go to in a cancelled one', () => {
    expect(when).toEqual({ status: 'published', startsAt: { gt: now } });
  });

  it('not one I wait for a place on: that is under „Čekám na místo“ in attending (QA-A240)', () => {
    expect(notWaiting).toEqual({ waitlist: { none: { userId: 'u1' } } });
  });

  it('public and members-only, never link-only', () => {
    expect(open).toEqual({ visibility: { in: ['public', 'members'] } });
  });

  it('not my own: an organizer who is a plain member now still has it in Pořádám (review #318)', () => {
    expect(notOwn).toEqual({ organizerUserId: { not: 'u1' } });
  });

  it("of the active groups I am an active member of; a group I run is Pořádám's", () => {
    expect(mine).toEqual({
      group: {
        status: 'active',
        members: { some: { userId: 'u1', role: 'member', status: 'active' } },
      },
    });
  });

  // which statuses those are is participation.spec's (NO_NEW_REQUEST_STATUSES, #182)
  it('only events I can still ask to join: no place, no request, not rejected or removed', () => {
    expect(notGoing).toEqual({
      participations: {
        none: { userId: 'u1', status: { in: NO_NEW_REQUEST_STATUSES } },
      },
    });
  });

  it('saved: bookmarked events, past and cancelled too (#80), members-only only while the user still sees them (PO-07, #546)', () => {
    expect(buildMyEventsWhere('saved', 'u1', now)).toEqual({
      AND: [
        // past and cancelled stay with their label (#80, 7. 12.); hidden and deleted never
        { status: { in: ['published', 'cancelled'] } },
        { savedBy: { some: { userId: 'u1' } } },
        {
          OR: [
            { visibility: { not: 'members' } },
            { organizerUserId: 'u1' },
            // as canView: any active member, the group's status doesn't count
            {
              group: { members: { some: { userId: 'u1', status: 'active' } } },
            },
          ],
        },
      ],
    });
  });
});
