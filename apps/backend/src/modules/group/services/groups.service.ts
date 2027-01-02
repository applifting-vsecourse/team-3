import { startOfPragueDayOf } from '@/modules/event/domain/prague-day';
import type { FreedPlace } from '@/modules/event/repositories/assign-freed-places';
import {
  AnnouncementInput,
  AnnouncementRefusal,
  ANNOUNCEMENTS_SHOWN,
  canReadAnnouncements,
  canSendAnnouncements,
  decideAnnouncement,
  GroupAnnouncement,
  GroupAnnouncements,
  remainingAnnouncements,
} from '@/modules/group/domain/announcement';
import {
  GroupDetail,
  GroupFilters,
  GroupInput,
  GroupPatch,
  GroupSummary,
  MyGroup,
  sortMyGroups,
} from '@/modules/group/domain/group';
import {
  decideAdminTransfer,
  decideBlock,
  decideJoin,
  decideLeave,
  decideRemoval,
  decideRequest,
  decideUnblock,
  GroupMembers,
  MembershipError,
} from '@/modules/group/domain/membership';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { freedPlaceNews } from '@/modules/notification/domain/place-freed';
import { NotificationService } from '@/modules/notification/services/notification.service';
import type { RatingSummary } from '@/modules/rating/domain/rating-summary';
import { NewImage, prepareImage } from '@/shared/image/uploaded-image';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

const MEMBERSHIP_ERRORS: Record<MembershipError, () => HttpException> = {
  GROUP_INACTIVE: () =>
    new ConflictException({
      code: 'GROUP_INACTIVE',
      message: 'Skupina už není aktivní',
    }),
  GROUP_NOT_RECRUITING: () =>
    new ConflictException({
      code: 'GROUP_NOT_RECRUITING',
      message: 'Skupina teď nenabírá nové členy',
    }),
  MEMBER_BLOCKED: () =>
    new ForbiddenException({
      code: 'MEMBER_BLOCKED',
      message: 'Do skupiny se nemůžeš znovu přidat',
    }),
  NOT_MEMBER: () =>
    new NotFoundException({
      code: 'NOT_MEMBER',
      message: 'Ve skupině nejsi',
    }),
  LAST_ADMIN: () =>
    new ConflictException({
      code: 'LAST_ADMIN',
      message: 'Poslední správce nemůže ze skupiny odejít',
    }),
  NOT_ACTIVE_MEMBER: () =>
    new ConflictException({
      code: 'NOT_ACTIVE_MEMBER',
      message: 'Správcovství jde předat jen členovi skupiny',
    }),
  NOT_REMOVABLE: () =>
    new ConflictException({
      code: 'NOT_REMOVABLE',
      message: 'Odebrat jde jen člena skupiny, ne správce',
    }),
  NOT_BLOCKABLE: () =>
    new ConflictException({
      code: 'NOT_BLOCKABLE',
      message: 'Zablokovat jde jen člena skupiny nebo žadatele, ne správce',
    }),
  NOT_BLOCKED: () =>
    new ConflictException({
      code: 'NOT_BLOCKED',
      message: 'Uživatel už zablokovaný není',
    }),
  NOT_PENDING: () =>
    new ConflictException({
      code: 'NOT_PENDING',
      message: 'Žádost už je vyřízená',
    }),
};

/**
 * „Přidat se“ lost a race and the membership went again before it could be
 * read (S-3, #226): rare, and in a public group there is no request to be
 * „vyřízená“, so the user is just asked to try again.
 */
const MEMBERSHIP_CHANGED = (): HttpException =>
  new ConflictException({
    code: 'MEMBERSHIP_CHANGED',
    message: 'Členství se právě změnilo. Zkus to prosím znovu.',
  });

const ANNOUNCEMENT_REFUSALS: Record<AnnouncementRefusal, () => HttpException> =
  {
    GROUP_INACTIVE: MEMBERSHIP_ERRORS.GROUP_INACTIVE,
    ANNOUNCEMENT_LIMIT: () =>
      new HttpException(
        {
          code: 'ANNOUNCEMENT_LIMIT',
          message:
            'Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      ),
  };

// No paging in sprint 2, like the event list; the endpoint is public, so it stays bounded.
export const GROUPS_LIMIT = 200;

@Injectable()
export class GroupsService {
  private readonly logger = new Logger(GroupsService.name);

  constructor(
    private readonly groupRepository: GroupRepository,
    private readonly notifications: NotificationService,
  ) {}

  /**
   * Active public and closed groups matching the filters, by name. A signed-in
   * viewer gets their own membership on each (QA-05), read in one query for
   * the whole list.
   */
  async getActiveGroups(
    filters: GroupFilters,
    viewerId: string | null = null,
  ): Promise<GroupSummary[]> {
    const groups = await this.groupRepository.findActiveGroups({
      filters,
      limit: GROUPS_LIMIT,
    });
    if (!viewerId || groups.length === 0) return groups;
    const memberships = await this.groupRepository.findViewerMemberships(
      groups.map((group) => group.id),
      viewerId,
    );
    return groups.map((group) => ({
      ...group,
      viewerMembership: memberships.get(group.id) ?? null,
    }));
  }

  /**
   * „Podobné skupiny“ on a group's page (#361): see `GroupRepository.findSimilarGroups`; a
   * signed-in viewer gets their own membership on each, as in the list (QA-05).
   */
  async getSimilarGroups(
    groupId: string,
    viewerId: string | null = null,
  ): Promise<GroupSummary[]> {
    const groups = await this.groupRepository.findSimilarGroups(groupId);
    if (!groups)
      throw new NotFoundException({
        code: 'GROUP_NOT_FOUND',
        message: 'Skupina neexistuje',
      });
    if (!viewerId || groups.length === 0) return groups;
    const memberships = await this.groupRepository.findViewerMemberships(
      groups.map((group) => group.id),
      viewerId,
    );
    return groups.map((group) => ({
      ...group,
      viewerMembership: memberships.get(group.id) ?? null,
    }));
  }

  /** `viewerId`: the signed-in viewer, whose own membership the page shows. */
  /** „Moje skupiny“ (B-056): my waiting requests on top, then my groups, by name. */
  async getMyGroups(userId: string): Promise<MyGroup[]> {
    return sortMyGroups(await this.groupRepository.findMyGroups(userId));
  }

  async getGroup(
    id: string,
    viewerId: string | null = null,
  ): Promise<GroupDetail> {
    const group = await this.groupRepository.findGroupById(id, viewerId);
    if (!group)
      throw new NotFoundException({
        code: 'GROUP_NOT_FOUND',
        message: 'Skupina neexistuje',
      });
    // deactivated by the superadmin (#71): the same 404 as an unknown group, but for them
    if (
      group.status === 'hidden' &&
      !(viewerId && (await this.groupRepository.isSuperadmin(viewerId)))
    ) {
      throw new NotFoundException({
        code: 'GROUP_NOT_FOUND',
        message: 'Skupina neexistuje',
      });
    }
    return group;
  }

  /** What participants think of the group as an organizer; anyone sees it, as the page. */
  getRating(groupId: string): Promise<RatingSummary> {
    return this.groupRepository.findRating(groupId);
  }

  /** Any signed-in user founds a group and becomes its admin (US-16). */
  async createGroup(input: GroupInput, userId: string): Promise<GroupDetail> {
    await this.assertCatalogHas(input);
    const id = await this.groupRepository.createGroup(input, userId);
    return this.getGroup(id, userId);
  }

  /** Only an admin of the group may change it; anyone else gets 403. */
  async updateGroup(
    id: string,
    patch: GroupPatch,
    userId: string,
    expectedUpdatedAt?: Date,
  ): Promise<GroupDetail> {
    const group = await this.getActiveGroup(id);
    await this.assertAdmin(id, userId, 'Skupinu může upravit jen její správce');
    await this.assertCatalogHas(patch);
    const approved = await this.groupRepository.updateGroup(id, patch, {
      // in a public group only joining is approved, so nobody is left waiting
      approvePending: group.type === 'closed' && patch.type === 'public',
      expectedUpdatedAt,
    });
    if (approved === null) {
      throw new ConflictException({
        code: 'GROUP_CHANGED_MEANWHILE',
        message:
          'Skupinu mezitím upravil jiný správce. Načti stránku znovu a své změny udělej ještě jednou.',
      });
    }
    // each of them hears they are in, as when an admin approves (QA-A094)
    for (const memberId of approved) {
      this.notifications.notify({
        type: 'group-request-decided',
        groupId: id,
        userId: memberId,
        outcome: 'approved',
      });
    }
    return this.getGroup(id, userId);
  }

  /**
   * The group's own photo (#77): sets or, with `null`, removes it, then the
   * activity's photo shows again. Only an admin of an active group; the file
   * is checked by its content (JPEG, PNG or WebP, at most 5 MB).
   */
  async setGroupImage(
    id: string,
    userId: string,
    file: Uint8Array | null,
  ): Promise<GroupDetail> {
    await this.getActiveGroup(id);
    await this.assertAdmin(
      id,
      userId,
      'Fotku skupiny může změnit jen její správce',
    );
    let image: NewImage | null = null;
    if (file) {
      const check = await prepareImage(file);
      if (!check.ok)
        throw new BadRequestException({
          code: 'INVALID_IMAGE',
          message: check.message,
        });
      image = check.image;
    }
    const result = await this.groupRepository.replaceImage(id, image);
    if (!result)
      throw new NotFoundException({
        code: 'GROUP_NOT_FOUND',
        message: 'Skupina neexistuje',
      });
    if (result === 'inactive') throw MEMBERSHIP_ERRORS.GROUP_INACTIVE();
    return this.getGroup(id, userId);
  }

  /**
   * „Přidat se“ / „Požádat o členství“ (US-17): the resulting status. A
   * request to a closed group may carry a message for the admins (#175).
   */
  async join(
    groupId: string,
    userId: string,
    message: string | null = null,
  ): Promise<{ status: 'active' | 'pending' | 'blocked' }> {
    const group = await this.getGroup(groupId, userId);
    const decision = decideJoin(group, group.viewerMembership);
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    if (decision.kind === 'unchanged') return { status: decision.status };
    const created = await this.groupRepository.createMembership(
      groupId,
      userId,
      decision.status,
      message,
    );
    if (!created) return this.joinedMeanwhile(group, userId);
    // a request waits for the admins, who hear of it (#86); joining at once has nobody to tell
    if (decision.status === 'pending') {
      this.notifications.notify({
        type: 'group-join-request',
        groupId,
        applicantId: userId,
        message,
      });
    }
    return { status: decision.status };
  }

  /**
   * „Odejít ze skupiny“, also withdrawing a pending request. The user's places
   * on the group's upcoming members-only events go with it (#266); after the
   * commit each of those organizers hears of it, as when someone leaves the
   * event (`participant-left`, #398). A withdrawn request tells nobody.
   */
  async leave(
    groupId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<void> {
    const group = await this.getActiveGroup(groupId, userId);
    const decision = decideLeave(
      group.viewerMembership,
      await this.groupRepository.countActiveAdmins(groupId),
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    const freed = await this.groupRepository.leaveGroup(groupId, userId, now);
    // the last admin as the transaction saw it, under the group's lock (#594, BE-1)
    if (freed === null) throw MEMBERSHIP_ERRORS.LAST_ADMIN();
    // after the commit, as leaving an event does (#398); the leave stands
    // whatever happens to the notification
    for (const place of freed) {
      const { eventId } = place;
      // each on its own: one that can't be scheduled doesn't skip the other (review #550)
      this.scheduleSafely(
        {
          type: 'participant-left',
          eventId,
          participantId: userId,
        },
        eventId,
      );
      // whoever waits for the place gets it or hears it is free (PO-08, #79)
      for (const news of freedPlaceNews(place)) {
        this.scheduleSafely(news, eventId);
      }
    }
  }

  /**
   * „Odebrat ze skupiny“ (#63): any admin of an active group removes an
   * active member (403 for anyone else, 409 NOT_REMOVABLE for an admin, a
   * request, oneself, or who left meanwhile). They give up the group's
   * upcoming members-only events as when they leave (#266), whose organizers
   * hear of it; they hear of the removal in the centre, and may join again.
   */
  async removeMember(
    groupId: string,
    adminId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.assertMemberDecision(
      groupId,
      adminId,
      'Členy odebírá jen správce skupiny',
    );
    const decision = decideRemoval(
      await this.groupRepository.findMembership(groupId, userId),
      userId === adminId,
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    const freed = await this.groupRepository.removeMember(groupId, userId, now);
    // changed since the check (S-3): they left, or another admin was first
    if (freed === null) throw MEMBERSHIP_ERRORS.NOT_REMOVABLE();
    this.afterLeaving(groupId, userId, freed, 'removed');
  }

  /**
   * „Zablokovat“ (#63): any admin of an active group blocks an active member
   * or an applicant (409 NOT_BLOCKABLE for an admin, oneself, or someone
   * blocked already). They give up every upcoming event of the group — they
   * see none of them any more (team decision 4. 12.) — and can't join
   * again until an admin unblocks them.
   */
  async blockMember(
    groupId: string,
    adminId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.assertMemberDecision(
      groupId,
      adminId,
      'Blokovat může jen správce skupiny',
    );
    const decision = decideBlock(
      await this.groupRepository.findMembership(groupId, userId),
      userId === adminId,
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    const freed = await this.groupRepository.blockMember(groupId, userId, now);
    if (freed === null) throw MEMBERSHIP_ERRORS.NOT_BLOCKABLE();
    this.afterLeaving(groupId, userId, freed, 'blocked');
  }

  /** „Odblokovat“ (#63): any admin; the user may join or ask again. Nobody is told. */
  async unblockMember(
    groupId: string,
    adminId: string,
    userId: string,
  ): Promise<void> {
    await this.assertMemberDecision(
      groupId,
      adminId,
      'Odblokovat může jen správce skupiny',
    );
    const decision = decideUnblock(
      await this.groupRepository.findMembership(groupId, userId),
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    if (!(await this.groupRepository.unblockMember(groupId, userId))) {
      throw MEMBERSHIP_ERRORS.NOT_BLOCKED();
    }
  }

  /**
   * After the commit of a removal or a block: the user hears of it, and the
   * organizer of each event where a place was freed, as when someone leaves
   * it (#398), and whoever waits for that place (PO-08, #547).
   */
  private afterLeaving(
    groupId: string,
    userId: string,
    freed: FreedPlace[],
    outcome: 'removed' | 'blocked',
  ): void {
    try {
      this.notifications.notify({
        type: 'group-member-removed',
        groupId,
        userId,
        outcome,
      });
    } catch (error) {
      this.logger.warn(
        `group-member-removed for group ${groupId} not scheduled: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
    for (const place of freed) {
      const { eventId } = place;
      this.scheduleSafely(
        {
          type: 'participant-left',
          eventId,
          participantId: userId,
          reason: 'removed',
        },
        eventId,
      );
      for (const news of freedPlaceNews(place)) {
        this.scheduleSafely(news, eventId);
      }
    }
  }

  /** Schedules a notification after the commit; a failure is logged, never thrown. */
  private scheduleSafely(
    notification: Parameters<NotificationService['notify']>[0],
    eventId: string,
  ): void {
    try {
      this.notifications.notify(notification);
    } catch (error) {
      this.logger.warn(
        `${notification.type} for event ${eventId} not scheduled: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }

  /** Requests and members for the management (D-07); only an admin. */
  async getMembers(groupId: string, userId: string): Promise<GroupMembers> {
    await this.getActiveGroup(groupId);
    await this.assertAdmin(
      groupId,
      userId,
      'Členy a žádosti vidí jen správce skupiny',
    );
    return this.groupRepository.findMembers(groupId);
  }

  /** Any admin approves a pending request (US-17). */
  async approveRequest(
    groupId: string,
    adminId: string,
    userId: string,
  ): Promise<void> {
    await this.assertPendingRequest(groupId, adminId, userId);
    // another admin may have decided it since the check (S-3, #226)
    if (!(await this.groupRepository.approveRequest(groupId, userId))) {
      throw MEMBERSHIP_ERRORS.NOT_PENDING();
    }
    this.notifications.notify({
      type: 'group-request-decided',
      groupId,
      userId,
      outcome: 'approved',
    });
  }

  /**
   * „Předat správcovství“ (#466): an admin makes an active member the group's
   * admin and becomes a member — so whoever wants the group kept can hand it
   * over and then leave. Only an admin of an active group (403 otherwise);
   * 409 NOT_ACTIVE_MEMBER for anyone else, also when they left meanwhile.
   */
  async transferAdmin(
    groupId: string,
    adminId: string,
    userId: string,
  ): Promise<void> {
    await this.getActiveGroup(groupId, adminId);
    await this.assertAdmin(
      groupId,
      adminId,
      'Správcovství může předat jen správce skupiny',
    );
    const decision = decideAdminTransfer(
      await this.groupRepository.findMembership(groupId, userId),
      userId === adminId,
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    // either side may have changed since the check (S-3)
    if (!(await this.groupRepository.transferAdmin(groupId, adminId, userId))) {
      throw MEMBERSHIP_ERRORS.NOT_ACTIVE_MEMBER();
    }
    // the new admin hears of it (review #509), after the write
    this.notifications.notify({
      type: 'group-request-decided',
      groupId,
      userId,
      outcome: 'admin',
    });
  }

  /** Any admin rejects a pending request; it is removed, so the user can ask again. */
  async rejectRequest(
    groupId: string,
    adminId: string,
    userId: string,
  ): Promise<void> {
    await this.assertPendingRequest(groupId, adminId, userId);
    // another admin may have approved it since the check: they stay (S-3, #226)
    if (!(await this.groupRepository.rejectRequest(groupId, userId))) {
      throw MEMBERSHIP_ERRORS.NOT_PENDING();
    }
    this.notifications.notify({
      type: 'group-request-decided',
      groupId,
      userId,
      outcome: 'rejected',
    });
  }

  /**
   * „Deaktivovat skupinu“ (B-051): the group is kept, not deleted — it drops
   * out of the list, nobody joins and its waiting requests are removed,
   * since nobody will decide them. Its upcoming events are cancelled with
   * the reason „Skupina už není aktivní“ (B-055); past ones and the members
   * stay as history. It is final. The people of each cancelled event hear of
   * it as of any cancel, upozornění and e-mail with the reason; its active
   * members only in the centre, they have the group's e-mail (#463), which
   * goes to all of them except the admin who deactivated it.
   */
  async deactivateGroup(groupId: string, userId: string): Promise<void> {
    await this.getActiveGroup(groupId);
    await this.assertAdmin(
      groupId,
      userId,
      'Skupinu může deaktivovat jen její správce',
    );
    // another admin at the same moment was first: as if it came after (409)
    if ((await this.deactivateAndNotify(groupId, new Date(), userId)) === null)
      throw MEMBERSHIP_ERRORS.GROUP_INACTIVE();
  }

  /**
   * The deactivation itself, without asking who does it: „Deaktivovat
   * skupinu“ above and the deletion of the account of its only admin (#64,
   * review #514) both go through here, so the people of each cancelled event
   * hear of it the same way, and so do its members (#463), except `byUserId`
   * who did it, and so do the requests it ended (QA-A097). Returns the
   * events it cancelled; null, and nobody is told, when the group was
   * deactivated meanwhile.
   */
  async deactivateAndNotify(
    groupId: string,
    at: Date,
    byUserId: string,
  ): Promise<string[] | null> {
    const ended = await this.groupRepository.deactivateGroup(groupId, at);
    // deactivated meanwhile (another admin at the same moment): they told everybody
    if (ended === null) return null;
    const { cancelled, requesters } = ended;
    // after the write, as the organizer's cancel (#177): only what really changed
    this.notifications.notify({ type: 'group-deactivated', groupId, byUserId });
    for (const userId of requesters) {
      this.notifications.notify({
        type: 'group-request-decided',
        groupId,
        userId,
        outcome: 'ended',
      });
    }
    for (const eventId of cancelled) {
      this.notifications.notify({
        type: 'event-cancelled',
        eventId,
        deactivatedGroupId: groupId,
      });
    }
    return cancelled;
  }

  /**
   * The group's announcements (#194) for its active members and admins,
   * newest first; anyone else gets 403. An admin of an active group also
   * learns how many they may still send today. A deactivated group's
   * announcements stay readable as history.
   */
  async getAnnouncements(
    groupId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<GroupAnnouncements> {
    const group = await this.getGroup(groupId, userId);
    if (!canReadAnnouncements(group.viewerMembership)) {
      throw new ForbiddenException({
        code: 'NOT_GROUP_MEMBER',
        message: 'Oznámení vidí jen členové skupiny',
      });
    }
    const [announcements, total, remainingToday] = await Promise.all([
      this.groupRepository.findAnnouncements(groupId, ANNOUNCEMENTS_SHOWN),
      this.groupRepository.countAnnouncements(groupId),
      canSendAnnouncements(group, group.viewerMembership)
        ? this.groupRepository
            .countAnnouncementsSince(groupId, startOfPragueDayOf(now))
            .then(remainingAnnouncements)
        : null,
    ]);
    return { announcements, total, remainingToday };
  }

  /**
   * „Napsat členům“ (#194, Figma D-08): only an admin of an active group,
   * at most ANNOUNCEMENTS_PER_DAY in a Prague calendar day. Every active
   * member gets it by e-mail, the author too (Figma D-08).
   */
  async sendAnnouncement(
    groupId: string,
    userId: string,
    input: AnnouncementInput,
    now: Date = new Date(),
  ): Promise<GroupAnnouncement> {
    await this.getActiveGroup(groupId);
    await this.assertAdmin(
      groupId,
      userId,
      'Oznámení může poslat jen správce skupiny',
    );
    const result = await this.groupRepository.createAnnouncement(
      groupId,
      userId,
      input,
      startOfPragueDayOf(now),
      decideAnnouncement,
    );
    if (!result.ok) throw ANNOUNCEMENT_REFUSALS[result.refusal]();
    // after the write: the members get the e-mail, the admin doesn't wait for it
    this.notifications.notify({
      type: 'group-announcement',
      announcementId: result.announcement.id,
    });
    return result.announcement;
  }

  /**
   * A deactivated group is read-only (#54): no editing, management,
   * leaving or deciding requests — 409 GROUP_INACTIVE.
   */
  private async getActiveGroup(
    id: string,
    viewerId: string | null = null,
  ): Promise<GroupDetail> {
    const group = await this.getGroup(id, viewerId);
    if (group.status !== 'active') throw MEMBERSHIP_ERRORS.GROUP_INACTIVE();
    return group;
  }

  /**
   * A second „Přidat se“ at the same moment lost to the first (S-3, #226):
   * it ends as the first did, with the status written; nobody is told twice.
   */
  private async joinedMeanwhile(
    group: GroupDetail,
    userId: string,
  ): Promise<{ status: 'active' | 'pending' | 'blocked' }> {
    const existing = await this.groupRepository.findMembership(
      group.id,
      userId,
    );
    const decision = decideJoin(group, existing);
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
    // the row went again before it could be read: the user clicks again
    if (decision.kind === 'create') throw MEMBERSHIP_CHANGED();
    return { status: decision.status };
  }

  private async assertPendingRequest(
    groupId: string,
    adminId: string,
    userId: string,
  ): Promise<void> {
    await this.getActiveGroup(groupId);
    await this.assertAdmin(
      groupId,
      adminId,
      'Žádosti vyřizuje jen správce skupiny',
    );
    const decision = decideRequest(
      await this.groupRepository.findMembership(groupId, userId),
    );
    if (decision.kind === 'error') throw MEMBERSHIP_ERRORS[decision.error]();
  }

  /** A removal, a block or an unblock (#63): only an admin of an active group. */
  private async assertMemberDecision(
    groupId: string,
    adminId: string,
    message: string,
  ): Promise<void> {
    await this.getActiveGroup(groupId);
    await this.assertAdmin(groupId, adminId, message);
  }

  private async assertAdmin(
    groupId: string,
    userId: string,
    message: string,
  ): Promise<void> {
    if (!(await this.groupRepository.isActiveAdmin(groupId, userId))) {
      throw new ForbiddenException({ code: 'NOT_GROUP_ADMIN', message });
    }
  }

  private async assertCatalogHas(ids: {
    activityId?: string;
    localityId?: string;
  }): Promise<void> {
    const found = await this.groupRepository.catalogHas(ids);
    if (!found.activity)
      throw new BadRequestException({
        code: 'UNKNOWN_ACTIVITY',
        message: 'Neznámá aktivita',
      });
    if (!found.locality)
      throw new BadRequestException({
        code: 'UNKNOWN_LOCALITY',
        message: 'Neznámá lokalita',
      });
  }
}
