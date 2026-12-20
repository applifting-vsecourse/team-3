// The roots of the events' and groups' query keys, shared like `authKeys`: lib/
// can't import features and a feature can't import another, yet signing out and
// the group mutations have to reach every event or group query; joining, deciding
// and cancelling elsewhere change someone's upozornění.
export const EVENTS_ROOT = ["events"] as const
export const GROUPS_ROOT = ["groups"] as const
export const NOTIFICATIONS_ROOT = ["notifications"] as const
