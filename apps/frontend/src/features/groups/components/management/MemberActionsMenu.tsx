import type { ReactNode } from "react"
import { Ellipsis } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type MemberAction = {
  label: string
  icon: ReactNode
  onSelect: () => void
}

type MemberActionsMenuProps = {
  /** Whose row it is: the trigger carries it, so the focus can come back to it (`memberActionsTrigger`). */
  userId: string
  /** Their name, for the button's accessible name. */
  name: string
  actions: MemberAction[]
  isDisabled?: boolean
}

/**
 * „⋯“ beside a member's or an applicant's buttons in the group's management (#63): removing
 * and blocking are rare and push someone out, so they stay out of the row's own buttons, as
 * „Odebrat z přátel“ sits in the „Přátelé ▾“ menu (Figma B-07h). Each opens a confirmation.
 */
export function MemberActionsMenu({ userId, name, actions, isDisabled }: MemberActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          data-member-actions={userId}
          variant="outline"
          size="icon-lg"
          className="size-11"
          disabled={isDisabled}
          aria-label={`Další akce: ${name}`}
        >
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.label}
            variant="destructive"
            onSelect={action.onSelect}
          >
            {action.icon}
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The row's „⋯“ inside `container`, while the row is still there: the dialog opened from its
 * menu, whose item is gone by then, gives the focus back to it (review #429).
 */
export const memberActionsTrigger = (
  container: HTMLElement | null,
  userId: string,
): HTMLElement | null =>
  container?.querySelector<HTMLElement>(`[data-member-actions="${CSS.escape(userId)}"]`) ?? null
