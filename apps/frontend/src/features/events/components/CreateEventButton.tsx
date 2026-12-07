import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * „Založit akci“ on /akce (PO 26. 11.: „V seznamu akcí zmizel button na založení akce“). On
 * desktop beside the title, the band's primary (`placement="band"`). On a phone it floats above
 * the bottom navigation, bottom right, as „Založit skupinu“ on /skupiny (N19, Figma A-02:
 * opposite the map's „Mapa“), so the band keeps its row for a quick pick's long title.
 */
export function CreateEventButton({ placement }: { placement: "band" | "floating" }) {
  return (
    <Button
      asChild
      size="lg"
      data-toast-clear={placement === "floating" ? "" : undefined}
      className={cn(
        "h-11",
        placement === "band"
          ? "hidden md:inline-flex md:px-6"
          : "absolute right-4 bottom-4 z-20 shadow-md md:hidden",
      )}
    >
      <Link to={ROUTES.newEvent}>
        <Plus />
        Založit akci
      </Link>
    </Button>
  )
}
