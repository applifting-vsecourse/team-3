import { ROUTES } from "@/app/routes"
import { CreateButton } from "@/components/CreateButton/CreateButton"

/**
 * „Založit akci“ on /akce (PO 26. 11.: „V seznamu akcí zmizel button na založení akce“). On
 * desktop beside the title, the band's primary (`placement="band"`). On a phone it floats above
 * the bottom navigation, bottom right, opposite the map's „Mapa“, so the band keeps its row for a
 * quick pick's long title; within the map and the list, so it leaves with them.
 */
export function CreateEventButton({ placement }: { placement: "band" | "floating" }) {
  return (
    <CreateButton
      label="Založit akci"
      to={ROUTES.newEvent}
      placement={placement}
      className={placement === "floating" ? "absolute bottom-4 z-20" : undefined}
    />
  )
}
