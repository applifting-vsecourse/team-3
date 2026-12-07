import { Link } from "@tanstack/react-router"
import { CopyPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { Button } from "@/components/ui/button"

type RepeatEventButtonProps = {
  eventId: string
  className?: string
  size?: "default" | "lg"
  /** In the detail's panel: a row with its icon and arrow (N39). */
  isRow?: boolean
}

/**
 * „Zopakovat akci“ (PO-11, #534): the new-event form as a copy of this event, without its date —
 * for who manages it, on its management page and its detail, a past one too.
 */
export function RepeatEventButton({ eventId, className, size, isRow }: RepeatEventButtonProps) {
  return (
    <Button
      asChild
      variant={isRow ? "ghost" : "outline"}
      size={isRow ? undefined : size}
      className={isRow ? ACTION_ROW_CLASS : className}
    >
      <Link
        to={ROUTES.newEvent}
        search={{ z: eventId }}
      >
        {isRow ? (
          <ActionRowContent icon={CopyPlus}>Zopakovat akci</ActionRowContent>
        ) : (
          <>
            <CopyPlus />
            Zopakovat akci
          </>
        )}
      </Link>
    </Button>
  )
}
