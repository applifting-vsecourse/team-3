import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

/**
 * „Najdeš ji v Moje akce › Pořádám“ on the organizer's own upcoming event (#281), in the
 * desktop panel; a phone's action bar stays two buttons, Moje is one tap away in the bottom nav.
 */
export function MyEventsNote() {
  return (
    <p
      data-slot="participation-note"
      className="text-sm text-muted-foreground max-md:hidden"
    >
      Najdeš ji v{" "}
      <Link
        to={ROUTES.myEvents}
        search={{ tab: "poradam" }}
        className="font-medium text-foreground underline underline-offset-4"
      >
        Moje akce › Pořádám
      </Link>
      .
    </p>
  )
}
