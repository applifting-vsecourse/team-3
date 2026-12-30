import { randomBytes } from 'node:crypto';
import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import type { GroupDetail } from '@/modules/group/domain/group';
import {
  canSenderSendInviteEmail,
  canSendGroupInviteEmail,
  decideInviteJoin,
  GROUP_INVITE_CODE_BYTES,
  GROUP_INVITE_CODE_PATTERN,
  GROUP_INVITE_UNUSED_LINKS_MAX,
  groupInviteCodeOf,
  groupInviteEmailsSince,
  groupInviteExpiresAt,
  isGroupInviteUsable,
  normalizeEmail,
  type GroupInviteByCode,
  type GroupInviteKind,
} from '@/modules/group/domain/invite';
import { composeGroupInviteEmail } from '@/modules/group/domain/invite-email';
import {
  groupInvitePreviewHtml,
  groupPagePreviewHtml,
} from '@/modules/group/domain/invite-preview';
import {
  GroupInviteRepository,
  type CreatedGroupInvite,
} from '@/modules/group/repositories/group-invite.repository';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { GroupsService } from '@/modules/group/services/groups.service';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { Config } from '@/shared/config/config.service';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';

/** A link the admin just created (#742): to copy and send, until when it is valid. */
export type GroupInviteLinkView = { url: string; expiresAt: Date };

/**
 * Any code that leads nowhere is one 404. A real code of an active group, used up or expired,
 * also says which group (#742): a one-time link forwarded to a whole chat leaves the second
 * person on the group's page, where they may ask to join. A made-up code learns nothing.
 */
const inviteNotFound = (groupId?: string): HttpException =>
  new NotFoundException({
    code: 'GROUP_INVITE_NOT_FOUND',
    message: 'Pozvánka neplatí.',
    ...(groupId ? { groupId } : {}),
  });

const groupInactive = (): HttpException =>
  new ConflictException({
    code: 'GROUP_INACTIVE',
    message: 'Skupina už není aktivní',
  });

/**
 * Pozvánka do skupiny (#352, #742). The admins' side: a one-time link to copy, or one sent by
 * e-mail — valid 7 days, nothing to choose, nothing listed (PO 6.–7. 12.). The invitee's side:
 * where a code leads, and accepting it — an active member at once, also of a closed group, never
 * someone an admin blocked (#63); the first to join uses the invite up. Any code that leads
 * nowhere is one 404.
 */
@Injectable()
export class GroupInviteService {
  private readonly logger = new Logger(GroupInviteService.name);

  constructor(
    private readonly invites: GroupInviteRepository,
    private readonly groups: GroupRepository,
    private readonly groupsService: GroupsService,
    private readonly config: Config,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly notifications: NotificationService,
  ) {}

  /** The CSPRNG; a test may put a fixed one in. */
  random: (size: number) => Uint8Array = randomBytes;

  /**
   * „Vytvořit odkaz“: a one-time link valid 7 days (PO 6. 12.); the group's other links stay as
   * they are. At most 50 unused at once (409 GROUP_INVITE_LINK_LIMIT).
   */
  async createLink(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<GroupInviteLinkView> {
    await this.assertAdminOfActive(groupId, adminId);
    const unused = await this.invites.countUnusedLinks(groupId, now);
    if (unused >= GROUP_INVITE_UNUSED_LINKS_MAX) {
      throw new ConflictException({
        code: 'GROUP_INVITE_LINK_LIMIT',
        message: `Skupina má ${GROUP_INVITE_UNUSED_LINKS_MAX} nepoužitých odkazů. Další půjde vytvořit, až se některý použije nebo vyprší.`,
      });
    }
    const link = await this.create(groupId, 'link', adminId, now);
    return { url: this.urlOf(link.code), expiresAt: link.expiresAt };
  }

  /**
   * „Poslat e-mailem“: the same one-time link, valid 7 days, sent to the address (PO 6. 12.). The
   * address only addresses the e-mail: it is neither stored nor logged, and whoever opens the link
   * may use it. At most 20 per group and 30 per sender over all their groups in 24 hours (429
   * GROUP_INVITE_EMAIL_LIMIT, QA-A024). Not to a member or someone blocked in the group (409
   * GROUP_INVITE_ALREADY_MEMBER / GROUP_INVITE_BLOCKED, QA-A096).
   */
  async sendByEmail(
    groupId: string,
    adminId: string,
    to: string,
    now: Date = new Date(),
  ): Promise<{ expiresAt: Date }> {
    const group = await this.assertAdminOfActive(groupId, adminId);
    const since = groupInviteEmailsSince(now);
    const [sentToday, sentBySender] = await Promise.all([
      this.invites.countEmailInvitesSince(groupId, since),
      this.invites.countSenderEmailInvitesSince(adminId, since),
    ]);
    // per group, and per sender over all their groups (QA-A024)
    if (
      !canSendGroupInviteEmail(sentToday) ||
      !canSenderSendInviteEmail(sentBySender)
    ) {
      throw new HttpException(
        {
          code: 'GROUP_INVITE_EMAIL_LIMIT',
          message: 'Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const email = normalizeEmail(to);
    // an e-mail promising what the accept would refuse doesn't go out (QA-A096); a waiting
    // request is fine, the invite approves it
    const membership = await this.invites.membershipOfEmail(groupId, email);
    if (membership === 'blocked') {
      throw new ConflictException({
        code: 'GROUP_INVITE_BLOCKED',
        message:
          'Člověk na téhle adrese je ve skupině zablokovaný. Nejdřív ho odblokuj v seznamu Zablokovaní.',
      });
    }
    if (membership === 'active') {
      throw new ConflictException({
        code: 'GROUP_INVITE_ALREADY_MEMBER',
        message: 'Člověk na téhle adrese už je členem skupiny.',
      });
    }
    // count, then write: two at the very same moment may pass the limit by one, which a limit
    // against floods (not an exact quota) accepts
    const invite = await this.create(groupId, 'email', adminId, now);
    const inviter = group.admins.find((admin) => admin.id === adminId);
    const message = composeGroupInviteEmail({
      inviterNickname: inviter?.nickname ?? 'Správce skupiny',
      groupName: group.name,
      activityName: group.activity.name,
      localityName: group.locality.name,
      url: this.urlOf(invite.code),
      expiresAt: invite.expiresAt,
    });
    const html = await renderEmail(EventNotificationEmail, message.email);
    try {
      await this.email.sendEmail(email, message.subject, html);
    } catch (error) {
      // nobody got it: it goes, and doesn't count against the limit
      await this.invites.delete(groupId, invite.id);
      // ids only, never the address
      this.logger.warn(
        `Pozvánku do skupiny ${groupId} se nepodařilo poslat e-mailem: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
      throw new HttpException(
        {
          code: 'GROUP_INVITE_EMAIL_FAILED',
          message: 'E-mail se nepodařilo odeslat. Zkus to prosím znovu.',
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
    return { expiresAt: invite.expiresAt };
  }

  /** Where a code leads, for the invitee's landing (public): the group and until when. */
  async lookup(
    code: string,
    now: Date = new Date(),
  ): Promise<{ groupId: string; expiresAt: Date }> {
    const invite = await this.usable(code, now);
    return { groupId: invite.groupId, expiresAt: invite.expiresAt };
  }

  /** The link preview of the group's page `/skupiny/:id` (QA-A018); only an active group. */
  async pagePreview(id: string): Promise<string> {
    const group = await this.groupsService.getGroup(id).catch(() => null);
    return groupPagePreviewHtml({
      id,
      group: group?.status === 'active' ? group : null,
      frontendUrl: this.config.frontendUrl,
    });
  }

  /**
   * The link preview's page for crawlers (#352, as #475): the group's public facts, or the
   * generic page for any code that leads nowhere — never answering differently from `lookup`.
   */
  async preview(code: string, now: Date = new Date()): Promise<string> {
    const invite = await this.findUsable(code, now);
    const group = invite
      ? await this.groupsService.getGroup(invite.groupId).catch(() => null)
      : null;
    return groupInvitePreviewHtml({
      code,
      group,
      frontendUrl: this.config.frontendUrl,
    });
  }

  /**
   * „Přidat se do skupiny“ through the invite: an active member at once (`decideInviteJoin`), a
   * waiting request approved, a member already unchanged (the invite not used up); 403
   * MEMBER_BLOCKED for someone an admin blocked. Joining uses the invite up; when someone else
   * did meanwhile, 404. The admins hear who is new, in the centre only.
   */
  async accept(
    code: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<{ groupId: string; status: 'active' }> {
    const invite = await this.findUsable(code, now);
    if (!invite) return this.alreadyMember(code, userId);
    const { groupId } = invite;
    for (let attempt = 0; attempt < 2; attempt++) {
      const decision = decideInviteJoin(
        await this.groups.findMembership(groupId, userId),
      );
      if (decision.kind === 'error') {
        throw new ForbiddenException({
          code: 'MEMBER_BLOCKED',
          message: 'Do skupiny se nemůžeš znovu přidat',
        });
      }
      if (decision.kind === 'unchanged') return { groupId, status: 'active' };
      const result = await this.invites.join(
        invite,
        userId,
        decision.kind,
        now,
      );
      if (result === 'used-up') throw inviteNotFound(groupId);
      if (result === 'joined') {
        this.notifications.notify({
          type: 'group-invite-joined',
          groupId,
          userId,
        });
        return { groupId, status: 'active' };
      }
      // a second click, a withdrawn request or a block came between: decide again
    }
    throw new ConflictException({
      code: 'MEMBERSHIP_CHANGED',
      message: 'Členství se právě změnilo. Zkus to prosím znovu.',
    });
  }

  /**
   * A code that leads nowhere any more — used up or expired — opened again by someone it
   * already let in (review #631): they land on their group as a member, not on „Pozvánka už
   * neplatí“. Anyone else gets the 404, with the group to ask to join (#742).
   */
  private async alreadyMember(
    code: string,
    userId: string,
  ): Promise<{ groupId: string; status: 'active' }> {
    const groupId = await this.spentGroupOf(code);
    if (groupId) {
      const membership = await this.groups.findMembership(groupId, userId);
      if (membership?.status === 'active') return { groupId, status: 'active' };
    }
    throw inviteNotFound(groupId);
  }

  private async usable(code: string, now: Date): Promise<GroupInviteByCode> {
    const invite = await this.findUsable(code, now);
    if (!invite) throw inviteNotFound(await this.spentGroupOf(code));
    return invite;
  }

  /** The active group of a real code that leads nowhere any more (#742), for the 404. */
  private async spentGroupOf(code: string): Promise<string | undefined> {
    const known = GROUP_INVITE_CODE_PATTERN.test(code)
      ? await this.invites.findByCode(code)
      : null;
    return known?.groupStatus === 'active' ? known.groupId : undefined;
  }

  /**
   * The invite a code leads to, or null: unknown, expired, used up, a deactivated group — or one
   * whose creator is no longer an active admin of the group (review #631: a former admin's
   * invites stop letting people in).
   */
  private async findUsable(
    code: string,
    now: Date,
  ): Promise<GroupInviteByCode | null> {
    if (!GROUP_INVITE_CODE_PATTERN.test(code)) return null;
    const invite = await this.invites.findByCode(code);
    if (!isGroupInviteUsable(invite, now)) return null;
    const isCreatorAdmin =
      invite.createdById !== null &&
      (await this.groups.isActiveAdmin(invite.groupId, invite.createdById));
    return isCreatorAdmin ? invite : null;
  }

  /** Only an active admin of an active group (403 / 409 GROUP_INACTIVE / 404). */
  private async assertAdminOfActive(
    groupId: string,
    adminId: string,
  ): Promise<GroupDetail> {
    const group = await this.groupsService.getGroup(groupId);
    if (group.status !== 'active') throw groupInactive();
    if (!(await this.groups.isActiveAdmin(groupId, adminId))) {
      throw new ForbiddenException({
        code: 'NOT_GROUP_ADMIN',
        message: 'Pozvánky spravuje jen správce skupiny',
      });
    }
    return group;
  }

  /** A new invite with a fresh code, valid 7 days. */
  private async create(
    groupId: string,
    kind: GroupInviteKind,
    adminId: string,
    now: Date,
  ): Promise<CreatedGroupInvite> {
    const expiresAt = groupInviteExpiresAt(now);
    // a collision of 128 random bits won't happen; the loop is the belt to the braces
    for (let attempt = 0; attempt < 3; attempt++) {
      const invite = await this.invites.create(
        groupId,
        kind,
        this.draw(),
        expiresAt,
        adminId,
        now,
      );
      if (invite) return invite;
    }
    throw new InternalServerErrorException({
      code: 'GROUP_INVITE_NOT_CREATED',
      message: 'Pozvánku se nepodařilo vytvořit.',
    });
  }

  private draw(): string {
    return groupInviteCodeOf(this.random(GROUP_INVITE_CODE_BYTES));
  }

  private urlOf(code: string): string {
    // the configured frontend, never the request's Host (OWASP Forgot Password Cheat Sheet)
    return new URL(
      `/pozvanka-do-skupiny/${code}`,
      this.config.frontendUrl,
    ).toString();
  }
}
