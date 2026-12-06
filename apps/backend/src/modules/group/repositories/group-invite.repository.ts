import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { GroupInviteByCode } from '@/modules/group/domain/invite';
import { Injectable } from '@nestjs/common';

/** A group's shared link as its admins see it (#352): who created it, until when, how full. */
export type StoredGroupInvite = {
  id: string;
  code: string;
  expiresAt: Date;
  maxUses: number;
  useCount: number;
  /** #346: the nickname, as any member sees an admin; null when the account is gone */
  createdBy: { id: string; nickname: string } | null;
};

const linkSelect = {
  id: true,
  code: true,
  expiresAt: true,
  maxUses: true,
  useCount: true,
  createdBy: { select: { id: true, nickname: true } },
} satisfies Prisma.GroupInviteSelect;

/** A personal invite by e-mail that still waits (#352); only a waiting one has its address. */
export type PendingEmailInvite = { id: string; email: string; expiresAt: Date };

/** Only a link whose creator is still an active admin of the group works (review #631). */
const createdByAdmin = (groupId: string) =>
  ({
    createdBy: {
      groupMemberships: { some: { groupId, role: 'admin', status: 'active' } },
    },
  }) satisfies Prisma.GroupInviteWhereInput;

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

/** Pozvánka do skupiny (#352): `group_invite` (shared links) and `group_email_invite`. */
@Injectable()
export class GroupInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The group's links that still work — neither expired nor used up — newest first. Comparing
   * two columns (`useCount < maxUses`) is filtered here: a group has a handful of links.
   */
  async findActiveLinks(
    groupId: string,
    now: Date,
  ): Promise<StoredGroupInvite[]> {
    const links = await this.prisma.groupInvite.findMany({
      where: { groupId, expiresAt: { gt: now }, ...createdByAdmin(groupId) },
      select: linkSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return links.filter((link) => link.useCount < link.maxUses);
  }

  /** A code of either kind: the shared link's first, then a personal invite's. */
  async findByCode(code: string): Promise<GroupInviteByCode | null> {
    const link = await this.prisma.groupInvite.findUnique({
      where: { code },
      select: {
        id: true,
        groupId: true,
        expiresAt: true,
        maxUses: true,
        useCount: true,
        createdById: true,
        group: { select: { status: true } },
      },
    });
    if (link) {
      return {
        kind: 'link',
        id: link.id,
        groupId: link.groupId,
        groupStatus: link.group.status,
        expiresAt: link.expiresAt,
        maxUses: link.maxUses,
        useCount: link.useCount,
        createdById: link.createdById,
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
   * „Vytvořit odkaz“: one more link of the group, beside the others — it stops none of them.
   * The group's dead links (expired or used up) go in the same transaction. Null when the code is
   * taken (128 random bits: it won't happen; the caller draws again).
   */
  async createLink(
    groupId: string,
    code: string,
    expiresAt: Date,
    maxUses: number,
    createdById: string,
    now: Date,
  ): Promise<StoredGroupInvite | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`DELETE FROM "group_invite" WHERE "groupId" = ${groupId} AND ("expiresAt" <= ${now} OR "useCount" >= "maxUses")`;
        return tx.groupInvite.create({
          data: {
            groupId,
            code,
            expiresAt,
            maxUses,
            createdById,
            createdAt: now,
          },
          select: linkSelect,
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  /** „Zneplatnit“: false when it isn't the group's link (or is gone already). */
  async revokeLink(groupId: string, linkId: string): Promise<boolean> {
    const { count } = await this.prisma.groupInvite.deleteMany({
      where: { id: linkId, groupId },
    });
    return count > 0;
  }

  /**
   * A personal invite to an address (already normalized). Earlier ones to the same address stay
   * until this one's e-mail went out (`revokeEarlierEmailInvites`, review #631): a failed send
   * must not leave the invitee with a dead link. Null when the code is taken.
   */
  async createEmailInvite(
    groupId: string,
    code: string,
    email: string,
    expiresAt: Date,
    now: Date,
    createdById: string,
  ): Promise<PendingEmailInvite | null> {
    try {
      const created = await this.prisma.groupEmailInvite.create({
        data: { groupId, code, email, expiresAt, createdAt: now, createdById },
        select: { id: true, expiresAt: true },
      });
      return { ...created, email };
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  /**
   * Once the new invite's e-mail went out: the earlier ones to the same address stop working, so
   * only the newest e-mail does. Their addresses go with them.
   */
  async revokeEarlierEmailInvites(
    groupId: string,
    email: string,
    keepId: string,
    now: Date,
  ): Promise<void> {
    await this.prisma.groupEmailInvite.updateMany({
      where: {
        groupId,
        email,
        usedAt: null,
        revokedAt: null,
        id: { not: keepId },
      },
      data: { revokedAt: now, email: null },
    });
  }

  /** The personal invites that still wait, newest first, for the management. */
  async findPendingEmailInvites(
    groupId: string,
    now: Date,
  ): Promise<PendingEmailInvite[]> {
    const invites = await this.prisma.groupEmailInvite.findMany({
      where: {
        groupId,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
        email: { not: null },
      },
      select: { id: true, email: true, expiresAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return invites.flatMap(({ id, email, expiresAt }) =>
      email === null ? [] : [{ id, email, expiresAt }],
    );
  }

  /** „Zrušit pozvánku“: false when it isn't the group's or doesn't wait any more. */
  async revokeEmailInvite(
    groupId: string,
    inviteId: string,
    now: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.groupEmailInvite.updateMany({
      where: { id: inviteId, groupId, usedAt: null, revokedAt: null },
      data: { revokedAt: now, email: null },
    });
    return count > 0;
  }

  /**
   * Where the account on this address stands in the group, if there is one (QA-A096): a member
   * or a blocked user gets no invite. The address is compared as the accept compares it.
   */
  async membershipOfEmail(
    groupId: string,
    email: string,
  ): Promise<'active' | 'pending' | 'blocked' | null> {
    const member = await this.prisma.groupMember.findFirst({
      where: {
        groupId,
        user: { email: { equals: email, mode: 'insensitive' } },
      },
      select: { status: true },
    });
    return member?.status ?? null;
  }

  /** The invites by e-mail this person sent since then, in any group (QA-A024). */
  async countSenderEmailInvitesSince(
    createdById: string,
    since: Date,
  ): Promise<number> {
    return this.prisma.groupEmailInvite.count({
      where: { createdById, createdAt: { gte: since } },
    });
  }

  /** Personal invites created for the group since a moment, revoked and used ones too. */
  async countEmailInvitesSince(groupId: string, since: Date): Promise<number> {
    return this.prisma.groupEmailInvite.count({
      where: { groupId, createdAt: { gte: since } },
    });
  }

  /**
   * The addresses of invites that expired without being used (review #631): nobody needs them,
   * the row stays for the daily limit. Used and revoked ones lose theirs at once.
   */
  async forgetExpiredEmails(now: Date): Promise<number> {
    const { count } = await this.prisma.groupEmailInvite.updateMany({
      where: { email: { not: null }, expiresAt: { lte: now } },
      data: { email: null },
    });
    return count;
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
    userId: string,
    action: 'create' | 'approve',
    now: Date,
  ): Promise<InviteJoinResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const taken =
          invite.kind === 'link'
            ? await tx.$executeRaw`UPDATE "group_invite" SET "useCount" = "useCount" + 1 WHERE "id" = ${invite.id} AND "useCount" < "maxUses" AND "expiresAt" > ${now}`
            : (
                await tx.groupEmailInvite.updateMany({
                  where: {
                    id: invite.id,
                    usedAt: null,
                    revokedAt: null,
                    expiresAt: { gt: now },
                  },
                  data: { usedAt: now, email: null },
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
