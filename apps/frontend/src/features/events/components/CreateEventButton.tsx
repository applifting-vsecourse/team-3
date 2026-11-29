import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

/**
 * „Založit akci“ in the /akce band (PO 26. 11.: „V seznamu akcí zmizel button na založení
 * akce“): beside the title, the band's primary. On a phone it stays in the band, where the
 * map, its preview and the list sheet leave no room for a floating button — only its icon there,
 * as the header's „Hledat“: a quick pick's title („Od dobře hodnocených“) needs the row, and a
 * 124 px label would push „hodnocených“ under it from 390 px down (review #421). The word stays
 * its accessible name.
 */
export function CreateEventButton() {
  return (
    <Button
      asChild
      className="h-10 max-md:w-10 max-md:px-0 md:h-11 md:px-6"
    >
      <Link to={ROUTES.newEvent}>
        <Plus aria-hidden />
        <span className="max-md:sr-only">Založit akci</span>
      </Link>
    </Button>
  )
}
