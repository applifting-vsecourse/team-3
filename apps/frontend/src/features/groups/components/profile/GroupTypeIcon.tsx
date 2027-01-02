import { useId, useRef, useState } from "react"
import { Globe, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { groupTypeHint } from "@/features/groups/lib/formatGroup"

/**
 * The group's type as an icon in the band, explained under the mouse, on focus and – where a
 * phone has neither – on a tap.
 */
export function GroupTypeIcon({ group, className }: { group: GroupDetail; className?: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const wasOpenOnPress = useRef<boolean | null>(null)
  const descriptionId = useId()
  const membership = group.viewerMembership
  const { name, description } = groupTypeHint(
    group,
    membership?.role === "admin" && membership.status === "active",
  )
  const Icon = group.type === "closed" ? Lock : Globe
  return (
    <TooltipProvider>
      <Tooltip
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <TooltipTrigger
          asChild
          // always there: a screen reader on a phone may not announce one that comes with the tap
          aria-describedby={descriptionId}
          // Radix closes a tooltip on a press, before the click; a tap is a phone's only way to
          // open it, and the next one closes it
          onPointerDownCapture={() => {
            wasOpenOnPress.current = isOpen
          }}
          onClick={(event) => {
            event.preventDefault()
            setIsOpen(!(wasOpenOnPress.current ?? isOpen))
            wasOpenOnPress.current = null
          }}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label={name}
            // it only explains, and a box around it would touch the name it stands by
            className={cn("hover:bg-transparent hover:text-current", className)}
          >
            <Icon className="size-6" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <p className="font-semibold">{name}</p>
          <p className="text-muted-foreground">{description}</p>
        </TooltipContent>
      </Tooltip>
      <span
        id={descriptionId}
        hidden
      >
        {description}
      </span>
    </TooltipProvider>
  )
}
