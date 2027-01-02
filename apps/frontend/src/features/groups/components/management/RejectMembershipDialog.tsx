import { useId, useState } from "react"

import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import type { RequestQueue } from "@/features/groups/hooks/useRequestQueue"

/**
 * Rejecting a request for membership, or with the checkbox blocking who sent it, so they can't
 * keep asking (#63): the window then says what blocking does.
 */
export function RejectMembershipDialog({
  queue,
  request,
  onClose,
  isRecruitingPaused,
}: {
  queue: RequestQueue
  /** null closes it. */
  request: GroupMemberEntry | null
  onClose: () => void
  isRecruitingPaused: boolean
}) {
  const checkboxId = useId()
  const [isBlocking, setIsBlocking] = useState(false)
  // kept after closing, so the text doesn't vanish while the window slides away
  const [shown, setShown] = useState(request)
  const [hasBeenOpen, setHasBeenOpen] = useState(false)
  const isOpen = request !== null
  if (isOpen !== hasBeenOpen) {
    setHasBeenOpen(isOpen)
    if (isOpen) {
      setShown(request)
      setIsBlocking(false)
    }
  }
  const name = shown ? personLabel(shown) : ""
  return (
    <RejectRequestDialog
      isOpen={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) onClose()
      }}
      isPending={shown !== null && queue.isDeciding(shown)}
      fallbackFocusRef={queue.nextFocusRef}
      title={isBlocking ? "Zamítnout a zablokovat?" : undefined}
      confirmLabel={isBlocking ? "Zablokovat" : undefined}
      description={
        isBlocking
          ? `Žádost se zamítne a ${name} už nemůže požádat znovu. Žádnou akci skupiny neuvidí a přihlášky na nadcházející akce skupiny se zruší. Dostane upozornění a e-mail. Blokaci můžeš kdykoli zrušit v seznamu Zablokovaní.`
          : isRecruitingPaused
            ? `${name} uvidí na stránce skupiny, že teď nenabírá nové členy. Znovu požádat půjde, až nábor zapneš.`
            : `${name} uvidí na stránce skupiny zase „Požádat o členství“ a může požádat znovu.`
      }
      onConfirm={() =>
        shown ? queue.decide(shown, isBlocking ? "block" : "reject") : Promise.resolve()
      }
    >
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={checkboxId}
          checked={isBlocking}
          onCheckedChange={(isChecked) => setIsBlocking(isChecked === true)}
        />
        <Label htmlFor={checkboxId}>Zablokovat, ať už žádost poslat nemůže</Label>
      </div>
    </RejectRequestDialog>
  )
}
