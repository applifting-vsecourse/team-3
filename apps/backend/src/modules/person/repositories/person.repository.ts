import { PrismaService } from '@/core/prisma/prisma.service';
import {
  applicantsToManagedEventsWhere,
  friendsAmongWhere,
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
}
