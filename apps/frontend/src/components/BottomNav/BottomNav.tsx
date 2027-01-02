import type { ReactNode } from "react"
import { Link, useLocation, type LinkProps } from "@tanstack/react-router"
import { Bookmark, List, LogIn, User, UserPlus, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { navSection, type NavSection } from "@/components/navSection"

type BottomNavProps = {
  // Passed in rather than read from the session so `components/` doesn't
  // have to import from `features/auth`.
  isSignedIn: boolean
  // While the session loads we don't know whether to offer Přihlásit or
  // Profil, so the slot stays empty instead of flashing the wrong one.
  isSessionPending: boolean
  /** Where „Přihlásit“ comes back to after signing in: this page (#370, B-012). */
  signInFrom?: string
}

/**
 * Mobile navigation (Figma: Nav/Bottom v2, N38): dark, and nothing moves — every item is as wide
 * as the others with its icon over its label, and the active one is a lime pill, icon and label
 * together. The map is part of /akce, not a separate item. A visitor gets Akce, Skupiny,
 * Přihlásit; a signed-in user Akce, Skupiny, Parťáci in the middle (#596: Najdi parťáka isn't
 * hidden), Moje, Profil. Moje holds events and groups (#304), so its icon is a bookmark, not the
 * calendar of Moje akce.
 */
export function BottomNav({ isSignedIn, isSessionPending, signInFrom }: BottomNavProps) {
  return (
    <nav
      aria-label="Hlavní navigace"
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex h-16 on-hero px-2 pt-2 pb-2.5 md:hidden"
    >
      <BottomNavLink
        to={ROUTES.events}
        section="events"
        icon={<List className="size-5" />}
      >
        Akce
      </BottomNavLink>
      <BottomNavLink
        to={ROUTES.groups}
        section="groups"
        icon={<Users className="size-5" />}
      >
        Skupiny
      </BottomNavLink>
      {isSessionPending ? (
        <span className="flex-1" />
      ) : isSignedIn ? (
        <>
          <BottomNavLink
            to={ROUTES.partners}
            section="partners"
            icon={<UserPlus className="size-5" />}
          >
            Parťáci
          </BottomNavLink>
          <BottomNavLink
            to={ROUTES.my}
            section="my"
            icon={<Bookmark className="size-5" />}
          >
            Moje
          </BottomNavLink>
          <BottomNavLink
            to={ROUTES.profile}
            section="profile"
            icon={<User className="size-5" />}
          >
            Profil
          </BottomNavLink>
        </>
      ) : (
        <BottomNavLink
          to={ROUTES.login}
          search={{ from: signInFrom }}
          section="login"
          icon={<LogIn className="size-5" />}
        >
          Přihlásit
        </BottomNavLink>
      )}
    </nav>
  )
}

type BottomNavLinkProps = LinkProps & {
  section: NavSection
  icon: ReactNode
  children: ReactNode
}

function BottomNavLink({ section, icon, children, ...props }: BottomNavLinkProps) {
  const isActive = navSection(useLocation().pathname) === section

  return (
    <Link
      {...props}
      // Active as decided by `navSection`, as in HeaderNavLink
      activeOptions={{ exact: true }}
      data-status={isActive ? "active" : undefined}
      aria-current={isActive ? "page" : undefined}
      // the lime pill follows the router's active state via data-status, as in HeaderNavLink;
      // the icon inherits the label's colour (Figma Nav/Bottom v2)
      className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-caption font-medium text-on-hero-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring data-[status=active]:bg-primary data-[status=active]:font-semibold data-[status=active]:text-primary-foreground"
    >
      {icon}
      {children}
    </Link>
  )
}
