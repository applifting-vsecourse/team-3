/**
 * Where „Nahlásit“ shows (#542): only to a viewer the API takes reports from — signed in, with a
 * verified e-mail and the age confirmed (VerifiedUserGuard, review #545) — never on what is one's
 * own, and not to the superadmin, who acts on it directly.
 */
type Viewer =
  | { id: string; role?: string; emailVerified: boolean; ageConfirmedAt?: string | null }
  | null
  | undefined

const isRegularViewer = (viewer: Viewer): viewer is NonNullable<Viewer> =>
  Boolean(viewer?.emailVerified && viewer.ageConfirmedAt) && viewer?.role !== "admin"

/** The event's detail: not for its organizer nor whoever manages it (a group's admins). */
export const canReportEvent = (
  event: { organizer: { id: string }; canManage: boolean; status: string },
  viewer: Viewer,
): boolean =>
  isRegularViewer(viewer) &&
  event.organizer.id !== viewer.id &&
  !event.canManage &&
  event.status !== "hidden"

/** A public profile: not one's own. */
export const canReportUser = (userId: string, viewer: Viewer): boolean =>
  isRegularViewer(viewer) && viewer.id !== userId
