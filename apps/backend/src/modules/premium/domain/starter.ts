/**
 * What every account gets once, without paying: enough to find out whether the paid features
 * help before buying them. Nothing here expires or refills. The numbers wait for the PO, so they
 * are only here: the API sends them and the texts take them from it.
 */
export const STARTER_TOPPINGS = 3;
export const STARTER_PROMOTIONS = 1;
/** A group's members-only events founded without Plus; further ones need it. */
export const STARTER_MEMBERS_ONLY_EVENTS = 3;

/** How many more members-only events the account may found without Plus. */
export const starterMembersOnlyLeft = (used: number): number =>
  Math.max(0, STARTER_MEMBERS_ONLY_EVENTS - used);
