/**
 * Where „Nahlásit“ shows (#542, #67): only to a viewer the API takes reports from — signed in, with a
 * verified e-mail and the age confirmed (VerifiedUserGuard, review #545) — never on what is one's
 * own, and not to the superadmin, who acts on it directly.
 */
export type ReportViewer =
  | { id: string; role?: string; emailVerified: boolean; ageConfirmedAt?: string | null }
  | null
  | undefined

const isRegularViewer = (viewer: ReportViewer): viewer is NonNullable<ReportViewer> =>
  Boolean(viewer?.emailVerified && viewer.ageConfirmedAt) && viewer?.role !== "admin"

/** The event's detail: not for its organizer nor whoever manages it (a group's admins). */
export const canReportEvent = (
  event: { organizer: { id: string }; canManage: boolean; status: string },
  viewer: ReportViewer,
): boolean =>
  isRegularViewer(viewer) &&
  event.organizer.id !== viewer.id &&
  !event.canManage &&
  event.status !== "hidden"

/** A public profile: not one's own. */
export const canReportUser = (userId: string, viewer: ReportViewer): boolean =>
  isRegularViewer(viewer) && viewer.id !== userId

/**
 * A group's page (#67): not for its admins, who run it, and not once it is deactivated — the
 * page says „Skupina už není aktivní“ and there is nothing left to act on. Members report it too.
 */
export const canReportGroup = (
  group: {
    status: "active" | "inactive" | "hidden"
    viewerMembership: { role: string; status: string } | null | undefined
  },
  viewer: ReportViewer,
): boolean =>
  isRegularViewer(viewer) &&
  group.status === "active" &&
  !(group.viewerMembership?.status === "active" && group.viewerMembership.role === "admin")

/**
 * A rating (#67): any, with or without a comment — a spiteful 1★ has no words — but never
 * one's own.
 */
export const canReportRating = (
  rating: { authorId: string | null },
  viewer: ReportViewer,
): boolean => isRegularViewer(viewer) && rating.authorId !== viewer.id
