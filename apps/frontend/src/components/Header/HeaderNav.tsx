import { ROUTES } from "@/app/routes"
import { HeaderNavLink } from "@/components/Header/HeaderNavLink"

type HeaderNavProps = {
  isSignedIn: boolean
  /**
   * The superadmin's „Správa“ (Adela's design, #353) with the open reports in its pill; null for
   * everyone else. On a phone it stays in the avatar's menu.
   */
  admin?: { openReports?: number } | null
}

// The logo already links home, so "Home" would be a duplicate.
// On mobile the bottom navigation takes over.
export function HeaderNav({ isSignedIn, admin }: HeaderNavProps) {
  return (
    <nav
      aria-label="Hlavní navigace"
      className="hidden items-center gap-1 md:flex"
    >
      <HeaderNavLink
        to={ROUTES.events}
        section="events"
      >
        Akce
      </HeaderNavLink>
      <HeaderNavLink
        to={ROUTES.groups}
        section="groups"
      >
        Skupiny
      </HeaderNavLink>
      {isSignedIn ? (
        <>
          {/* a big feature, so in the menu, not only behind Můj profil (#596) */}
          <HeaderNavLink
            to={ROUTES.partners}
            section="partners"
          >
            Parťáci
          </HeaderNavLink>
          <HeaderNavLink
            to={ROUTES.my}
            section="my"
          >
            Moje
          </HeaderNavLink>
        </>
      ) : null}
      {admin ? (
        <HeaderNavLink
          to={ROUTES.admin}
          section="admin"
          className="group/admin flex items-center gap-1.5"
        >
          Správa
          {admin.openReports ? (
            <>
              {/* read out with the item: „Správa, 3 nahlášení“ */}
              <span className="sr-only">,</span>{" "}
              <span className="rounded-full border border-on-hero-muted bg-hero-pattern px-1.5 py-px text-xs font-semibold text-on-hero group-data-[status=active]/admin:border-hero group-data-[status=active]/admin:bg-hero">
                {admin.openReports} <span className="sr-only">nahlášení</span>
              </span>
            </>
          ) : null}
        </HeaderNavLink>
      ) : null}
    </nav>
  )
}
