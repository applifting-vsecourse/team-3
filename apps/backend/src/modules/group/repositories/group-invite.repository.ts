import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type {
  GroupInviteByCode,
  GroupInviteKind,
} from '@/modules/group/domain/invite';
import { Injectable } from '@nestjs/common';

/** An invite just created (#742): the admin copies its link, or it goes out by e-mail. */
export type CreatedGroupInvite = { id: string; code: string; expiresAt: Date };

/** Only an invite whose creator is still an active admin of the group works (review #631). */
const createdByAdmin = (groupId: string) =>
  ({
    createdBy: {
      groupMemberships: { some: { groupId, role: 'admin', status: 'active' } },
    },
  }) satisfies Prisma.GroupInviteWhereInput;

/**
 * What joining through an invite wrote: `joined`, `used-up` (someone else used it or it expired
 * meanwhile — nothing written), `changed` (the membership changed under
 * us — nothing written, the caller decides again).
 */
export type InviteJoinResult = 'joined' | 'used-up' | 'changed';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Rolls the transaction back when the membership changed under it. */
class MembershipChanged extends Error {}

/**
 * Pozvánka do skupiny (#352, #742): `group_invite`, one-time invites — copied links and those
 * sent by e-mail alike. No address is stored.
 */
@Injectable()
export class GroupInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The group's links nobody used yet that still work, against the cap (no list shows them). */
  async countUnusedLinks(groupId: string, now: Date): Promise<number> {
    return this.prisma.groupInvite.count({
      where: {
        groupId,
        kind: 'link',
        usedAt: null,
        expiresAt: { gt: now },
        ...createdByAdmin(groupId),
      },
    });
  }

  async findByCode(code: string): Promise<GroupInviteByCode | null> {
    const invite = await this.prisma.groupInvite.findUnique({
      where: { code },
      select: {
        id: true,
        kind: true,
        groupId: true,
        expiresAt: true,
        usedAt: true,
        createdById: true,
        group: { select: { status: true } },
      },
    });
    if (!invite) return null;
    const { group, ...rest } = invite;
    return { ...rest, groupStatus: group.status };
  }

  /**
   * One more invite of the group: it stops none of the others. The group's expired ones go in the
   * same transaction; used ones stay until they expire, for the daily e-mail limit and for a
   * member who opens theirs again. Null when the code is taken (128 random bits: it won't happen;
   * the caller draws again).
   */
  async create(
    groupId: string,
    kind: GroupInviteKind,
    code: string,
    expiresAt: Date,
    createdById: string,
    now: Date,
  ): Promise<CreatedGroupInvite | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.groupInvite.deleteMany({
          where: { groupId, expiresAt: { lte: now } },
        });
        return tx.groupInvite.create({
          data: { groupId, kind, code, expiresAt, createdById, createdAt: now },
          select: { id: true, code: true, expiresAt: true },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  /** An invite whose e-mail didn't go out: nobody got it, so it goes (no row: not counted). */
  async delete(groupId: string, inviteId: string): Promise<void> {
    await this.prisma.groupInvite.deleteMany({
      where: { id: inviteId, groupId, usedAt: null },
    });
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
    return this.prisma.groupInvite.count({
      where: { createdById, kind: 'email', createdAt: { gte: since } },
    });
  }

  /** Invites by e-mail sent for the group since a moment, used ones too. */
  async countEmailInvitesSince(groupId: string, since: Date): Promise<number> {
    return this.prisma.groupInvite.count({
      where: { groupId, kind: 'email', createdAt: { gte: since } },
    });
  }

  /**
   * Joins through the invite in one transaction: uses it up (only while nobody did and it hasn't
   * expired), then writes the membership — `create` a new active one, `approve` a waiting request
   * — marked with the invite's kind. When the membership can't be written (a second click, a
   * withdrawn request, a block meanwhile) the invite stays unused.
   */
  async join(
    invite: GroupInviteByCode,
    userId: string,
    action: 'create' | 'approve',
    now: Date,
  ): Promise<InviteJoinResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { count: taken } = await tx.groupInvite.updateMany({
          where: { id: invite.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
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
