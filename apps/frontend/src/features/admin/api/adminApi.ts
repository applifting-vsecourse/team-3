/**
 * Správa HobbyHubu (#308, #353, #71): the query keys every admin list sits under, so an
 * intervention reads them all again, and who the superadmin is.
 */

export const adminKeys = {
  all: () => ["admin"] as const,
}

/** The superadmin, as the session says it; the API decides again (AdminGuard). */
export const isSuperadmin = (user: { role?: string } | null | undefined): boolean =>
  user?.role === "admin"
