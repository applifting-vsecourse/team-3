/**
 * What every account gets once, without paying: enough to find out whether the paid features
 * help before buying them. Nothing here expires or refills. The API sends these counts to the
 * frontend so the offer and the enforced limits stay in sync.
 */
export const STARTER_TOPPINGS = 3;
export const STARTER_PROMOTIONS = 1;
/** A group's members-only events founded without Plus; further ones need it. */
export const STARTER_MEMBERS_ONLY_EVENTS = 3;

/** How many more members-only events the account may found without Plus. */
export const starterMembersOnlyLeft = (used: number): number =>
  Math.max(0, STARTER_MEMBERS_ONLY_EVENTS - used);
