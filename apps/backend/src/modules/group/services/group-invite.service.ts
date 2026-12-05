import { randomBytes } from 'node:crypto';
import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import type { GroupDetail } from '@/modules/group/domain/group';
import {
  canSendGroupInviteEmail,
  decideInviteJoin,
  GROUP_INVITE_CODE_BYTES,
  GROUP_INVITE_CODE_PATTERN,
  groupInviteCodeOf,
  groupInviteEmailsSince,
  groupInviteExpiresAt,
  isGroupInviteExpired,
  isGroupInviteUsable,
} from '@/modules/group/domain/invite';
import { composeGroupInviteEmail } from '@/modules/group/domain/invite-email';
import { groupInvitePreviewHtml } from '@/modules/group/domain/invite-preview';
import {
  GroupInviteRepository,
  type GroupInviteByCode,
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

/** The group's link as its admins see it in the management (#352). */
export type GroupInviteView = {
  code: string;
  url: string;
  expiresAt: Date;
  isExpired: boolean;
};

const inviteNotFound = (): HttpException =>
  new NotFoundException({
    code: 'GROUP_INVITE_NOT_FOUND',
    message: 'Pozvánka neplatí.',
  });

const groupInactive = (): HttpException =>
  new ConflictException({
    code: 'GROUP_INACTIVE',
    message: 'Skupina už není aktivní',
  });

/**
 * Pozvánka do skupiny odkazem (#352). The admins' side: the group's one link, a new one, revoking
 * it, sending it by e-mail. The invitee's side: where a code leads, and accepting it — an active
 * member at once, also of a closed group, never someone an admin blocked (#63). Any code that
 * leads nowhere (unknown, replaced, revoked, expired, a deactivated group) is one 404.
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

  /** The group's current link, expired too (the management says so), or null when there is none. */
  async get(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<GroupInviteView | null> {
    await this.assertAdminOfActive(groupId, adminId);
    const invite = await this.invites.findByGroup(groupId);
    return invite ? this.viewOf(invite, now) : null;
  }

  /** „Vytvořit odkaz“ / „Vytvořit nový odkaz“: a new code valid 14 days; the old one stops at once. */
  async create(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<GroupInviteView> {
    await this.assertAdminOfActive(groupId, adminId);
    const expiresAt = groupInviteExpiresAt(now);
    // a collision of 128 random bits won't happen; the loop is the belt to the braces
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = groupInviteCodeOf(this.random(GROUP_INVITE_CODE_BYTES));
      if (await this.invites.replace(groupId, code, expiresAt)) {
        return this.viewOf({ code, expiresAt }, now);
      }
    }
    throw new InternalServerErrorException('Odkaz se nepodařilo vytvořit.');
  }

  /** „Zneplatnit odkaz“: nobody joins through the old link any more. */
  async revoke(groupId: string, adminId: string): Promise<void> {
    await this.assertAdminOfActive(groupId, adminId);
    await this.invites.revoke(groupId);
  }

  /**
   * „Poslat e-mailem“ (#352 [návrh]): the current link to an address, which may belong to nobody
   * in the app yet. At most 20 per group in 24 hours (429 GROUP_INVITE_EMAIL_LIMIT); without a
   * valid link 409 GROUP_INVITE_MISSING — the admin creates one first. The address is neither
   * stored nor logged.
   */
  async sendByEmail(
    groupId: string,
    adminId: string,
    to: string,
    now: Date = new Date(),
  ): Promise<void> {
    const group = await this.assertAdminOfActive(groupId, adminId);
    const invite = await this.invites.findByGroup(groupId);
    if (!invite || isGroupInviteExpired(invite, now)) {
      throw new ConflictException({
        code: 'GROUP_INVITE_MISSING',
        message: 'Nejdřív vytvoř odkaz s pozvánkou.',
      });
    }
    const sentToday = await this.invites.countEmailsSince(
      groupId,
      groupInviteEmailsSince(now),
    );
    if (!canSendGroupInviteEmail(sentToday)) {
      throw new HttpException(
        {
          code: 'GROUP_INVITE_EMAIL_LIMIT',
          message: 'Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    // count, then log: two at the very same moment may pass the limit by one, which a limit
    // against floods (not an exact quota) accepts
    await this.invites.logEmail(groupId, now);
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
      await this.email.sendEmail(to, message.subject, html);
    } catch (error) {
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
  }

  /**
   * Where a code leads, for the invitee's landing (public): the group's id and until when the
   * link is valid. The page then reads the group as any visitor would.
   */
  async lookup(
    code: string,
    now: Date = new Date(),
  ): Promise<{ groupId: string; expiresAt: Date }> {
    const invite = await this.usable(code, now);
    return { groupId: invite.groupId, expiresAt: invite.expiresAt };
  }

  /**
   * The link preview's page for crawlers (#352, as #475): the group's public facts, or the
   * generic page for any code that leads nowhere — never answering differently from `lookup`.
   */
  async preview(code: string, now: Date = new Date()): Promise<string> {
    let group: GroupDetail | null = null;
    if (GROUP_INVITE_CODE_PATTERN.test(code)) {
      const invite = await this.invites.findByCode(code);
      if (invite && isGroupInviteUsable(invite, now)) {
        group = await this.groupsService
          .getGroup(invite.groupId)
          .catch(() => null);
      }
    }
    return groupInvitePreviewHtml({
      code,
      group,
      frontendUrl: this.config.frontendUrl,
    });
  }

  /**
   * „Přidat se do skupiny“ through the link: an active member at once (`decideInviteJoin`), a
   * waiting request approved, a member already unchanged; 403 MEMBER_BLOCKED for someone an
   * admin blocked. The admins hear who is new, in the centre only (`group-invite-joined`): nobody
   * approved them. A member already changes nothing and tells nobody.
   */
  async accept(
    code: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<{ groupId: string; status: 'active' }> {
    const { groupId } = await this.usable(code, now);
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
      const written =
        decision.kind === 'create'
          ? await this.groups.createMembership(groupId, userId, 'active')
          : await this.groups.approveRequest(groupId, userId);
      if (written) {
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

  private async usable(code: string, now: Date): Promise<GroupInviteByCode> {
    if (!GROUP_INVITE_CODE_PATTERN.test(code)) throw inviteNotFound();
    const invite = await this.invites.findByCode(code);
    if (!invite || !isGroupInviteUsable(invite, now)) throw inviteNotFound();
    return invite;
  }

  /** Only an active admin of an active group (403 / 409 GROUP_INACTIVE / 404). */
  private async assertAdminOfActive(
    groupId: string,
    adminId: string,
  ): Promise<GroupDetail> {
    const group = await this.groupsService.getGroup(groupId);
    if (group.status !== 'active') throw groupInactive();
    if (!(await this.groups.isActiveAdmin(groupId, adminId))) {
      throw new ForbiddenException('Pozvánky spravuje jen správce skupiny');
    }
    return group;
  }

  private viewOf(
    invite: { code: string; expiresAt: Date },
    now: Date,
  ): GroupInviteView {
    return {
      code: invite.code,
      url: this.urlOf(invite.code),
      expiresAt: invite.expiresAt,
      isExpired: isGroupInviteExpired(invite, now),
    };
  }

  private urlOf(code: string): string {
    // the configured frontend, never the request's Host (OWASP Forgot Password Cheat Sheet)
    return new URL(
      `/pozvanka-do-skupiny/${code}`,
      this.config.frontendUrl,
    ).toString();
  }
}
