import { useRef, useState } from "react"
import { Link } from "@tanstack/react-router"
import { Ban, KeyRound, User, UserMinus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { memberDescription } from "@/features/groups/lib/memberDescription"

import { DestructiveRow } from "./DestructiveRow"

export type MemberAction = "transfer" | "remove" | "block"

/**
 * What the admin can do with a member. Another admin can be neither removed, blocked nor handed
 * the group, which the API refuses, so for them it is only the profile.
 */
export function MemberWindow({
  member,
  onClose,
  onAction,
  returnFocus,
}: {
  /** null closes it. */
  member: GroupMemberEntry | null
  onClose: () => void
  /** Closes it too; the window of the action gives the focus back instead. */
  onAction: (action: MemberAction, member: GroupMemberEntry) => void
  returnFocus: () => void
}) {
  // kept after closing, so the text doesn't vanish while the window slides away
  const [shown, setShown] = useState(member)
  if (member && member !== shown) setShown(member)
  const hasPickedAction = useRef(false)
  const pick = (action: MemberAction) => () => {
    if (!shown) return
    hasPickedAction.current = true
    onAction(action, shown)
  }
  return (
    <Dialog
      open={member !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent
        shape="panel"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!hasPickedAction.current) returnFocus()
          hasPickedAction.current = false
        }}
      >
        {shown ? (
          <>
            <DialogHeader>
              <DialogTitle>{personLabel(shown)}</DialogTitle>
              <DialogDescription>{memberDescription(shown)}</DialogDescription>
            </DialogHeader>
            <div className="-mx-2 flex flex-col">
              <Button
                asChild
                variant="ghost"
                className={ACTION_ROW_CLASS}
              >
                <Link
                  to={ROUTES.userProfile}
                  params={{ userId: shown.userId }}
                >
                  <ActionRowContent icon={User}>Zobrazit profil</ActionRowContent>
                </Link>
              </Button>
              {shown.role === "member" ? (
                <>
                  <Button
                    variant="ghost"
                    className={ACTION_ROW_CLASS}
                    onClick={pick("transfer")}
                  >
                    <ActionRowContent icon={KeyRound}>Předat správcovství</ActionRowContent>
                  </Button>
                  <DestructiveRow
                    icon={UserMinus}
                    label="Odebrat ze skupiny"
                    onSelect={pick("remove")}
                  />
                  <DestructiveRow
                    icon={Ban}
                    label="Zablokovat"
                    onSelect={pick("block")}
                  />
                </>
              ) : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
