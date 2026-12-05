import { ROUTES } from "@/app/routes"
import { HeaderNavLink } from "@/components/Header/HeaderNavLink"

// The logo already links home, so "Home" would be a duplicate.
// On mobile the bottom navigation takes over.
export function HeaderNav({ isSignedIn }: { isSignedIn: boolean }) {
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
            Najdi parťáka
          </HeaderNavLink>
          <HeaderNavLink
            to={ROUTES.my}
            section="my"
          >
            Moje
          </HeaderNavLink>
        </>
      ) : null}
    </nav>
  )
}
