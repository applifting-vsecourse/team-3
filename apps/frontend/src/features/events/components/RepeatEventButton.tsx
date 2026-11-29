import { Link } from "@tanstack/react-router"
import { CopyPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

type RepeatEventButtonProps = {
  eventId: string
  className?: string
  size?: "default" | "lg"
}

/**
 * „Zopakovat akci“ (PO-11, #534): the new-event form as a copy of this event, without its date —
 * for who manages it, on its management page and its detail, a past one too.
 */
export function RepeatEventButton({ eventId, className, size }: RepeatEventButtonProps) {
  return (
    <Button
      asChild
      variant="outline"
      size={size}
      className={className}
    >
      <Link
        to={ROUTES.newEvent}
        search={{ z: eventId }}
      >
        <CopyPlus />
        Zopakovat akci
      </Link>
    </Button>
  )
}
