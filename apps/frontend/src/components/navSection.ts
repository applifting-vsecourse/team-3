import { ROUTES } from "@/app/routes"

export type NavSection = "events" | "groups" | "partners" | "my" | "profile" | "login" | "admin"

/**
 * Which navigation item a page belongs to. The router's own active state
 * matches by path prefix, which would put everything under /akce in Akce;
 * but creating, editing and managing an event start from Moje (Figma D-03d,
 * DESIGN.md › Založit akci), so those belong there — and since #304 the same
 * for a group: founding, editing and managing it, and creating its event. The
 * event's detail stays in Akce and the group's page in Skupiny, wherever they
 * were opened from (A-05, A-08).
 */
export function navSection(pathname: string): NavSection | null {
  const segments = pathname.split("/").filter(Boolean)
  const [first] = segments
  const path = `/${first ?? ""}`
  // /akce/nova, /akce/:id/upravit…; /skupiny/nova, /skupiny/:id/sprava…
  const isOwnPage = segments[1] === "nova" || segments.length > 2

  if (path === ROUTES.events) return isOwnPage ? "my" : "events"
  if (path === ROUTES.groups) return isOwnPage ? "my" : "groups"
  if (path === ROUTES.partners) return "partners"
  if (path === "/moje") return "my"
  if (path === ROUTES.profile || path === ROUTES.paid) return "profile"
  if (path === ROUTES.login) return "login"
  // the superadmin's Správa with its tabs (#353)
  if (path === ROUTES.admin) return "admin"
  return null
}
