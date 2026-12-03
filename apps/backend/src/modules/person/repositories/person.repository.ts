import { PrismaService } from '@/core/prisma/prisma.service';
import {
  adminsAmongSelect,
  applicantsToManagedEventsWhere,
  applicationsToEventsManagedByWhere,
  friendsAmongWhere,
  friendsOfPersonWhere,
  membershipsInGroupsAdministeredByWhere,
  membersOfAdministeredGroupsWhere,
} from '@/modules/person/domain/close-people-where';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PersonRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Which of `ids` (never the viewer) are close to the viewer (#346). */
  async closeAmong(viewerId: string, ids: string[]): Promise<Set<string>> {
    const [friendships, applications, memberships] = await Promise.all([
      this.prisma.friendship.findMany({
        where: friendsAmongWhere(viewerId, ids),
        select: { requesterId: true, addresseeId: true },
      }),
      this.prisma.participation.findMany({
        where: applicantsToManagedEventsWhere(viewerId, ids),
        select: { userId: true },
        distinct: ['userId'],
      }),
      this.prisma.groupMember.findMany({
        where: membersOfAdministeredGroupsWhere(viewerId, ids),
        select: { userId: true },
        distinct: ['userId'],
      }),
    ]);
    return new Set([
      ...friendships.map(({ requesterId, addresseeId }) =>
        requesterId === viewerId ? addresseeId : requesterId,
      ),
      ...applications.map(({ userId }) => userId),
      ...memberships.map(({ userId }) => userId),
    ]);
  }

  /** To which of `viewerIds` (never the person) the person is close (#346, review #601). */
  async closeViewers(
    personId: string,
    viewerIds: string[],
  ): Promise<Set<string>> {
    const [friendships, applications, memberships] = await Promise.all([
      this.prisma.friendship.findMany({
        where: friendsOfPersonWhere(personId, viewerIds),
        select: { requesterId: true, addresseeId: true },
      }),
      this.prisma.participation.findMany({
        where: applicationsToEventsManagedByWhere(personId, viewerIds),
        select: {
          event: {
            select: {
              organizerUserId: true,
              group: { select: adminsAmongSelect(viewerIds) },
            },
          },
        },
      }),
      this.prisma.groupMember.findMany({
        where: membershipsInGroupsAdministeredByWhere(personId, viewerIds),
        select: { group: { select: adminsAmongSelect(viewerIds) } },
      }),
    ]);
    const wanted = new Set(viewerIds);
    const close = [
      ...friendships.map(({ requesterId, addresseeId }) =>
        requesterId === personId ? addresseeId : requesterId,
      ),
      ...applications.flatMap(({ event }) => [
        event.organizerUserId,
        ...(event.group?.members.map(({ userId }) => userId) ?? []),
      ]),
      ...memberships.flatMap(({ group }) =>
        group.members.map(({ userId }) => userId),
      ),
    ];
    // the organizer of an event a group's admin manages may be someone not asked about
    return new Set(close.filter((id) => wanted.has(id)));
  }
}
