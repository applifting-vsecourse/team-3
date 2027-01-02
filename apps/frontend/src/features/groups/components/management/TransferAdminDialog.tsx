import { useState } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { useOpenerFocus } from "@/hooks/useOpenerFocus"

export type TransferCandidate = { userId: string; name: string }

type TransferAdminDialogProps = {
  /** The members who may take the group over (not the admins). */
  candidates: TransferCandidate[]
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  /** The hand-over is on its way: no second confirmation, no closing. */
  isPending: boolean
  onConfirm: (candidate: TransferCandidate) => unknown
  /** In place of the button it was opened with, when that one is gone by then. */
  returnFocus?: () => void
}

/**
 * „Předat správcovství?“ (#466): handing the group over can't be taken back by the giver
 * (only the new admin can hand it back), so it asks first and says what follows. The
 * dialog asks to whom — a lone member is picked already.
 */
export function TransferAdminDialog({
  candidates,
  isOpen,
  onOpenChange,
  isPending,
  onConfirm,
  returnFocus,
}: TransferAdminDialogProps) {
  const openerFocus = useOpenerFocus()
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked =
    candidates.length === 1
      ? candidates[0]
      : candidates.find((candidate) => candidate.userId === pickedId)

  return (
    <Dialog
      open={isOpen}
      isSending={isPending}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) setPickedId(null)
        onOpenChange(isNowOpen)
      }}
    >
      <DialogContent
        shape="panel"
        onOpenAutoFocus={openerFocus.onOpenAutoFocus}
        onCloseAutoFocus={(event) => {
          openerFocus.onCloseAutoFocus(event)
          returnFocus?.()
        }}
      >
        <DialogHeader>
          <DialogTitle>Předat správcovství?</DialogTitle>
          <DialogDescription>
            {`${picked ? picked.name : "Vybraný člen"} bude správce skupiny a ty běžný člen. Skupina zůstane a nadcházející akce skupiny, které pořádáš, přejdou na nového správce. Pak můžeš skupinu opustit. Vrátit to může jen nový správce.`}
          </DialogDescription>
        </DialogHeader>
        {candidates.length > 1 ? (
          <RadioGroup
            aria-label="Komu předat správcovství"
            value={pickedId ?? ""}
            onValueChange={setPickedId}
          >
            {candidates.map((candidate) => (
              <div
                key={candidate.userId}
                className="flex min-h-10 items-center gap-3"
              >
                <RadioGroupItem
                  id={`transfer-${candidate.userId}`}
                  value={candidate.userId}
                />
                <Label htmlFor={`transfer-${candidate.userId}`}>{candidate.name}</Label>
              </div>
            ))}
          </RadioGroup>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={isPending}
            >
              Ponechat
            </Button>
          </DialogClose>
          <Button
            disabled={isPending || !picked}
            onClick={() => {
              if (picked) void onConfirm(picked)
            }}
          >
            {isPending ? <Loader2 className="animate-spin" /> : null}
            Předat správcovství
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
