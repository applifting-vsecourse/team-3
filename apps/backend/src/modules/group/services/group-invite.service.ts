import { randomBytes } from 'node:crypto';
import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import type { GroupDetail } from '@/modules/group/domain/group';
import {
  canSenderSendInviteEmail,
  canSendGroupInviteEmail,
  decideInviteJoin,
  GROUP_EMAIL_INVITE_VALID_DAYS,
  GROUP_INVITE_ACTIVE_LINKS_MAX,
  GROUP_INVITE_CODE_BYTES,
  GROUP_INVITE_CODE_PATTERN,
  groupInviteCodeOf,
  groupInviteEmailsSince,
  groupInviteExpiresAt,
  isGroupInviteUsable,
  isInviteForAccount,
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
  type PendingEmailInvite,
  type StoredGroupInvite,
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
import { Cron } from '@nestjs/schedule';

/** A shared link as the group's admins see it in the management (#352). */
export type GroupInviteView = Omit<StoredGroupInvite, 'code'> & {
  code: string;
  url: string;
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
 * Pozvánka do skupiny (#352). The admins' side: shared links, several side by side (validity and
 * how many may join through each chosen by the admin), personal invites by e-mail, revoking any. The
 * invitee's side: where a code leads, and accepting it — an active member at once, also of a
 * closed group, never someone an admin blocked (#63), a personal invite only with an account on
 * its address. Any code that leads nowhere is one 404.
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

  /** The group's links that still work, newest first, each with who created it. */
  async listLinks(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<GroupInviteView[]> {
    await this.assertAdminOfActive(groupId, adminId);
    const links = await this.invites.findActiveLinks(groupId, now);
    return links.map((link) => this.viewOf(link));
  }

  /**
   * „Vytvořit odkaz“: one more link, valid `validHours` (1 hour to 14 days), for at most
   * `maxUses` people (1–50); the group's other links stay as they are (team 5. 12.).
   */
  async createLink(
    groupId: string,
    adminId: string,
    options: { validHours: number; maxUses: number },
    now: Date = new Date(),
  ): Promise<GroupInviteView> {
    await this.assertAdminOfActive(groupId, adminId);
    const active = await this.invites.findActiveLinks(groupId, now);
    if (active.length >= GROUP_INVITE_ACTIVE_LINKS_MAX) {
      throw new ConflictException({
        code: 'GROUP_INVITE_LINK_LIMIT',
        message: `Skupina může mít nejvýš ${GROUP_INVITE_ACTIVE_LINKS_MAX} aktivních odkazů. Nějaký nejdřív zneplatni.`,
      });
    }
    const expiresAt = groupInviteExpiresAt(now, options.validHours);
    // a collision of 128 random bits won't happen; the loop is the belt to the braces
    for (let attempt = 0; attempt < 3; attempt++) {
      const link = await this.invites.createLink(
        groupId,
        this.draw(),
        expiresAt,
        options.maxUses,
        adminId,
        now,
      );
      if (link) return this.viewOf(link);
    }
    throw new InternalServerErrorException('Odkaz se nepodařilo vytvořit.');
  }

  /** „Zneplatnit“ at one link, any admin's: nobody joins through it any more. 404 when gone. */
  async revokeLink(
    groupId: string,
    adminId: string,
    linkId: string,
  ): Promise<void> {
    await this.assertAdminOfActive(groupId, adminId);
    if (!(await this.invites.revokeLink(groupId, linkId))) {
      throw new NotFoundException({
        code: 'GROUP_INVITE_NOT_FOUND',
        message: 'Odkaz už neplatí.',
      });
    }
  }

  /** The personal invites that still wait, for the management. */
  async listEmailInvites(
    groupId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<PendingEmailInvite[]> {
    await this.assertAdminOfActive(groupId, adminId);
    return this.invites.findPendingEmailInvites(groupId, now);
  }

  /**
   * „Poslat e-mailem“: a personal invite — its own code, valid 14 days, used once and only by an
   * account on this address (team 5. 12.). An earlier one to the same address stops working once
   * this e-mail went out — not when sending fails (review #631). At
   * most 20 per group and 30 per sender over all their groups in 24 hours (429
   * GROUP_INVITE_EMAIL_LIMIT, QA-A024). Not to a member or someone blocked in the group (409
   * GROUP_INVITE_ALREADY_MEMBER / GROUP_INVITE_BLOCKED, QA-A096). The address is shown to the
   * group's admins in the list of waiting invites, never logged.
   */
  async sendByEmail(
    groupId: string,
    adminId: string,
    to: string,
    now: Date = new Date(),
  ): Promise<PendingEmailInvite> {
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
    const expiresAt = groupInviteExpiresAt(
      now,
      GROUP_EMAIL_INVITE_VALID_DAYS * 24,
    );
    let code: string | null = null;
    let invite: PendingEmailInvite | null = null;
    // count, then write: two at the very same moment may pass the limit by one, which a limit
    // against floods (not an exact quota) accepts
    for (let attempt = 0; attempt < 3 && !invite; attempt++) {
      code = this.draw();
      invite = await this.invites.createEmailInvite(
        groupId,
        code,
        email,
        expiresAt,
        now,
        adminId,
      );
    }
    if (!invite || !code) {
      throw new InternalServerErrorException(
        'Pozvánku se nepodařilo vytvořit.',
      );
    }
    const inviter = group.admins.find((admin) => admin.id === adminId);
    const message = composeGroupInviteEmail({
      inviterNickname: inviter?.nickname ?? 'Správce skupiny',
      groupName: group.name,
      activityName: group.activity.name,
      localityName: group.locality.name,
      url: this.urlOf(code),
      expiresAt,
    });
    const html = await renderEmail(EventNotificationEmail, message.email);
    try {
      await this.email.sendEmail(email, message.subject, html);
    } catch (error) {
      // an invite nobody got doesn't wait in the list
      await this.invites.revokeEmailInvite(groupId, invite.id, now);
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
    // only now the earlier invite to this address stops: a failed send above left it working
    await this.invites.revokeEarlierEmailInvites(
      groupId,
      email,
      invite.id,
      now,
    );
    return invite;
  }

  /** „Zrušit“ at a waiting personal invite: its link stops working. 404 when it doesn't wait. */
  async revokeEmailInvite(
    groupId: string,
    adminId: string,
    inviteId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.assertAdminOfActive(groupId, adminId);
    if (!(await this.invites.revokeEmailInvite(groupId, inviteId, now))) {
      throw new NotFoundException({
        code: 'GROUP_INVITE_NOT_FOUND',
        message: 'Pozvánka už nečeká.',
      });
    }
  }

  /**
   * Where a code leads, for the invitee's landing (public): the group, until when, and whether it
   * is personal — so the page can say „s účtem na adresu, na kterou přišla“. Never the address.
   */
  async lookup(
    code: string,
    now: Date = new Date(),
  ): Promise<{ groupId: string; expiresAt: Date; kind: GroupInviteKind }> {
    const invite = await this.usable(code, now);
    return {
      groupId: invite.groupId,
      expiresAt: invite.expiresAt,
      kind: invite.kind,
    };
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
      kind: invite?.kind,
      frontendUrl: this.config.frontendUrl,
    });
  }

  /**
   * „Přidat se do skupiny“ through the invite: an active member at once (`decideInviteJoin`), a
   * waiting request approved, a member already unchanged (nothing used up); 403 MEMBER_BLOCKED
   * for someone an admin blocked, 403 GROUP_INVITE_OTHER_EMAIL when a personal invite is opened
   * by another account. Joining takes one of the link's places or uses up the personal invite;
   * when none is left meanwhile, 404. The admins hear who is new, in the centre only.
   */
  async accept(
    code: string,
    user: { id: string; email: string },
    now: Date = new Date(),
  ): Promise<{ groupId: string; status: 'active' }> {
    const invite = await this.findUsable(code, now);
    if (!invite) return this.alreadyMember(code, user.id);
    const { groupId } = invite;
    if (!isInviteForAccount(invite, user.email)) {
      throw new ForbiddenException({
        code: 'GROUP_INVITE_OTHER_EMAIL',
        message:
          'Pozvánka je pro jinou e-mailovou adresu. Přihlas se účtem na adresu, na kterou přišla.',
      });
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const decision = decideInviteJoin(
        await this.groups.findMembership(groupId, user.id),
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
        user.id,
        decision.kind,
        now,
      );
      if (result === 'used-up') throw inviteNotFound();
      if (result === 'joined') {
        this.notifications.notify({
          type: 'group-invite-joined',
          groupId,
          userId: user.id,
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
   * A code that leads nowhere any more — used up, expired, revoked — opened again by someone it
   * already let in (review #631): they land on their group as a member, not on „Pozvánka už
   * neplatí“. Anyone else gets the one 404, so it tells nothing to whoever isn't in the group.
   */
  private async alreadyMember(
    code: string,
    userId: string,
  ): Promise<{ groupId: string; status: 'active' }> {
    const known = GROUP_INVITE_CODE_PATTERN.test(code)
      ? await this.invites.findByCode(code)
      : null;
    if (known && known.groupStatus === 'active') {
      const membership = await this.groups.findMembership(
        known.groupId,
        userId,
      );
      if (membership?.status === 'active') {
        return { groupId: known.groupId, status: 'active' };
      }
    }
    throw inviteNotFound();
  }

  private async usable(code: string, now: Date): Promise<GroupInviteByCode> {
    const invite = await this.findUsable(code, now);
    if (!invite) throw inviteNotFound();
    return invite;
  }

  /**
   * The invite a code leads to, or null: unknown, replaced, revoked, expired, used up, a
   * deactivated group — or a link whose creator is no longer an active admin of the group
   * (review #631: a former admin's links stop letting people in).
   */
  private async findUsable(
    code: string,
    now: Date,
  ): Promise<GroupInviteByCode | null> {
    if (!GROUP_INVITE_CODE_PATTERN.test(code)) return null;
    const invite = await this.invites.findByCode(code);
    if (!isGroupInviteUsable(invite, now)) return null;
    if (invite.kind === 'link') {
      const isCreatorAdmin =
        invite.createdById !== null &&
        (await this.groups.isActiveAdmin(invite.groupId, invite.createdById));
      if (!isCreatorAdmin) return null;
    }
    return invite;
  }

  /**
   * Every hour (review #631): the addresses of personal invites that expired unused go, as the
   * privacy notice says — used and revoked ones lose theirs at once.
   */
  @Cron('0 7 * * * *', {
    name: 'group-invite-emails',
    timeZone: 'Europe/Prague',
    waitForCompletion: true,
  })
  async forgetExpiredEmails(now: Date = new Date()): Promise<void> {
    try {
      await this.invites.forgetExpiredEmails(now);
    } catch {
      this.logger.warn(
        'Expired group invite addresses not cleared; retry next hour',
      );
    }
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

  private viewOf(link: StoredGroupInvite): GroupInviteView {
    return { ...link, url: this.urlOf(link.code) };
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
