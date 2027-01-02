import { PrismaService } from '@/core/prisma/prisma.service';
import { friendsAmongWhere } from '@/modules/person/domain/close-people-where';
import type { ProfileVisibility } from '@/modules/profile/domain/profile';
import { Injectable } from '@nestjs/common';

export type PersonPhotoRow = {
  id: string;
  photoImageKey: string;
  photoVisibility: ProfileVisibility;
};

@Injectable()
export class PersonPhotoRepository {
  constructor(private readonly prisma: PrismaService) {}

  async withPhoto(ids: string[]): Promise<PersonPhotoRow[]> {
    if (ids.length === 0) return [];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, photoImageKey: { not: null }, blockedAt: null },
      select: { id: true, photoImageKey: true, photoVisibility: true },
    });
    return users.flatMap(({ photoImageKey, ...user }) =>
      photoImageKey === null ? [] : [{ ...user, photoImageKey }],
    );
  }

  async friendsAmong(viewerId: string, ids: string[]): Promise<Set<string>> {
    const friendships = await this.prisma.friendship.findMany({
      where: friendsAmongWhere(viewerId, ids),
      select: { requesterId: true, addresseeId: true },
    });
    return new Set(
      friendships.map(({ requesterId, addresseeId }) =>
        requesterId === viewerId ? addresseeId : requesterId,
      ),
    );
  }

  /** Who has applied to an event the viewer organizes, as the public profile asks (`isOrganizerFor`). */
  async applicantsAmong(viewerId: string, ids: string[]): Promise<Set<string>> {
    const applications = await this.prisma.participation.findMany({
      where: {
        userId: { in: ids },
        status: { in: ['pending', 'approved'] },
        event: { organizerUserId: viewerId },
      },
      select: { userId: true },
      distinct: ['userId'],
    });
    return new Set(applications.map(({ userId }) => userId));
  }
}
