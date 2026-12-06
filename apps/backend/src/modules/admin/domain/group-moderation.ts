import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';

/** A group's status as moderation reads it under the group's lock. */
export type ModeratedGroupStatus = 'active' | 'inactive' | 'hidden';

/** Why the superadmin can't deactivate or restore the group (#71). */
export type GroupModerationRefusal =
  'GROUP_INACTIVE' | 'GROUP_ALREADY_HIDDEN' | 'GROUP_NOT_HIDDEN';

export type GroupModerationDecision =
  { ok: true } | { ok: false; refusal: GroupModerationRefusal };

/**
 * Whether the superadmin may deactivate the group (#71, decided by the team 7. 12. beyond
 * Adela's design): only an active one. A group its admin deactivated stays as it is: that
 * can't be undone, the superadmin's deactivation can.
 */
export function decideHideGroup(
  status: ModeratedGroupStatus,
): GroupModerationDecision {
  if (status === 'active') return { ok: true };
  if (status === 'hidden')
    return { ok: false, refusal: 'GROUP_ALREADY_HIDDEN' };
  return { ok: false, refusal: 'GROUP_INACTIVE' };
}

/** Restoring brings a group the superadmin deactivated back as active (#71). */
export function decideUnhideGroup(
  status: ModeratedGroupStatus,
): GroupModerationDecision {
  return status === 'hidden'
    ? { ok: true }
    : { ok: false, refusal: 'GROUP_NOT_HIDDEN' };
}

/**
 * The e-mail the group's admins get (#71), as the organizer of a deactivated event does: the
 * group is deactivated, why, and what became of its upcoming events. Members hear nothing,
 * as the people of the events a block only deactivates.
 */
export const groupHiddenEmail = (input: {
  groupName: string;
  reason: string;
  upcomingCount: number;
  frontendUrl: string;
}): { subject: string; email: EventNotificationEmailProps } => {
  const paragraphs = [
    `Skupinu ${input.groupName} deaktivoval správce HobbyHubu. Ostatní ji teď nenajdou a nikdo nový se do ní nepřidá.`,
  ];
  if (input.upcomingCount > 0) {
    paragraphs.push('Její nadcházející akce jsou skryté, ostatní je nevidí.');
  }
  return {
    subject: `Skupina deaktivovaná správcem: ${input.groupName}`,
    email: {
      preview: `Skupinu ${input.groupName} deaktivoval správce HobbyHubu.`,
      heading: 'Skupina je deaktivovaná',
      paragraphs,
      details: [],
      quote: { label: 'Důvod', text: input.reason },
      // the group is the superadmin's only now: no link to it
      action: {
        label: 'Otevřít HobbyHub',
        url: new URL('/', input.frontendUrl).toString(),
      },
    },
  };
};
