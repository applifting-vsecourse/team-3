import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { Injectable } from '@nestjs/common';

/** A group's invite link as its admins see it (#352). */
export type StoredGroupInvite = { code: string; expiresAt: Date };

/** A code as the invitee's lookup needs it: whose group, and whether it still leads there. */
export type GroupInviteByCode = {
  groupId: string;
  expiresAt: Date;
  groupStatus: 'active' | 'inactive';
};

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Pozvánka do skupiny odkazem (#352): `group_invite` and the e-mail log for its daily limit. */
@Injectable()
export class GroupInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByGroup(groupId: string): Promise<StoredGroupInvite | null> {
    return this.prisma.groupInvite.findUnique({
      where: { groupId },
      select: { code: true, expiresAt: true },
    });
  }

  async findByCode(code: string): Promise<GroupInviteByCode | null> {
    const invite = await this.prisma.groupInvite.findUnique({
      where: { code },
      select: {
        groupId: true,
        expiresAt: true,
        group: { select: { status: true } },
      },
    });
    return invite
      ? {
          groupId: invite.groupId,
          expiresAt: invite.expiresAt,
          groupStatus: invite.group.status,
        }
      : null;
  }

  /**
   * „Vytvořit nový odkaz“: the group's one link gets this code and expiry, the old code stops
   * working at once. False when the code is taken (128 random bits: it won't happen; the caller
   * draws again).
   */
  async replace(
    groupId: string,
    code: string,
    expiresAt: Date,
  ): Promise<boolean> {
    try {
      await this.prisma.groupInvite.upsert({
        where: { groupId },
        create: { groupId, code, expiresAt },
        update: { code, expiresAt, createdAt: new Date() },
      });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  /** „Zneplatnit odkaz“: no link any more; nothing to do when there is none. */
  async revoke(groupId: string): Promise<void> {
    await this.prisma.groupInvite.deleteMany({ where: { groupId } });
  }

  async countEmailsSince(groupId: string, since: Date): Promise<number> {
    return this.prisma.groupInviteEmail.count({
      where: { groupId, createdAt: { gte: since } },
    });
  }

  /** One invite sent by e-mail, for the daily limit; the address is not stored. */
  async logEmail(groupId: string, at: Date): Promise<void> {
    await this.prisma.groupInviteEmail.create({
      data: { groupId, createdAt: at },
    });
  }
}
