/**
 * E-mail settings (PO-13): one switch per group on /profil/nastaveni, all on by
 * default. They decide only the e-mail; the upozornění in the centre always
 * stays. Verification and password e-mails don't go through here at all.
 */

/** The switches, as the columns on `User` name them. */
export const EMAIL_GROUPS = [
  /** „Připomínky akcí“ */
  'emailReminders',
  /** „Změny a zrušení akcí, na které jdu“ */
  'emailEventUpdates',
  /** „Žádosti a přátelé“ */
  'emailRequests',
  /** „Zprávy organizátorů a oznámení skupin“ */
  'emailMessages',
  /** „Promované akce v okolí“ (#104) */
  'emailRecommendations',
  /** „Měsíc v kostce“, once a month */
  'emailRecap',
] as const;

export type EmailGroup = (typeof EMAIL_GROUPS)[number];

export type EmailPreferences = Record<EmailGroup, boolean>;

/**
 * A new account, and what a missing value means: everything about the user's own events is on;
 * the paid promotion of someone else's event (#104) is an offer nobody asked for, so it is off
 * until switched on (review #579; § 7 of the Czech act 480/2004).
 */
export const DEFAULT_EMAIL_PREFERENCES: EmailPreferences = {
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
  emailRecommendations: false,
  emailRecap: true,
};

const GROUP_OF: Record<string, EmailGroup> = {
  // scheduled (#405, #65): the types the send log stores
  'event-reminder-participant': 'emailReminders',
  'event-reminder-organizer': 'emailReminders',
  'event-reminder-organizer-48h': 'emailReminders',
  'event-reminder-organizer-24h': 'emailReminders',
  'rating-invitation': 'emailReminders',
  // what happened to an event I go to or wait for (#177, #464)
  'event-changed': 'emailEventUpdates',
  'event-cancelled': 'emailEventUpdates',
  'event-hidden-participants': 'emailEventUpdates',
  // losing a place (#60)
  'participant-removed': 'emailEventUpdates',
  // requests, their answers and sign-ups to my events; friends (#86, #307, #406)
  'request-received': 'emailRequests',
  'request-decided': 'emailRequests',
  'participant-joined': 'emailRequests',
  'participant-left': 'emailRequests',
  'group-join-request': 'emailRequests',
  'group-request-decided': 'emailRequests',
  'friend-request': 'emailRequests',
  'friend-accepted': 'emailRequests',
  'friend-invite-joined': 'emailRequests',
  // somebody's own words (#176, #194)
  'event-message': 'emailMessages',
  'group-announcement': 'emailMessages',
  // the organizer's word about the next event to who went last time (QA-A062)
  'event-repeated': 'emailMessages',
  // an event somebody promoted to the people it fits (#104), at most one a week
  'event-promoted': 'emailRecommendations',
  // its own switch: who has enough of it still wants the reminders
  'month-recap': 'emailRecap',
};

/**
 * Which switch decides this e-mail; null when none does. Unknown and new
 * types (a kind added later, e.g. the waitlist's `place-freed`) get null and
 * so are sent: a switch the user never saw must not silence them. So does
 * `event-hidden`: the superadmin's word to the organizer, with the reason.
 */
export const emailGroupOf = (type: string): EmailGroup | null =>
  Object.prototype.hasOwnProperty.call(GROUP_OF, type) ? GROUP_OF[type] : null;

/** Where the switches are: „Nastavení e-mailů“ in a notification e-mail's footer. */
export const emailSettingsUrl = (frontendUrl: string): string =>
  new URL('/profil/nastaveni', frontendUrl).toString();

/** Whether this e-mail may go to this user; a missing value means on. */
export const emailAllowed = (
  type: string,
  preferences: Partial<EmailPreferences>,
): boolean => {
  const group = emailGroupOf(type);
  return group === null || preferences[group] !== false;
};
