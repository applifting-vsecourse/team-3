import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { GroupInviteByCode } from '@/modules/group/domain/invite';
import { Injectable } from '@nestjs/common';

/** A group's shared link as its admins see it (#352). */
export type StoredGroupInvite = {
  code: string;
  expiresAt: Date;
  maxUses: number;
  useCount: number;
};

/** A personal invite by e-mail that still waits (#352). */
export type PendingEmailInvite = { id: string; email: string; expiresAt: Date };

/**
 * What joining through an invite wrote: `joined`, `used-up` (the link's last place or the
 * personal invite went meanwhile — nothing written), `changed` (the membership changed under
 * us — nothing written, the caller decides again).
 */
export type InviteJoinResult = 'joined' | 'used-up' | 'changed';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Rolls the transaction back when the membership changed under it. */
class MembershipChanged extends Error {}

/** Pozvánka do skupiny (#352): `group_invite` (the shared link) and `group_email_invite`. */
@Injectable()
export class GroupInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByGroup(groupId: string): Promise<StoredGroupInvite | null> {
    return this.prisma.groupInvite.findUnique({
      where: { groupId },
      select: { code: true, expiresAt: true, maxUses: true, useCount: true },
    });
  }

  /** A code of either kind: the shared link's first, then a personal invite's. */
  async findByCode(code: string): Promise<GroupInviteByCode | null> {
    const link = await this.prisma.groupInvite.findUnique({
      where: { code },
      select: {
        groupId: true,
        expiresAt: true,
        maxUses: true,
        useCount: true,
        group: { select: { status: true } },
      },
    });
    if (link) {
      return {
        kind: 'link',
        groupId: link.groupId,
        groupStatus: link.group.status,
        expiresAt: link.expiresAt,
        maxUses: link.maxUses,
        useCount: link.useCount,
      };
    }
    const personal = await this.prisma.groupEmailInvite.findUnique({
      where: { code },
      select: {
        id: true,
        groupId: true,
        email: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
        group: { select: { status: true } },
      },
    });
    return personal
      ? {
          kind: 'email',
          id: personal.id,
          groupId: personal.groupId,
          groupStatus: personal.group.status,
          expiresAt: personal.expiresAt,
          email: personal.email,
          usedAt: personal.usedAt,
          revokedAt: personal.revokedAt,
        }
      : null;
  }

  /**
   * „Vytvořit odkaz“ / „Vytvořit nový odkaz“: the group's one link gets this code, expiry and
   * limit, counting from nought; the old code stops working at once. False when the code is
   * taken (128 random bits: it won't happen; the caller draws again).
   */
  async replace(
    groupId: string,
    code: string,
    expiresAt: Date,
    maxUses: number,
  ): Promise<boolean> {
    try {
      await this.prisma.groupInvite.upsert({
        where: { groupId },
        create: { groupId, code, expiresAt, maxUses },
        update: {
          code,
          expiresAt,
          maxUses,
          useCount: 0,
          createdAt: new Date(),
        },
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

  /**
   * A personal invite to an address (already normalized). An earlier one to the same address
   * that still waits is revoked in the same transaction, so only the newest e-mail works. Null
   * when the code is taken.
   */
  async createEmailInvite(
    groupId: string,
    code: string,
    email: string,
    expiresAt: Date,
    now: Date,
  ): Promise<PendingEmailInvite | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.groupEmailInvite.updateMany({
          where: { groupId, email, usedAt: null, revokedAt: null },
          data: { revokedAt: now },
        });
        return tx.groupEmailInvite.create({
          data: { groupId, code, email, expiresAt, createdAt: now },
          select: { id: true, email: true, expiresAt: true },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  /** The personal invites that still wait, newest first, for the management. */
  async findPendingEmailInvites(
    groupId: string,
    now: Date,
  ): Promise<PendingEmailInvite[]> {
    return this.prisma.groupEmailInvite.findMany({
      where: {
        groupId,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, email: true, expiresAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** „Zrušit pozvánku“: false when it isn't the group's or doesn't wait any more. */
  async revokeEmailInvite(
    groupId: string,
    inviteId: string,
    now: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.groupEmailInvite.updateMany({
      where: { id: inviteId, groupId, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    return count > 0;
  }

  /** Personal invites created for the group since a moment, revoked and used ones too. */
  async countEmailInvitesSince(groupId: string, since: Date): Promise<number> {
    return this.prisma.groupEmailInvite.count({
      where: { groupId, createdAt: { gte: since } },
    });
  }

  /**
   * Joins through the invite in one transaction: takes one of the link's places (only while one
   * is left and it hasn't expired) or uses up the personal invite, then writes the membership —
   * `create` a new active one, `approve` a waiting request — marked with the invite's kind. When
   * the membership can't be written (a second click, a withdrawn request, a block meanwhile)
   * nothing is used up.
   */
  async join(
    invite: GroupInviteByCode,
    code: string,
    userId: string,
    action: 'create' | 'approve',
    now: Date,
  ): Promise<InviteJoinResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const taken =
          invite.kind === 'link'
            ? await tx.$executeRaw`UPDATE "group_invite" SET "useCount" = "useCount" + 1 WHERE "code" = ${code} AND "useCount" < "maxUses" AND "expiresAt" > ${now}`
            : (
                await tx.groupEmailInvite.updateMany({
                  where: {
                    id: invite.id,
                    usedAt: null,
                    revokedAt: null,
                    expiresAt: { gt: now },
                  },
                  data: { usedAt: now },
                })
              ).count;
        if (taken === 0) return 'used-up';
        const { count } =
          action === 'create'
            ? await tx.groupMember.createMany({
                data: {
                  groupId: invite.groupId,
                  userId,
                  role: 'member',
                  status: 'active',
                  joinedVia: invite.kind,
                },
                skipDuplicates: true,
              })
            : await tx.groupMember.updateMany({
                where: { groupId: invite.groupId, userId, status: 'pending' },
                data: { status: 'active', joinedVia: invite.kind },
              });
        if (count === 0) throw new MembershipChanged();
        return 'joined';
      });
    } catch (error) {
      if (error instanceof MembershipChanged) return 'changed';
      throw error;
    }
  }
}
