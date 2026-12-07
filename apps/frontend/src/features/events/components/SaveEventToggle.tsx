import { Bookmark } from "lucide-react"
import { toast } from "sonner"

import { Toggle } from "@/components/ui/toggle"
import { cn } from "@/lib/utils"

export type SaveEventToggleProps = {
  /** The viewer saved the event (`EventDetail.saved`). */
  isSaved: boolean
  isPending: boolean
  /** `true` saves, `false` takes it back; the page talks to the API and says how it went. */
  onSavedChange: (shouldSave: boolean) => void
}

/**
 * „Uložit akci“ on the detail (PO-07, #546): a quiet bookmark beside „Sdílet“, as Meetup's
 * „Save“ and Airbnb's heart sit beside sharing. A bookmark, never a place: nothing about the
 * occupancy changes. The kit's toggle, so its state is `aria-pressed`; the name stays „Uložit
 * akci“ in both states (DESIGN.md: a toggle keeps its name, review #331) and the filled icon
 * and the tooltip say „Uloženo“. 40 × 40 px. `placement`: a ghost in the phone's top bar, an
 * outline beside „Sdílet odkaz“ in the desktop panel, a quiet ghost at the top right of a card
 * (#80, Figma Karta akce/Záložka), where `label` names the event – a list has many of them.
 */
export function SaveEventToggle({
  isSaved,
  isPending,
  onSavedChange,
  placement,
  label = "Uložit akci",
  className,
}: SaveEventToggleProps & {
  placement: "bar" | "panel" | "card"
  label?: string
  className?: string
}) {
  return (
    <Toggle
      size="lg"
      variant={placement === "panel" ? "outline" : "default"}
      aria-label={label}
      title={isSaved ? "Uloženo" : "Uložit akci"}
      pressed={isSaved}
      // a second click while the first is on its way would race it
      disabled={isPending}
      onPressedChange={onSavedChange}
      className={cn(
        // the hover of the kit's ghost button, which `on-hero` turns to the band's in the bar
        "size-10 shrink-0 rounded-lg hover:bg-accent hover:text-accent-foreground",
        // the state is the filled icon, not the kit's accent fill (1.29:1 on a card)
        "data-[state=on]:bg-transparent data-[state=on]:text-current",
        placement === "panel" && "border-control-border",
        // above the card's stretched link, so it stays its own target
        placement === "card" && "relative text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Bookmark
        aria-hidden
        className={cn("size-5", isSaved && "fill-current")}
      />
    </Toggle>
  )
}

/** What saving or taking it back says, the same on the detail and on a card (#546, #80). */
export function announceSaved(isSaved: boolean) {
  if (isSaved) {
    toast.success("Akce je uložená.", { description: "Najdeš ji v Moje › Akce › Uložené." })
  } else {
    toast.success("Akce už není mezi uloženými.")
  }
}
